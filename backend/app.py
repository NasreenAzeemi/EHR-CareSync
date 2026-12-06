# CareSync backend entry point.   Run:  python app.py
import os
import secrets
from datetime import timedelta

from dotenv import load_dotenv
load_dotenv()  # reads .env (DATABASE_URL, SECRET_KEY, FRONTEND_URL, RESET_PAGE, FLASK_DEBUG)

from flask import Flask, request, jsonify

from database import init_db
from auth_routes import auth_bp
from patient_routes import patient_bp
from appointment_routes import appointment_bp

# FRONTEND_URL may list several addresses separated by commas
FRONTEND_ORIGINS = [u.strip().rstrip("/") for u in os.environ.get("FRONTEND_URL", "http://localhost:5500").split(",") if u.strip()]


def load_secret_key():
    """SECRET_KEY from .env. Missing or still a placeholder -> a random key for this run."""
    key = os.environ.get("SECRET_KEY", "").strip()
    placeholder = (not key or len(key) < 16
                   or key.lower().startswith(("change", "your", "dev-", "replace", "placeholder", "secret")))
    if placeholder:
        print("WARNING: SECRET_KEY is missing or a placeholder -> using a random key for this run "
              "(everyone is logged out when the server restarts). Put a long random value in .env.", flush=True)
        return secrets.token_hex(32)
    return key


app = Flask(__name__)
app.secret_key = load_secret_key()
app.config.update(
    MAX_CONTENT_LENGTH=8 * 1024 * 1024,              # requests bigger than 8 MB are refused (413)
    SESSION_COOKIE_HTTPONLY=True,                    # JavaScript cannot read the login cookie
    SESSION_COOKIE_SAMESITE="Lax",
    PERMANENT_SESSION_LIFETIME=timedelta(hours=8),   # login expires after 8 hours
)

init_db()  # creates / upgrades all tables in the right order


@app.after_request
def allow_frontend(resp):
    if request.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"  # never cache medical data in the browser
    origin = request.headers.get("Origin")
    if origin in FRONTEND_ORIGINS:  # simple CORS for the frontend
        resp.headers["Access-Control-Allow-Origin"] = origin
        resp.headers["Access-Control-Allow-Credentials"] = "true"
        resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
        resp.headers["Access-Control-Allow-Methods"] = "GET,POST,PUT,DELETE,OPTIONS"
        resp.headers["Vary"] = "Origin"
    return resp


def _json_errors(code, message):
    def handler(e):
        if request.path.startswith("/api/"):
            return jsonify(error=message), code
        return e
    app.register_error_handler(code, handler)


_json_errors(404, "Not found.")
_json_errors(405, "Method not allowed.")
_json_errors(413, "Request too large (maximum 8 MB).")
_json_errors(500, "Internal server error.")

app.register_blueprint(auth_bp)
app.register_blueprint(patient_bp)
app.register_blueprint(appointment_bp)


if __name__ == "__main__":
    debug = os.environ.get("FLASK_DEBUG", "0").strip().lower() in ("1", "true", "yes", "on")
    app.run(debug=debug, port=5000)
