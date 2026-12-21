import json
import os
import sqlite3
import time
from threading import Lock
from typing import Dict, Any, Optional
from app.config import settings
from app.services.auth import hash_password, verify_password

_db_lock = Lock()


def _resolve_db_path() -> str:
    if settings.DATABASE_PATH:
        return settings.DATABASE_PATH
    # Use project-local data/ directory locally; fall back to /tmp if filesystem is read-only (e.g., Vercel)
    project_root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    local_dir = os.path.join(project_root, "data")
    try:
        os.makedirs(local_dir, exist_ok=True)
        return os.path.join(local_dir, "budget_travel.db")
    except OSError:
        return "/tmp/budget_travel.db"


DB_PATH = _resolve_db_path()


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create users and saved_places tables if they do not exist."""
    with _db_lock:
        conn = _get_conn()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE,
                    password_hash TEXT NOT NULL,
                    created_at INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS saved_places (
                    user_id INTEGER NOT NULL,
                    place_id TEXT NOT NULL,
                    place_json TEXT NOT NULL,
                    saved_at INTEGER NOT NULL,
                    PRIMARY KEY (user_id, place_id),
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );
                """
            )
            conn.commit()
        finally:
            conn.close()


init_db()


def create_user(name: str, email: str, password: str) -> Optional[Dict[str, Any]]:
    """Register a new user. Returns None if email already exists."""
    norm_email = email.strip().lower()
    pw_hash = hash_password(password)
    now = int(time.time())
    with _db_lock:
        conn = _get_conn()
        try:
            cur = conn.execute(
                "INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
                (name.strip(), norm_email, pw_hash, now),
            )
            conn.commit()
            return {"id": cur.lastrowid, "name": name.strip(), "email": norm_email}
        except sqlite3.IntegrityError:
            return None
        finally:
            conn.close()


def authenticate_user(email: str, password: str) -> Optional[Dict[str, Any]]:
    """Verify credentials and return user dict, or None if invalid."""
    norm_email = email.strip().lower()
    with _db_lock:
        conn = _get_conn()
        try:
            row = conn.execute(
                "SELECT id, name, email, password_hash FROM users WHERE email = ?",
                (norm_email,),
            ).fetchone()
            if not row or not verify_password(password, row["password_hash"]):
                return None
            return {"id": row["id"], "name": row["name"], "email": row["email"]}
        finally:
            conn.close()


def get_saved_places(user_id: int) -> Dict[str, Any]:
    """Return all saved places for a user keyed by place_id."""
    with _db_lock:
        conn = _get_conn()
        try:
            rows = conn.execute(
                "SELECT place_id, place_json FROM saved_places WHERE user_id = ? ORDER BY saved_at DESC",
                (user_id,),
            ).fetchall()
            return {r["place_id"]: json.loads(r["place_json"]) for r in rows}
        finally:
            conn.close()


def upsert_saved_place(user_id: int, place_id: str, place_data: Dict[str, Any]) -> None:
    now = int(time.time())
    payload = json.dumps(place_data)
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute(
                """
                INSERT INTO saved_places (user_id, place_id, place_json, saved_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(user_id, place_id) DO UPDATE SET
                    place_json = excluded.place_json,
                    saved_at = excluded.saved_at
                """,
                (user_id, place_id, payload, now),
            )
            conn.commit()
        finally:
            conn.close()


def delete_saved_place(user_id: int, place_id: str) -> None:
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute(
                "DELETE FROM saved_places WHERE user_id = ? AND place_id = ?",
                (user_id, place_id),
            )
            conn.commit()
        finally:
            conn.close()


def clear_saved_places(user_id: int) -> None:
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute("DELETE FROM saved_places WHERE user_id = ?", (user_id,))
            conn.commit()
        finally:
            conn.close()


def sync_saved_places(user_id: int, local_places: Dict[str, Any]) -> Dict[str, Any]:
    """Merge localStorage places into the user's cloud bucket list and return the unified dict."""
    now = int(time.time())
    with _db_lock:
        conn = _get_conn()
        try:
            for pid, pdata in local_places.items():
                conn.execute(
                    """
                    INSERT INTO saved_places (user_id, place_id, place_json, saved_at)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(user_id, place_id) DO NOTHING
                    """,
                    (user_id, pid, json.dumps(pdata), now),
                )
            conn.commit()
            rows = conn.execute(
                "SELECT place_id, place_json FROM saved_places WHERE user_id = ? ORDER BY saved_at DESC",
                (user_id,),
            ).fetchall()
            return {r["place_id"]: json.loads(r["place_json"]) for r in rows}
        finally:
            conn.close()
