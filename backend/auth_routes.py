# auth_routes.py

import os
import re

import psycopg
from flask import Blueprint, request, jsonify, session
from werkzeug.security import generate_password_hash, check_password_hash
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired

from database import db

auth_bp = Blueprint("auth", __name__, url_prefix="/api")

FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:5500")
BACKEND_URL = "http://localhost:5000"
RESET_PAGE = "reset-password.html"

# Serializer needs the app's secret key; Flask sets it in app.py.
# We defer creating it until first use so it picks up app.secret_key.
_tokens = None

def _get_tokens():
    global _tokens
    if _tokens is None:
        from flask import current_app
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


def fake_email(to, subject, link):
    print(f"\n===== EMAIL to {to} | {subject} =====\n{link}\n", flush=True)


def user_json(d):
    return {"id": d["id"], "username": d["username"], "full_name": d["full_name"], "email": d["email"]}


# Ensure tables exist
with db() as conn:
    conn.execute("""CREATE TABLE IF NOT EXISTS doctors (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        confirmed BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)""")
    conn.execute("""CREATE TABLE IF NOT EXISTS sus_responses (
        id SERIAL PRIMARY KEY,
        answers INTEGER[] NOT NULL,
        score REAL NOT NULL,
        comment TEXT,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)""")


# ---------------- Auth ----------------

@auth_bp.post("/register")
def register():
    f = request.get_json(silent=True) or {}
    username, email = (f.get("username") or "").strip(), (f.get("email") or "").strip().lower()
    full_name, pw = (f.get("full_name") or "").strip(), f.get("password") or ""
    if not (username and email and full_name):
        return error("All fields are required.")
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        return error("Please enter a valid email address.")
    if f.get("confirm_password", pw) != pw:
        return error("Passwords do not match.")
    if password_problem(pw):
        return error(password_problem(pw))
    try:
        with db() as conn:
            conn.execute(
                "INSERT INTO doctors (username, email, full_name, password_hash) VALUES (%s,%s,%s,%s)",
                (username, email, full_name, generate_password_hash(pw)),
            )
    except psycopg.errors.UniqueViolation:
        return error("Username or email is already registered.", 409)
    token = _get_tokens().dumps(email, salt="verify")
    fake_email(email, "Confirm your account", f"{BACKEND_URL}/api/verify-email/{token}")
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


@auth_bp.post("/login")
def login():
    f = request.get_json(silent=True) or {}
    who, pw = (f.get("username") or "").strip(), f.get("password") or ""
    with db() as conn:
        doc = conn.execute("SELECT * FROM doctors WHERE username=%s OR email=%s", (who, who.lower())).fetchone()
    if not doc or not check_password_hash(doc["password_hash"], pw):
        return error("Invalid username or password.", 401)
    if not doc["confirmed"]:
        return error("Please confirm your email before logging in.", 403)
    session.clear()
    session["doctor_id"] = doc["id"]
    return jsonify(user=user_json(doc))


@auth_bp.post("/logout")
def logout():
    session.clear()
    return jsonify(message="Logged out.")


@auth_bp.get("/me")
def me():
    if "doctor_id" not in session:
        return error("Not logged in.", 401)
    with db() as conn:
        doc = conn.execute("SELECT * FROM doctors WHERE id=%s", (session["doctor_id"],)).fetchone()
    if not doc:
        session.clear()
        return error("Not logged in.", 401)
    return jsonify(user=user_json(doc))


@auth_bp.post("/forgot-password")
def forgot_password():
    email = ((request.get_json(silent=True) or {}).get("email") or "").strip().lower()
    with db() as conn:
        doc = conn.execute("SELECT * FROM doctors WHERE email=%s", (email,)).fetchone()
    if doc:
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
    if f.get("confirm_password", pw) != pw:
        return error("Passwords do not match.")
    if password_problem(pw):
        return error(password_problem(pw))
    with db() as conn:
        doc = conn.execute("SELECT * FROM doctors WHERE id=%s", (data["id"],)).fetchone()
        if not doc or doc["password_hash"][-12:] != data["h"]:
            return error("Reset link was already used.")
        conn.execute("UPDATE doctors SET password_hash=%s WHERE id=%s",
                     (generate_password_hash(pw), doc["id"]))
    return jsonify(message="Password updated. Please log in.")


# ---------------- SUS ----------------

def sus_score(answers):
    return sum((a - 1) if i % 2 == 0 else (5 - a) for i, a in enumerate(answers)) * 2.5


@auth_bp.post("/sus")
def submit_sus():
    f = request.get_json(silent=True) or {}
    answers = f.get("answers") or [f.get(f"q{i}") for i in range(1, 11)]
    try:
        answers = [int(a) for a in answers]
        assert len(answers) == 10 and all(1 <= a <= 5 for a in answers)
    except (TypeError, ValueError, AssertionError):
        return error("Please answer all 10 questions with a number from 1 to 5.")
    score = sus_score(answers)
    with db() as conn:
        conn.execute("INSERT INTO sus_responses (answers, score, comment) VALUES (%s,%s,%s)",
                     (answers, score, (f.get("comment") or "").strip()))
    return jsonify(message="Thank you for your feedback!", score=score), 201


@auth_bp.get("/sus/results")
def sus_results():
    with db() as conn:
        rows = conn.execute("SELECT id, answers, score, comment FROM sus_responses ORDER BY id").fetchall()
    average = round(sum(r["score"] for r in rows) / len(rows), 1) if rows else None
    return jsonify(count=len(rows), average=average, responses=rows)