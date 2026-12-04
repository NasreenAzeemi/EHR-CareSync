# CareSync backend entry point.
import os
from dotenv import load_dotenv
load_dotenv()

from flask import Flask, request

from auth_routes import auth_bp
from patient_routes import patient_bp

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "dev-change-me")

@app.after_request
def allow_frontend(resp):
    if request.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"  # never cache medical data
        
    origin = request.headers.get("Origin")
    # THIS IS THE FIX: Accept BOTH localhost and 127.0.0.1 on port 5500
    allowed_origins = ["http://localhost:5500", "http://127.0.0.1:5500"]
    
    if origin in allowed_origins:
        resp.headers["Access-Control-Allow-Origin"] = origin
        resp.headers["Access-Control-Allow-Credentials"] = "true"
        resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
        resp.headers["Access-Control-Allow-Methods"] = "GET,POST,PUT,DELETE,OPTIONS"
        
    return resp

app.register_blueprint(auth_bp)
app.register_blueprint(patient_bp)

if __name__ == "__main__":
    app.run(debug=True, port=5000)