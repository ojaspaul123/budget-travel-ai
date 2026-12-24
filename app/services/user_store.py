import json
import os
import secrets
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
                    is_verified INTEGER NOT NULL DEFAULT 0,
                    verification_token TEXT,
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

                CREATE TABLE IF NOT EXISTS itineraries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    title TEXT NOT NULL,
                    location_name TEXT NOT NULL,
                    trip_date TEXT NOT NULL,
                    start_time TEXT NOT NULL,
                    trip_timestamp INTEGER NOT NULL,
                    stops_json TEXT NOT NULL,
                    completed_stops_json TEXT NOT NULL,
                    created_at INTEGER NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS itinerary_reminders (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    itinerary_id INTEGER NOT NULL,
                    user_id INTEGER NOT NULL,
                    email TEXT NOT NULL,
                    hours_before INTEGER NOT NULL,
                    remind_at INTEGER NOT NULL,
                    status TEXT NOT NULL DEFAULT 'scheduled',
                    sent_at INTEGER,
                    FOREIGN KEY (itinerary_id) REFERENCES itineraries(id) ON DELETE CASCADE,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );
                """
            )
            conn.commit()
            # Safe migration for existing local databases
            cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
            if "is_verified" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN is_verified INTEGER NOT NULL DEFAULT 1")
            if "verification_token" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN verification_token TEXT")
            conn.commit()
        finally:
            conn.close()


init_db()


def create_user(name: str, email: str, password: str) -> Optional[Dict[str, Any]]:
    """Register a new unverified user with a verification token. Returns None if email exists."""
    norm_email = email.strip().lower()
    pw_hash = hash_password(password)
    verify_token = secrets.token_urlsafe(32)
    now = int(time.time())
    with _db_lock:
        conn = _get_conn()
        try:
            cur = conn.execute(
                """
                INSERT INTO users (name, email, password_hash, is_verified, verification_token, created_at)
                VALUES (?, ?, ?, 0, ?, ?)
                """,
                (name.strip(), norm_email, pw_hash, verify_token, now),
            )
            conn.commit()
            return {
                "id": cur.lastrowid,
                "name": name.strip(),
                "email": norm_email,
                "is_verified": False,
                "verification_token": verify_token,
            }
        except sqlite3.IntegrityError:
            return None
        finally:
            conn.close()


def verify_user_by_token(token: str) -> Optional[Dict[str, Any]]:
    """Mark a user as verified by token. Returns user dict or None if invalid."""
    if not token:
        return None
    with _db_lock:
        conn = _get_conn()
        try:
            row = conn.execute(
                "SELECT id, name, email, is_verified FROM users WHERE verification_token = ?",
                (token,),
            ).fetchone()
            if not row:
                return None
            conn.execute(
                "UPDATE users SET is_verified = 1, verification_token = NULL WHERE id = ?",
                (row["id"],),
            )
            conn.commit()
            return {"id": row["id"], "name": row["name"], "email": row["email"]}
        finally:
            conn.close()


def authenticate_user(email: str, password: str) -> Optional[Dict[str, Any]]:
    """Verify credentials and return user dict, or None if invalid."""
    norm_email = email.strip().lower()
    with _db_lock:
        conn = _get_conn()
        try:
            row = conn.execute(
                "SELECT id, name, email, password_hash, is_verified FROM users WHERE email = ?",
                (norm_email,),
            ).fetchone()
            if not row or not verify_password(password, row["password_hash"]):
                return None
            return {
                "id": row["id"],
                "name": row["name"],
                "email": row["email"],
                "is_verified": bool(row["is_verified"]),
            }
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
            # Safe migration for existing local databases
            cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
            if "is_verified" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN is_verified INTEGER NOT NULL DEFAULT 1")
            if "verification_token" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN verification_token TEXT")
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
            # Safe migration for existing local databases
            cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
            if "is_verified" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN is_verified INTEGER NOT NULL DEFAULT 1")
            if "verification_token" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN verification_token TEXT")
            conn.commit()
        finally:
            conn.close()


def clear_saved_places(user_id: int) -> None:
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute("DELETE FROM saved_places WHERE user_id = ?", (user_id,))
            conn.commit()
            # Safe migration for existing local databases
            cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
            if "is_verified" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN is_verified INTEGER NOT NULL DEFAULT 1")
            if "verification_token" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN verification_token TEXT")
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


REMINDER_OFFSETS_HOURS = (36, 12, 4)


def create_itinerary(
    user_id: int,
    email: str,
    title: str,
    location_name: str,
    trip_date: str,
    start_time: str,
    trip_timestamp: int,
    stops: list,
    completed_stops: Optional[list] = None,
) -> Dict[str, Any]:
    """Save an itinerary for a calendar date and schedule 36h, 12h, and 4h email reminders."""
    now = int(time.time())
    completed = completed_stops or []
    with _db_lock:
        conn = _get_conn()
        try:
            cur = conn.execute(
                """
                INSERT INTO itineraries (
                    user_id, title, location_name, trip_date, start_time,
                    trip_timestamp, stops_json, completed_stops_json, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    title,
                    location_name,
                    trip_date,
                    start_time,
                    trip_timestamp,
                    json.dumps(stops),
                    json.dumps(completed),
                    now,
                ),
            )
            itinerary_id = cur.lastrowid

            reminders = []
            for hours in REMINDER_OFFSETS_HOURS:
                remind_at = trip_timestamp - (hours * 3600)
                status = "scheduled" if remind_at > now else "skipped_past"
                r_cur = conn.execute(
                    """
                    INSERT INTO itinerary_reminders (
                        itinerary_id, user_id, email, hours_before, remind_at, status
                    )
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (itinerary_id, user_id, email, hours, remind_at, status),
                )
                reminders.append(
                    {
                        "id": r_cur.lastrowid,
                        "hours_before": hours,
                        "remind_at": remind_at,
                        "status": status,
                        "email": email,
                    }
                )

            conn.commit()
            return {
                "id": itinerary_id,
                "title": title,
                "location_name": location_name,
                "trip_date": trip_date,
                "start_time": start_time,
                "trip_timestamp": trip_timestamp,
                "stops": stops,
                "completed_stops": completed,
                "reminders": reminders,
                "created_at": now,
            }
        finally:
            conn.close()


def get_itineraries(user_id: int) -> list:
    """Fetch all saved itineraries and their 36h/12h/4h reminder statuses for a user."""
    with _db_lock:
        conn = _get_conn()
        try:
            rows = conn.execute(
                "SELECT * FROM itineraries WHERE user_id = ? ORDER BY trip_date ASC, start_time ASC",
                (user_id,),
            ).fetchall()
            plans = []
            for row in rows:
                rem_rows = conn.execute(
                    """
                    SELECT id, hours_before, remind_at, status, sent_at, email
                    FROM itinerary_reminders
                    WHERE itinerary_id = ?
                    ORDER BY hours_before DESC
                    """,
                    (row["id"],),
                ).fetchall()
                plans.append(
                    {
                        "id": row["id"],
                        "title": row["title"],
                        "location_name": row["location_name"],
                        "trip_date": row["trip_date"],
                        "start_time": row["start_time"],
                        "trip_timestamp": row["trip_timestamp"],
                        "stops": json.loads(row["stops_json"]),
                        "completed_stops": json.loads(row["completed_stops_json"]),
                        "reminders": [dict(r) for r in rem_rows],
                        "created_at": row["created_at"],
                    }
                )
            return plans
        finally:
            conn.close()


def get_itinerary_by_id(user_id: int, itinerary_id: int) -> Optional[Dict[str, Any]]:
    for plan in get_itineraries(user_id):
        if plan["id"] == itinerary_id:
            return plan
    return None


def update_itinerary_progress(user_id: int, itinerary_id: int, completed_stops: list) -> bool:
    with _db_lock:
        conn = _get_conn()
        try:
            cur = conn.execute(
                "UPDATE itineraries SET completed_stops_json = ? WHERE id = ? AND user_id = ?",
                (json.dumps(completed_stops), itinerary_id, user_id),
            )
            conn.commit()
            return cur.rowcount > 0
        finally:
            conn.close()


def delete_itinerary(user_id: int, itinerary_id: int) -> bool:
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute("DELETE FROM itinerary_reminders WHERE itinerary_id = ? AND user_id = ?", (itinerary_id, user_id))
            cur = conn.execute("DELETE FROM itineraries WHERE id = ? AND user_id = ?", (itinerary_id, user_id))
            conn.commit()
            return cur.rowcount > 0
        finally:
            conn.close()


def get_due_reminders(now_ts: Optional[int] = None) -> list:
    now = now_ts if now_ts is not None else int(time.time())
    with _db_lock:
        conn = _get_conn()
        try:
            rows = conn.execute(
                """
                SELECT r.id AS reminder_id, r.itinerary_id, r.user_id, r.email, r.hours_before,
                       i.title, i.trip_date, i.start_time, i.stops_json, u.name AS user_name
                FROM itinerary_reminders r
                JOIN itineraries i ON i.id = r.itinerary_id
                JOIN users u ON u.id = r.user_id
                WHERE r.status = 'scheduled' AND r.remind_at <= ?
                """,
                (now,),
            ).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()


def mark_reminder_status(reminder_id: int, status: str) -> None:
    now = int(time.time())
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute(
                "UPDATE itinerary_reminders SET status = ?, sent_at = ? WHERE id = ?",
                (status, now, reminder_id),
            )
            conn.commit()
            # Safe migration for existing local databases
            cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
            if "is_verified" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN is_verified INTEGER NOT NULL DEFAULT 1")
            if "verification_token" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN verification_token TEXT")
            conn.commit()
        finally:
            conn.close()
