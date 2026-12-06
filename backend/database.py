# database.py – connection + all tables (created in the right order at startup)
import os
import psycopg
from psycopg.rows import dict_row
from dotenv import load_dotenv

load_dotenv()  # reads the .env file (if there is one)

# No password in the code: set DATABASE_URL in .env
DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://postgres@localhost:5432/caresync_db")


def db():
    return psycopg.connect(DATABASE_URL, row_factory=dict_row)  # "with db() as conn" commits and closes


SCHEMA = """
CREATE TABLE IF NOT EXISTS doctors (
    id SERIAL PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE doctors ADD COLUMN IF NOT EXISTS specialty TEXT NOT NULL DEFAULT '';
ALTER TABLE doctors ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
ALTER TABLE doctors ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT '';
ALTER TABLE doctors ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT '';
ALTER TABLE doctors ADD COLUMN IF NOT EXISTS bio TEXT NOT NULL DEFAULT '';
ALTER TABLE doctors ADD COLUMN IF NOT EXISTS avatar TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS sus_responses (
    id SERIAL PRIMARY KEY,
    answers INTEGER[] NOT NULL,
    score REAL NOT NULL,
    comment TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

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
);
ALTER TABLE patients ALTER COLUMN doctor_id DROP DEFAULT;  -- old databases: never fall back to doctor 1
CREATE INDEX IF NOT EXISTS patients_doctor_id_idx ON patients (doctor_id);

CREATE TABLE IF NOT EXISTS appointments (
    id          SERIAL PRIMARY KEY,
    doctor_id   INTEGER NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    patient_id  INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    date        DATE NOT NULL,
    time        TEXT NOT NULL,
    reason      TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'Pending',
    flagged     BOOLEAN NOT NULL DEFAULT FALSE,
    note        TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS appointments_doctor_idx ON appointments (doctor_id);
-- the database itself refuses double booking (one doctor, same date+time) unless cancelled
CREATE UNIQUE INDEX IF NOT EXISTS appointments_slot_uniq
    ON appointments (doctor_id, date, time) WHERE status <> 'Cancelled';
"""


def init_db():
    with db() as conn:
        conn.execute(SCHEMA)
