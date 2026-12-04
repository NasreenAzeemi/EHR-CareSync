# backend/database.py
import os
import psycopg
from psycopg.rows import dict_row

DATABASE_URL = os.environ.get(
    "DATABASE_URL",
    "postgresql://postgres:473522@localhost:5432/caresync_db",
)

def db():
    return psycopg.connect(DATABASE_URL, row_factory=dict_row)