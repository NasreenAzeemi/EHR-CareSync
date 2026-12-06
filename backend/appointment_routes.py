# appointment_routes.py – appointments of the logged-in doctor (Create / Read / Update, + Delete)
import re
from datetime import datetime

import psycopg
from flask import Blueprint, request, jsonify, session

from database import db

appointment_bp = Blueprint("appointments", __name__, url_prefix="/api/appointments")

STATUSES = {"pending": "Pending", "confirmed": "Confirmed", "completed": "Completed", "cancelled": "Cancelled"}
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
SELECT = ("SELECT a.id, a.patient_id, a.date, a.time, a.reason, a.status, a.flagged, a.note, "
          "p.first_name, p.last_name FROM appointments a JOIN patients p ON p.id = a.patient_id ")
SLOT_TAKEN = "This doctor already has an appointment at that date and time."


@appointment_bp.before_request
def require_login():
    if request.method == "OPTIONS":
        return None
    if not session.get("doctor_id"):
        return jsonify(error="Not logged in."), 401


def _err(msg, code=400):
    return jsonify(error=msg), code


def _parse_id(value, prefix):
    """'A001' / 'a1' / '1' -> 1.  Returns None if invalid."""
    s = str(value or "").strip()
    if s[:1].upper() == prefix:
        s = s[1:]
    return int(s) if s.isdigit() and 0 < int(s) < 2_147_483_647 else None


def _to_appt(r):
    return {
        "id": f"A{r['id']:03d}",
        "patientId": f"P{r['patient_id']:03d}",
        "patientName": f"{r['first_name']} {r['last_name']}".strip(),
        "date": r["date"].isoformat(),
        "time": r["time"],
        "reason": r["reason"],
        "status": r["status"],
        "flagged": r["flagged"],
        "note": r["note"],
    }


def _clean(data):
    """Validate whatever of date/time/reason/status/flagged/note was sent."""
    out = {}
    if "date" in data:
        d = data["date"]
        try:
            if not (isinstance(d, str) and len(d.strip()) == 10):
                raise ValueError
            out["date"] = datetime.strptime(d.strip(), "%Y-%m-%d").date()
        except ValueError:
            raise ValueError("Date must be in YYYY-MM-DD format.")
    if "time" in data:
        t = data["time"]
        if not (isinstance(t, str) and TIME_RE.match(t.strip())):
            raise ValueError("Time must be in HH:MM format.")
        out["time"] = t.strip()
    for key, limit, label in (("reason", 300, "Reason"), ("note", 1000, "Note")):
        if key in data:
            v = data[key] if data[key] is not None else ""
            if not isinstance(v, str):
                raise ValueError(f"{label} must be text.")
            v = v.strip()
            if len(v) > limit:
                raise ValueError(f"{label} must be at most {limit} characters.")
            out[key] = v
    if "status" in data:
        s = STATUSES.get(str(data["status"]).strip().lower())
        if not s:
            raise ValueError("Status must be Pending, Confirmed, Completed or Cancelled.")
        out["status"] = s
    if "flagged" in data:
        if not isinstance(data["flagged"], bool):
            raise ValueError("Flagged must be true or false.")
        out["flagged"] = data["flagged"]
    return out


def _own_patient(conn, patient_id, doctor_id):
    return conn.execute("SELECT id FROM patients WHERE id=%s AND doctor_id=%s", (patient_id, doctor_id)).fetchone()


def _fetch(conn, doctor_id, appt_id):
    return conn.execute(SELECT + "WHERE a.doctor_id=%s AND a.id=%s", (doctor_id, appt_id)).fetchone()


# ---------------- Read ----------------

@appointment_bp.get("")
def list_appointments():
    with db() as conn:
        rows = conn.execute(SELECT + "WHERE a.doctor_id=%s ORDER BY a.date, a.time, a.id",
                            (session["doctor_id"],)).fetchall()
    return jsonify([_to_appt(r) for r in rows])


@appointment_bp.get("/<code>")
def get_appointment(code):
    aid = _parse_id(code, "A")
    if not aid:
        return _err("Invalid appointment ID.")
    with db() as conn:
        row = _fetch(conn, session["doctor_id"], aid)
    return jsonify(_to_appt(row)) if row else _err("Appointment not found.", 404)


# ---------------- Create ----------------

@appointment_bp.post("")
def create_appointment():
    data = request.get_json(silent=True) or {}
    doctor_id = session["doctor_id"]
    pid = _parse_id(data.get("patientId"), "P")
    if not pid:
        return _err("A valid patientId is required.")
    for key in ("date", "time"):
        if key not in data:
            return _err(f"{key.capitalize()} is required.")
    try:
        f = _clean(data)
    except ValueError as e:
        return _err(str(e))
    try:
        with db() as conn:
            if not _own_patient(conn, pid, doctor_id):
                return _err("Patient not found.", 404)
            new = conn.execute(
                "INSERT INTO appointments (doctor_id, patient_id, date, time, reason, status, flagged, note) "
                "VALUES (%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id",
                (doctor_id, pid, f["date"], f["time"], f.get("reason", ""), f.get("status", "Pending"),
                 f.get("flagged", False), f.get("note", ""))).fetchone()
            row = _fetch(conn, doctor_id, new["id"])
    except psycopg.errors.UniqueViolation:
        return _err(SLOT_TAKEN, 409)
    return jsonify(_to_appt(row)), 201


# ---------------- Update ----------------

@appointment_bp.put("/<code>")
def update_appointment(code):
    aid = _parse_id(code, "A")
    if not aid:
        return _err("Invalid appointment ID.")
    data = request.get_json(silent=True) or {}
    doctor_id = session["doctor_id"]
    try:
        f = _clean(data)
    except ValueError as e:
        return _err(str(e))
    new_pid = None
    if "patientId" in data:
        new_pid = _parse_id(data["patientId"], "P")
        if not new_pid:
            return _err("A valid patientId is required.")
    if not f and new_pid is None:
        return _err("No fields to update.")
    try:
        with db() as conn:
            cur = conn.execute(SELECT + "WHERE a.doctor_id=%s AND a.id=%s FOR UPDATE OF a", (doctor_id, aid)).fetchone()
            if not cur:
                return _err("Appointment not found.", 404)
            if new_pid is not None:
                if not _own_patient(conn, new_pid, doctor_id):
                    return _err("Patient not found.", 404)
                f["patient_id"] = new_pid
            if f:
                sets = ", ".join(f"{k} = %s" for k in f)  # keys are fixed names from _clean
                conn.execute(f"UPDATE appointments SET {sets}, updated_at = CURRENT_TIMESTAMP "
                             "WHERE id = %s AND doctor_id = %s", (*f.values(), aid, doctor_id))
            row = _fetch(conn, doctor_id, aid)
    except psycopg.errors.UniqueViolation:
        return _err(SLOT_TAKEN, 409)
    return jsonify(_to_appt(row))


# ---------------- Delete (not used by the page - cancelling just sets the status) ----------------

@appointment_bp.delete("/<code>")
def delete_appointment(code):
    aid = _parse_id(code, "A")
    if not aid:
        return _err("Invalid appointment ID.")
    with db() as conn:
        deleted = conn.execute("DELETE FROM appointments WHERE id=%s AND doctor_id=%s",
                               (aid, session["doctor_id"])).rowcount
    return jsonify(success=True, id=f"A{aid:03d}") if deleted else _err("Appointment not found.", 404)
