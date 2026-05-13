"""
Database module for CloudBuddy.
Uses SQLite for persistence and Fernet encryption for AWS credentials at rest.
"""

import sqlite3
import os
import uuid
from datetime import datetime
from cryptography.fernet import Fernet

# ---------------------------------------------------------------------------
# Encryption key management
# ---------------------------------------------------------------------------

_DB_DIR = os.path.dirname(os.path.abspath(__file__))
_SECRET_KEY_PATH = os.path.join(_DB_DIR, ".secret_key")
DB_PATH = os.path.join(_DB_DIR, "cloudbuddy.db")


def _load_or_create_secret_key() -> bytes:
    env_key = os.environ.get("SECRET_KEY")
    if env_key:
        return env_key.encode()
    if os.path.exists(_SECRET_KEY_PATH):
        with open(_SECRET_KEY_PATH, "rb") as f:
            return f.read().strip()
    key = Fernet.generate_key()
    with open(_SECRET_KEY_PATH, "wb") as f:
        f.write(key)
    return key


FERNET_KEY = _load_or_create_secret_key()
_fernet = Fernet(FERNET_KEY)
JWT_SECRET = FERNET_KEY.decode()

# ---------------------------------------------------------------------------
# Encryption helpers  (UNCHANGED)
# ---------------------------------------------------------------------------

def encrypt(plaintext: str) -> str:
    return _fernet.encrypt(plaintext.encode()).decode()


def decrypt(token: str) -> str:
    return _fernet.decrypt(token.encode()).decode()


# ---------------------------------------------------------------------------
# Database connection  (UNCHANGED)
# ---------------------------------------------------------------------------

def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


# ---------------------------------------------------------------------------
# init_db — original tables preserved, three new tables ADDED below
# ---------------------------------------------------------------------------

def init_db():
    """Create all tables if they don't exist."""
    conn = get_db()
    try:
        conn.executescript("""
            -- ── ORIGINAL TABLES (unchanged) ──────────────────────────────
            CREATE TABLE IF NOT EXISTS users (
                id          TEXT PRIMARY KEY,
                email       TEXT UNIQUE NOT NULL,
                password    TEXT NOT NULL,
                name        TEXT NOT NULL,
                created_at  TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS user_credentials (
                id              TEXT PRIMARY KEY,
                user_id         TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                aws_access_key  TEXT NOT NULL,
                aws_secret_key  TEXT NOT NULL,
                created_at      TEXT NOT NULL,
                updated_at      TEXT NOT NULL
            );

            -- ── NEW TABLES (Phase 3) ──────────────────────────────────────

            CREATE TABLE IF NOT EXISTS daily_usage (
                id          TEXT PRIMARY KEY,
                user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                date        TEXT NOT NULL,
                service     TEXT NOT NULL,
                cost        REAL NOT NULL DEFAULT 0.0,
                usage       REAL NOT NULL DEFAULT 0.0,
                usage_units TEXT NOT NULL DEFAULT 'hours',
                carbon_kg   REAL NOT NULL DEFAULT 0.0,
                region      TEXT NOT NULL DEFAULT 'us-east-1',
                UNIQUE(date, service)
            );

            CREATE TABLE IF NOT EXISTS forecasts (
                id            TEXT PRIMARY KEY,
                user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                forecast_date TEXT NOT NULL,
                service       TEXT NOT NULL,
                mean_value    REAL NOT NULL DEFAULT 0.0,
                lower_bound   REAL NOT NULL DEFAULT 0.0,
                upper_bound   REAL NOT NULL DEFAULT 0.0,
                region        TEXT NOT NULL DEFAULT 'us-east-1',
                UNIQUE(forecast_date, service)
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id          TEXT PRIMARY KEY,
                user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                action_type TEXT NOT NULL,
                resource_id TEXT,
                status      TEXT NOT NULL DEFAULT 'pending',
                details     TEXT,
                timestamp   TEXT NOT NULL
            );
        """)
        conn.commit()
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# User helpers  (UNCHANGED)
# ---------------------------------------------------------------------------

def create_user(email: str, password_hash: str, name: str) -> dict:
    conn = get_db()
    try:
        user_id = str(uuid.uuid4())
        now = datetime.utcnow().isoformat()
        conn.execute(
            "INSERT INTO users (id, email, password, name, created_at) VALUES (?, ?, ?, ?, ?)",
            (user_id, email, password_hash, name, now),
        )
        conn.commit()
        return {"id": user_id, "email": email, "name": name, "created_at": now}
    finally:
        conn.close()


def get_user_by_email(email: str) -> dict | None:
    conn = get_db()
    try:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def get_user_by_id(user_id: str) -> dict | None:
    conn = get_db()
    try:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Credential helpers  (UNCHANGED)
# ---------------------------------------------------------------------------

def save_credentials(user_id: str, aws_access_key: str, aws_secret_key: str) -> dict:
    conn = get_db()
    try:
        now = datetime.utcnow().isoformat()
        cred_id = str(uuid.uuid4())
        enc_access = encrypt(aws_access_key)
        enc_secret = encrypt(aws_secret_key)
        conn.execute("DELETE FROM user_credentials WHERE user_id = ?", (user_id,))
        conn.execute(
            "INSERT INTO user_credentials (id, user_id, aws_access_key, aws_secret_key, created_at, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (cred_id, user_id, enc_access, enc_secret, now, now),
        )
        conn.commit()
        return {"id": cred_id, "user_id": user_id, "created_at": now, "updated_at": now}
    finally:
        conn.close()


def get_credentials(user_id: str) -> dict | None:
    conn = get_db()
    try:
        row = conn.execute(
            "SELECT * FROM user_credentials WHERE user_id = ?", (user_id,)
        ).fetchone()
        if not row:
            return None
        return {
            "id": row["id"],
            "user_id": row["user_id"],
            "aws_access_key": decrypt(row["aws_access_key"]),
            "aws_secret_key": decrypt(row["aws_secret_key"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }
    finally:
        conn.close()


def credentials_exist(user_id: str) -> bool:
    conn = get_db()
    try:
        row = conn.execute(
            "SELECT 1 FROM user_credentials WHERE user_id = ?", (user_id,)
        ).fetchone()
        return row is not None
    finally:
        conn.close()


def delete_credentials(user_id: str) -> bool:
    conn = get_db()
    try:
        cursor = conn.execute(
            "DELETE FROM user_credentials WHERE user_id = ?", (user_id,)
        )
        conn.commit()
        return cursor.rowcount > 0
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# daily_usage helpers  (NEW)
# ---------------------------------------------------------------------------

def insert_daily_usage(
    user_id: str,
    date: str,
    service: str,
    cost: float,
    usage: float,
    usage_units: str = "hours",
    carbon_kg: float = 0.0,
    region: str = "us-east-1",
) -> dict:
    conn = get_db()
    try:
        row_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO daily_usage (id, user_id, date, service, cost, usage, usage_units, carbon_kg, region) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (row_id, user_id, date, service, cost, usage, usage_units, carbon_kg, region),
        )
        conn.commit()
        return {"id": row_id}
    finally:
        conn.close()


def get_daily_usage(user_id: str, start_date: str, end_date: str) -> list[dict]:
    conn = get_db()
    try:
        rows = conn.execute(
            "SELECT * FROM daily_usage WHERE user_id = ? AND date >= ? AND date < ? ORDER BY date ASC",
            (user_id, start_date, end_date),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def clear_daily_usage(user_id: str) -> None:
    """Delete all daily_usage rows for a user before a fresh sync."""
    conn = get_db()
    try:
        conn.execute("DELETE FROM daily_usage WHERE user_id = ?", (user_id,))
        conn.commit()
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# forecasts helpers  (NEW)
# ---------------------------------------------------------------------------

def insert_forecast(
    user_id: str,
    forecast_date: str,
    service: str,
    mean_value: float,
    lower_bound: float,
    upper_bound: float,
    region: str = "us-east-1",
) -> dict:
    conn = get_db()
    try:
        row_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO forecasts (id, user_id, forecast_date, service, mean_value, lower_bound, upper_bound, region) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (row_id, user_id, forecast_date, service, mean_value, lower_bound, upper_bound, region),
        )
        conn.commit()
        return {"id": row_id}
    finally:
        conn.close()


def get_forecasts(user_id: str, start_date: str, end_date: str) -> list[dict]:
    conn = get_db()
    try:
        rows = conn.execute(
            "SELECT * FROM forecasts WHERE user_id = ? AND forecast_date >= ? AND forecast_date <= ? "
            "ORDER BY forecast_date ASC",
            (user_id, start_date, end_date),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def clear_forecasts(user_id: str) -> None:
    conn = get_db()
    try:
        conn.execute("DELETE FROM forecasts WHERE user_id = ?", (user_id,))
        conn.commit()
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# audit_log helpers  (NEW)
# ---------------------------------------------------------------------------

def create_audit_log(
    user_id: str,
    action_type: str,
    resource_id: str | None = None,
    status: str = "pending",
    details: str | None = None,
) -> dict:
    conn = get_db()
    try:
        log_id = str(uuid.uuid4())
        now = datetime.utcnow().isoformat()
        conn.execute(
            "INSERT INTO audit_logs (id, user_id, action_type, resource_id, status, details, timestamp) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (log_id, user_id, action_type, resource_id, status, details, now),
        )
        conn.commit()
        return {"id": log_id, "timestamp": now}
    finally:
        conn.close()


def update_audit_log(log_id: str, status: str, details: str | None = None) -> bool:
    conn = get_db()
    try:
        conn.execute(
            "UPDATE audit_logs SET status = ?, details = ? WHERE id = ?",
            (status, details, log_id),
        )
        conn.commit()
        return True
    finally:
        conn.close()


def get_audit_log_by_id(log_id: str) -> dict | None:
    conn = get_db()
    try:
        row = conn.execute("SELECT * FROM audit_logs WHERE id = ?", (log_id,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def get_audit_logs_for_user(user_id: str, limit: int = 100, offset: int = 0) -> list[dict]:
    """Return audit log entries for a user, newest first."""
    conn = get_db()
    try:
        rows = conn.execute(
            "SELECT * FROM audit_logs WHERE user_id = ? ORDER BY timestamp DESC LIMIT ? OFFSET ?",
            (user_id, limit, offset),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()