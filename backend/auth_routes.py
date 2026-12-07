# auth_routes.py – doctor accounts: register, login, profile, email links, password reset, SUS
import os
import re

import psycopg
from flask import Blueprint, request, jsonify, session, current_app
from werkzeug.security import generate_password_hash, check_password_hash
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired

import security
from database import db
from validators import check_data_image

auth_bp = Blueprint("auth", __name__, url_prefix="/api")

# links in the (printed) emails use the FIRST address of FRONTEND_URL
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:5500").split(",")[0].strip().rstrip("/")
RESET_PAGE = os.environ.get("RESET_PAGE", "reset-password.html")

USER_FIELDS = ("id", "username", "full_name", "email", "specialty", "phone", "title", "department", "bio", "avatar")
PROFILE_LIMITS = {"full_name": 100, "phone": 25, "title": 60, "specialty": 80, "department": 80, "bio": 500}
LABELS = {"full_name": "Name", "phone": "Phone", "title": "Title", "specialty": "Specialty",
          "department": "Department", "bio": "Bio", "email": "Email"}

_tokens = None


def _get_tokens():  # created on first use so it picks up app.secret_key
    global _tokens
    if _tokens is None:
        _tokens = URLSafeTimedSerializer(current_app.secret_key)
    return _tokens


def error(msg, code=400):
    return jsonify(error=msg), code


def password_problem(pw):
    missing = []
    if len(pw) < 8: missing.append("at least 8 characters")
    if not re.search(r"\d", pw): missing.append("at least 1 number")
    if not re.search(r"[A-Z]", pw): missing.append("at least 1 uppercase letter")
    return "Password needs: " + ", ".join(missing) + "." if missing else None


def fake_email(to, subject, link):  # demo: print instead of sending a real email
    print(f"\n===== EMAIL to {to} | {subject} =====\n{link}\n", flush=True)


def user_json(d):
    return {k: d[k] for k in USER_FIELDS}


def _send_confirmation(email):
    base = os.environ.get("BACKEND_URL") or request.host_url.rstrip("/")
    token = _get_tokens().dumps(email, salt="verify")
    fake_email(email, "Confirm your account", f"{base}/api/verify-email/{token}")


def _valid_email(email):
    return len(email) <= 254 and re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)


# ---------------- Register / confirm / login ----------------

@auth_bp.post("/register")
def register():
    f = request.get_json(silent=True) or {}
    username = str(f.get("username") or "").strip()
    email = str(f.get("email") or "").strip().lower()
    full_name = str(f.get("full_name") or "").strip()
    specialty = str(f.get("specialty") or "").strip()
    pw = f.get("password") or ""
    if not isinstance(pw, str):
        return error("Invalid password.")
    if not (username and email and full_name):
        return error("All fields are required.")
    if len(username) > 50 or len(full_name) > 100 or len(specialty) > 80:
        return error("Username (max 50), name (max 100) or specialty (max 80) is too long.")
    if not _valid_email(email):
        return error("Please enter a valid email address.")
    if f.get("confirm_password", pw) != pw:
        return error("Passwords do not match.")
    if password_problem(pw):
        return error(password_problem(pw))
    try:
        with db() as conn:
            conn.execute(
                "INSERT INTO doctors (username, email, full_name, specialty, password_hash) VALUES (%s,%s,%s,%s,%s)",
                (username, email, full_name, specialty, generate_password_hash(pw)))
    except psycopg.errors.UniqueViolation:
        return error("Username or email is already registered.", 409)
    _send_confirmation(email)
    return jsonify(message="Registered. Check your email (terminal) for the confirmation link."), 201


@auth_bp.get("/verify-email/<token>")
def verify_email(token):
    try:
        email = _get_tokens().loads(token, salt="verify", max_age=86400)
    except (BadSignature, SignatureExpired):
        return error("Invalid or expired confirmation link.")
    with db() as conn:
        conn.execute("UPDATE doctors SET confirmed=TRUE WHERE email=%s", (email,))
    return jsonify(message="Email confirmed. You can now log in.")


@auth_bp.post("/resend-verification")
def resend_verification():
    if not security.allow(f"resend:{request.remote_addr}", 6):
        return error("Too many requests. Please wait a few minutes.", 429)
    email = str((request.get_json(silent=True) or {}).get("email") or "").strip().lower()
    with db() as conn:
        doc = conn.execute("SELECT confirmed FROM doctors WHERE email=%s", (email,)).fetchone()
    if doc and not doc["confirmed"]:
        _send_confirmation(email)
    # same answer whether the email exists or not
    return jsonify(message="If that account exists and is not confirmed yet, a new confirmation link has been sent.")


@auth_bp.post("/login")
def login():
    f = request.get_json(silent=True) or {}
    who, pw = str(f.get("username") or "").strip(), f.get("password") or ""
    ukey = f"login:{request.remote_addr}:{who.lower()}"
    ikey = f"loginip:{request.remote_addr}"
    if max(security.blocked_for(ukey), security.blocked_for(ikey)):
        return error("Too many failed attempts. Please try again in a few minutes.", 429)
    with db() as conn:
        doc = conn.execute("SELECT * FROM doctors WHERE username=%s OR email=%s", (who, who.lower())).fetchone()
    if not isinstance(pw, str) or not doc or not check_password_hash(doc["password_hash"], pw):
        security.add_failure(ukey, 5)    # 5 wrong tries for one login -> blocked 5 minutes
        security.add_failure(ikey, 30)   # 30 wrong tries from one address -> blocked 5 minutes
        return error("Invalid username or password.", 401)
    security.clear(ukey)
    if not doc["confirmed"]:
        return error("Please confirm your email before logging in.", 403)
    session.clear()
    session.permanent = True             # expires after 8 hours (see app.py)
    session["doctor_id"] = doc["id"]
    return jsonify(user=user_json(doc))


@auth_bp.post("/logout")
def logout():
    session.clear()
    return jsonify(message="Logged out.")


# ---------------- Profile ----------------

def _current_doctor():
    if "doctor_id" not in session:
        return None
    with db() as conn:
        doc = conn.execute("SELECT * FROM doctors WHERE id=%s", (session["doctor_id"],)).fetchone()
    if not doc:
        session.clear()
    return doc


@auth_bp.get("/me")
def me():
    doc = _current_doctor()
    if not doc:
        return error("Not logged in.", 401)
    return jsonify(user=user_json(doc))


@auth_bp.put("/me")
def update_me():
    doc = _current_doctor()
    if not doc:
        return error("Not logged in.", 401)
    f = request.get_json(silent=True) or {}
    updates = {}
    for key in ("full_name", "email", "phone", "title", "specialty", "department", "bio"):
        if key not in f:
            continue
        v = f[key] if f[key] is not None else ""
        if not isinstance(v, str):
            return error(f"{LABELS[key]} must be text.")
        v = v.strip().lower() if key == "email" else v.strip()
        if key == "full_name" and not v:
            return error("Name is required.")
        if key == "email" and not _valid_email(v):
            return error("Please enter a valid email address.")
        limit = PROFILE_LIMITS.get(key)
        if limit and len(v) > limit:
            return error(f"{LABELS[key]} must be at most {limit} characters.")
        updates[key] = v
    if "avatar" in f:
        v = f["avatar"]
        if v in (None, ""):
            updates["avatar"] = ""       # remove the photo
        elif isinstance(v, str):
            try:
                updates["avatar"] = check_data_image(v.strip())
            except ValueError as e:
                return error(str(e))
        else:
            return error("Avatar must be an image.")
    if not updates:
        return error("No fields to update.")

    email_changed = "email" in updates and updates["email"] != doc["email"]
    if "email" in updates and not email_changed:
        del updates["email"]
    assignments = [f"{k} = %s" for k in updates]   # keys come from the fixed list above
    values = list(updates.values())
    if email_changed:
        assignments.append("confirmed = FALSE")     # new address must be confirmed again
    try:
        with db() as conn:
            if email_changed and conn.execute("SELECT 1 FROM doctors WHERE email=%s AND id<>%s",
                                              (updates["email"], doc["id"])).fetchone():
                return error("This email already belongs to another doctor.", 409)
            if assignments:
                conn.execute(f"UPDATE doctors SET {', '.join(assignments)} WHERE id=%s", (*values, doc["id"]))
            fresh = conn.execute("SELECT * FROM doctors WHERE id=%s", (doc["id"],)).fetchone()
    except psycopg.errors.UniqueViolation:
        return error("This email already belongs to another doctor.", 409)
    msg = "Profile updated."
    if email_changed:
        _send_confirmation(updates["email"])
        msg = "Profile updated. Please confirm your new email address with the link we sent."
    return jsonify(user=user_json(fresh), message=msg)


# ---------------- Password reset ----------------

@auth_bp.post("/forgot-password")
def forgot_password():
    if not security.allow(f"forgot:{request.remote_addr}", 6):
        return error("Too many requests. Please wait a few minutes.", 429)
    email = str((request.get_json(silent=True) or {}).get("email") or "").strip().lower()
    
    print(f"\n\n>>> [DEBUG] Looking for email: '{email}'", flush=True)
    
    with db() as conn:
        doc = conn.execute("SELECT * FROM doctors WHERE email=%s", (email,)).fetchone()
        
    print(f">>> [DEBUG] Found in DB? {bool(doc)}\n\n", flush=True)
    
    if doc:  # last part of the hash makes the link single-use
        token = _get_tokens().dumps({"id": doc["id"], "h": doc["password_hash"][-12:]}, salt="reset")
        fake_email(email, "Reset your password", f"{FRONTEND_URL}/{RESET_PAGE}?token={token}")
    return jsonify(message="If that email is registered, a reset link has been sent.")

@auth_bp.post("/reset-password/<token>")
def reset_password(token):
    try:
        data = _get_tokens().loads(token, salt="reset", max_age=3600)
    except (BadSignature, SignatureExpired):
        return error("Reset link is invalid or expired.")
    f = request.get_json(silent=True) or {}
    pw = f.get("password") or ""
    if not isinstance(pw, str):
        return error("Invalid password.")
    if f.get("confirm_password", pw) != pw:
        return error("Passwords do not match.")
    if password_problem(pw):
        return error(password_problem(pw))
    with db() as conn:
        doc = conn.execute("SELECT * FROM doctors WHERE id=%s", (data["id"],)).fetchone()
        if not doc or doc["password_hash"][-12:] != data["h"]:
            return error("Reset link was already used.")
        conn.execute("UPDATE doctors SET password_hash=%s WHERE id=%s", (generate_password_hash(pw), doc["id"]))
    return jsonify(message="Password updated. Please log in.")


# ---------------- SUS questionnaire ----------------

def sus_score(answers):
    """Odd questions: answer-1. Even questions: 5-answer. Sum x 2.5 = 0-100."""
    return sum((a - 1) if i % 2 == 0 else (5 - a) for i, a in enumerate(answers)) * 2.5


@auth_bp.post("/sus")  # stays open: testers fill it in without an account
def submit_sus():
    f = request.get_json(silent=True) or {}
    answers = f.get("answers") or [f.get(f"q{i}") for i in range(1, 11)]
    try:
        answers = [int(a) for a in answers]
        assert len(answers) == 10 and all(1 <= a <= 5 for a in answers)
    except (TypeError, ValueError, AssertionError):
        return error("Please answer all 10 questions with a number from 1 to 5.")
    comment = str(f.get("comment") or "").strip()[:1000]
    score = sus_score(answers)
    with db() as conn:
        conn.execute("INSERT INTO sus_responses (answers, score, comment) VALUES (%s,%s,%s)", (answers, score, comment))
    return jsonify(message="Thank you for your feedback!", score=score), 201


@auth_bp.get("/sus/results")
def sus_results():
    if "doctor_id" not in session:
        return error("Not logged in.", 401)
    with db() as conn:
        rows = conn.execute("SELECT id, answers, score, comment FROM sus_responses ORDER BY id").fetchall()
    average = round(sum(r["score"] for r in rows) / len(rows), 1) if rows else None
    return jsonify(count=len(rows), average=average, responses=rows)
