
# Patient CRUD blueprint: PostgreSQL + parameterized queries + doctor isolation.

from datetime import datetime

import psycopg
from psycopg.types.json import Jsonb
from flask import Blueprint, request, jsonify, session

from database import db

patient_bp = Blueprint("patients", __name__, url_prefix="/api/patients")

PATIENT_COLUMNS = """
    id, doctor_id, first_name, last_name, gender, dob,
    height_cm, weight_kg, blood_group, allergies, other_allergies,
    medical_history, medications, immunizations, lab_results,
    radiology_images, vitals, billing, avatar,
    created_at, updated_at
"""

# JSON key the frontend sends  ->  PostgreSQL column
FIELD_MAP = {
    "firstName":      "first_name",
    "lastName":       "last_name",
    "gender":         "gender",
    "dob":            "dob",
    "heightCm":       "height_cm",
    "weightKg":       "weight_kg",
    "bloodGroup":     "blood_group",
    "allergies":      "allergies",
    "otherAllergies": "other_allergies",
    "medicalHistory": "medical_history",
    "medications":    "medications",
    "immunizations":  "immunizations",
    "labResults":     "lab_results",
    "radiologyImages":"radiology_images",
    "vitals":         "vitals",
    "billing":        "billing",
    "avatar":         "avatar",
}

# Safety net: create the table if Step 1 SQL was not run. No-op if it already exists.

with db() as _conn:
    _conn.execute("""
        CREATE TABLE IF NOT EXISTS patients (
            id               SERIAL PRIMARY KEY,
            doctor_id        INTEGER NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
            first_name       TEXT NOT NULL DEFAULT '',
            last_name        TEXT NOT NULL DEFAULT '',
            gender           TEXT NOT NULL DEFAULT 'Other',
            dob              DATE,
            height_cm        NUMERIC(5,1),
            weight_kg        NUMERIC(5,1),
            blood_group      TEXT,
            allergies        JSONB NOT NULL DEFAULT '[]'::jsonb,
            other_allergies  TEXT NOT NULL DEFAULT '',
            medical_history  TEXT NOT NULL DEFAULT '',
            medications      JSONB NOT NULL DEFAULT '[]'::jsonb,
            immunizations    JSONB NOT NULL DEFAULT '[]'::jsonb,
            lab_results      TEXT NOT NULL DEFAULT '',
            radiology_images JSONB NOT NULL DEFAULT '[]'::jsonb,
            vitals           TEXT NOT NULL DEFAULT '',
            billing          JSONB NOT NULL DEFAULT '{"amount":0,"status":"Pending"}'::jsonb,
            avatar           TEXT NOT NULL DEFAULT 'images/default-avatar.svg',
            created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )""")
    # Existing databases: remove the old "DEFAULT 1" so a patient can never silently land on doctor 1
    _conn.execute("ALTER TABLE patients ALTER COLUMN doctor_id DROP DEFAULT")
    _conn.execute("CREATE INDEX IF NOT EXISTS patients_doctor_id_idx ON patients (doctor_id)")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

@patient_bp.before_request
def require_login():
    """Every patient route needs a logged-in doctor. No session -> 401 (never fall back to doctor 1)."""
    if request.method == "OPTIONS":
        return None  # let the CORS preflight through
    if not session.get("doctor_id"):
        return jsonify(error="Not logged in."), 401


def _current_doctor_id():
    """The logged-in doctor's id (before_request guarantees it exists)."""
    return session["doctor_id"]


def _normalize_code(code):
    """Accept 'P001', 'p1' or '1' and return 'P001'. Return None if invalid."""
    s = str(code or "").strip()
    if not s:
        return None
    if s[0].upper() == "P":
        s = s[1:]
    if not s.isdigit():
        return None
    return f"P{int(s):03d}"


def _coerce(col, value):
    """Convert a JSON value into something psycopg can store in column `col`."""
    if col == "dob":
        if value in (None, ""):
            return None
        if isinstance(value, str):
            try:
                return datetime.strptime(value[:10], "%Y-%m-%d").date()
            except ValueError:
                raise ValueError("Date of birth must be in YYYY-MM-DD format.")
        return value

    if col in ("height_cm", "weight_kg"):
        if value in (None, ""):
            return None
        try:
            return float(value)
        except (TypeError, ValueError):
            raise ValueError(f"{col} must be a number.")

    if col == "gender":
        v = str(value or "Other").strip().capitalize()
        return v if v in ("Male", "Female", "Other") else "Other"

    if col in ("allergies", "medications", "immunizations", "radiology_images"):
        if value is None:
            return Jsonb([])
        if not isinstance(value, list):
            value = [value]
        return Jsonb(value)

    if col == "billing":
        if not isinstance(value, dict):
            value = {}
        status = str(value.get("status") or "Pending").capitalize()
        if status not in ("Paid", "Pending", "Overdue"):
            status = "Pending"
        try:
            amount = float(value.get("amount") or 0)
        except (TypeError, ValueError):
            amount = 0
        return Jsonb({"amount": amount, "status": status})

    if col == "avatar":
        s = str(value or "").strip()
        return s or "images/default-avatar.svg"

    if value is None:
        return ""
    return str(value).strip() if isinstance(value, str) else value


def _validate(data):
    for key, label in (("firstName", "First name"), ("lastName", "Last name")):
        if key in data and not str(data.get(key) or "").strip():
            return f"{label} is required."
    return None


def _to_patient(row):
    """DB row -> camelCase JSON object the frontend already understands."""
    def num(v):
        return float(v) if v is not None else 0

    return {
        "id":             f"P{row['id']:03d}",
        "doctorId":       row["doctor_id"],
        "firstName":      row["first_name"] or "",
        "lastName":       row["last_name"] or "",
        "gender":         row["gender"] or "Other",
        "dob":            row["dob"].isoformat() if row["dob"] else "",
        "heightCm":       num(row["height_cm"]),
        "weightKg":       num(row["weight_kg"]),
        "bloodGroup":     row["blood_group"] or "",
        "allergies":      row["allergies"] or [],
        "otherAllergies": row["other_allergies"] or "",
        "medicalHistory": row["medical_history"] or "",
        "medications":    row["medications"] or [],
        "immunizations":  row["immunizations"] or [],
        "labResults":     row["lab_results"] or "",
        "radiologyImages": row["radiology_images"] or [],
        "vitals":         row["vitals"] or "",
        "billing":        row["billing"] or {"amount": 0, "status": "Pending"},
        "avatar":         row["avatar"] or "images/default-avatar.svg",
        "createdAt":      row["created_at"].isoformat() if row["created_at"] else "",
        "updatedAt":      row["updated_at"].isoformat() if row["updated_at"] else "",
    }


# ---------------------------------------------------------------------------
# Routes — every query is doctor-scoped and parameterized
# ---------------------------------------------------------------------------

@patient_bp.get("")
def list_patients():
    doctor_id = _current_doctor_id()
    with db() as conn:
        rows = conn.execute(
            f"SELECT {PATIENT_COLUMNS} FROM patients WHERE doctor_id = %s ORDER BY id",
            (doctor_id,),
        ).fetchall()
    return jsonify([_to_patient(r) for r in rows])


@patient_bp.get("/<code>")
def get_patient(code):
    code = _normalize_code(code)
    if not code:
        return jsonify(error="Invalid patient ID."), 400
    doctor_id = _current_doctor_id()
    with db() as conn:
        row = conn.execute(
            f"SELECT {PATIENT_COLUMNS} FROM patients "
            "WHERE doctor_id = %s AND 'P' || LPAD(id::text, 3, '0') = %s",
            (doctor_id, code),
        ).fetchone()
    if not row:
        return jsonify(error="Patient not found."), 404
    return jsonify(_to_patient(row))


@patient_bp.post("")
def create_patient():
    data = request.get_json(silent=True) or {}
    err = _validate(data)
    if err:
        return jsonify(error=err), 400
    doctor_id = _current_doctor_id()

    columns = ["doctor_id"]
    values = [doctor_id]
    placeholders = ["%s"]
    try:
        for json_key, col in FIELD_MAP.items():
            if json_key in data:
                columns.append(col)
                values.append(_coerce(col, data[json_key]))
                placeholders.append("%s")
    except ValueError as e:
        return jsonify(error=str(e)), 400

    sql = (
        f"INSERT INTO patients ({', '.join(columns)}) "
        f"VALUES ({', '.join(placeholders)}) "
        f"RETURNING {PATIENT_COLUMNS}"
    )
    with db() as conn:
        row = conn.execute(sql, values).fetchone()
    return jsonify(_to_patient(row)), 201


@patient_bp.put("/<code>")
def update_patient(code):
    code = _normalize_code(code)
    if not code:
        return jsonify(error="Invalid patient ID."), 400
    data = request.get_json(silent=True) or {}
    err = _validate(data)
    if err:
        return jsonify(error=err), 400
    doctor_id = _current_doctor_id()

    assignments = []
    values = []
    try:
        for json_key, col in FIELD_MAP.items():
            if json_key in data:
                assignments.append(f"{col} = %s")
                values.append(_coerce(col, data[json_key]))
    except ValueError as e:
        return jsonify(error=str(e)), 400

    if not assignments:
        return jsonify(error="No fields to update."), 400

    assignments.append("updated_at = CURRENT_TIMESTAMP")
    values.extend([doctor_id, code])

    sql = (
        f"UPDATE patients SET {', '.join(assignments)} "
        "WHERE doctor_id = %s AND 'P' || LPAD(id::text, 3, '0') = %s "
        f"RETURNING {PATIENT_COLUMNS}"
    )
    with db() as conn:
        row = conn.execute(sql, values).fetchone()
    if not row:
        return jsonify(error="Patient not found."), 404
    return jsonify(_to_patient(row))


@patient_bp.delete("/<code>")
def delete_patient(code):
    code = _normalize_code(code)
    if not code:
        return jsonify(error="Invalid patient ID."), 400
    doctor_id = _current_doctor_id()
    with db() as conn:
        cur = conn.execute(
            "DELETE FROM patients "
            "WHERE doctor_id = %s AND 'P' || LPAD(id::text, 3, '0') = %s",
            (doctor_id, code),
        )
        deleted = cur.rowcount
    if not deleted:
        return jsonify(error="Patient not found."), 404
    return jsonify(success=True, id=code)