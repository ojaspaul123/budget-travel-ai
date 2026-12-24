import uuid
import sqlite3
from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app
from app.services.user_store import DB_PATH

client = TestClient(app)


def _register_and_verify(name: str, email: str, password: str) -> str:
    """Helper to register a user, verify via /api/auth/verify, and return login JWT."""
    reg = client.post(
        "/api/auth/register",
        json={"name": name, "email": email, "password": password},
    )
    assert reg.status_code == 201
    assert reg.json()["verification_required"] is True

    # Unverified login must be blocked with 403
    blocked = client.post("/api/auth/login", json={"email": email, "password": password})
    assert blocked.status_code == 403

    # Fetch verification token from SQLite
    conn = sqlite3.connect(DB_PATH)
    row = conn.execute("SELECT verification_token FROM users WHERE email = ?", (email,)).fetchone()
    conn.close()
    assert row and row[0]

    with patch("app.routers.auth.send_welcome_email") as mock_welcome:
        verify_resp = client.get(f"/api/auth/verify?token={row[0]}")
        assert verify_resp.status_code == 200
        assert "Email Verified" in verify_resp.text
        mock_welcome.assert_called_once_with(email, name)

    login = client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200
    return login.json()["access_token"]


def test_register_login_and_me_flow():
    email = f"traveler_{uuid.uuid4().hex[:8]}@example.com"
    token = _register_and_verify("Ojas Test", email, "secret123")

    # Duplicate email returns 409
    dup = client.post(
        "/api/auth/register",
        json={"name": "Ojas Test", "email": email, "password": "secret123"},
    )
    assert dup.status_code == 409

    # Wrong password returns 401
    bad_login = client.post(
        "/api/auth/login",
        json={"email": email, "password": "wrongpassword"},
    )
    assert bad_login.status_code == 401

    # /api/auth/me validates Bearer token
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["user"]["email"] == email


def test_bucket_list_cloud_sync_and_crud():
    email = f"sync_{uuid.uuid4().hex[:8]}@example.com"
    token = _register_and_verify("Sync User", email, "password123")
    headers = {"Authorization": f"Bearer {token}"}

    # Unauthenticated bucket list request fails with 401
    unauth = client.get("/api/bucket-list")
    assert unauth.status_code == 401

    # Sync local places into cloud
    local_places = {
        "places/ChIJ123": {"id": "places/ChIJ123", "name": "Budget Chai Spot", "price_score": 1},
    }
    sync_resp = client.post("/api/bucket-list/sync", json={"places": local_places}, headers=headers)
    assert sync_resp.status_code == 200
    assert sync_resp.json()["count"] == 1
    assert "places/ChIJ123" in sync_resp.json()["places"]

    # Add another place with slashes in ID
    put_resp = client.put(
        "/api/bucket-list/item",
        json={
            "place_id": "osm/node/999",
            "place": {"id": "osm/node/999", "name": "OSM Hostel", "price_score": 1},
        },
        headers=headers,
    )
    assert put_resp.status_code == 200

    # List should now have 2 items
    list_resp = client.get("/api/bucket-list", headers=headers)
    assert list_resp.status_code == 200
    assert list_resp.json()["count"] == 2

    # Remove single item
    del_resp = client.delete("/api/bucket-list/item?place_id=osm/node/999", headers=headers)
    assert del_resp.status_code == 200
    assert client.get("/api/bucket-list", headers=headers).json()["count"] == 1

    # Clear all
    clear_resp = client.delete("/api/bucket-list", headers=headers)
    assert clear_resp.status_code == 200
    assert client.get("/api/bucket-list", headers=headers).json()["count"] == 0
