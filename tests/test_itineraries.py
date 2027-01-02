import time
import uuid
from datetime import datetime, timedelta
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient
from app.main import app
from app.services.user_store import get_due_reminders

client = TestClient(app)


def test_generate_itinerary_chains_multiple_categories():
    async def fake_search(query: str, lat: float, lng: float, radius: int = 5000):
        return [
            {
                "id": f"places/{query.replace(' ', '_')}_1",
                "displayName": {"text": f"Top {query.title()}"},
                "formattedAddress": "Patia, Bhubaneswar",
                "location": {"latitude": lat + 0.002, "longitude": lng + 0.002},
                "priceLevel": "PRICE_LEVEL_INEXPENSIVE",
                "rating": 4.7,
                "userRatingCount": 120,
                "types": ["restaurant"],
            }
        ]

    with patch("app.services.itinerary_planner.search_places", new=AsyncMock(side_effect=fake_search)):
        resp = client.post(
            "/api/itineraries/generate",
            json={
                "lat": 20.3605,
                "lng": 85.8248,
                "radius": 5000,
                "max_budget_level": 2,
                "start_time": "09:00",
                "location_name": "Patia",
            },
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["stops_count"] >= 3
    assert data["stops"][0]["time_slot"].startswith("09:00 AM")
    assert "alternatives" in data["stops"][0]


def test_itinerary_rejects_far_away_places_and_supports_randomize():
    async def fake_search_with_us_leak(query: str, lat: float, lng: float, radius: int = 5000):
        return [
            # 13,000 km away in San Diego, US — must be rejected!
            {
                "id": "places/us_far_away",
                "displayName": {"text": "Lane Field Park Market"},
                "formattedAddress": "San Diego, CA, USA",
                "location": {"latitude": 32.7174, "longitude": -117.1711},
                "priceLevel": "PRICE_LEVEL_INEXPENSIVE",
                "rating": 4.9,
                "userRatingCount": 5000,
                "types": ["food_court"],
            },
            # Local nearby spot 1
            {
                "id": f"places/{query.replace(' ', '_')}_local_1",
                "displayName": {"text": f"Local {query.title()} A"},
                "formattedAddress": "Agartala, India",
                "location": {"latitude": lat + 0.005, "longitude": lng + 0.005},
                "priceLevel": "PRICE_LEVEL_INEXPENSIVE",
                "rating": 4.6,
                "userRatingCount": 120,
                "types": ["cafe"],
            },
            # Local nearby spot 2
            {
                "id": f"places/{query.replace(' ', '_')}_local_2",
                "displayName": {"text": f"Local {query.title()} B"},
                "formattedAddress": "Agartala, India",
                "location": {"latitude": lat + 0.008, "longitude": lng + 0.008},
                "priceLevel": "PRICE_LEVEL_INEXPENSIVE",
                "rating": 4.5,
                "userRatingCount": 90,
                "types": ["cafe"],
            },
        ]

    with patch("app.services.itinerary_planner.search_places", new=AsyncMock(side_effect=fake_search_with_us_leak)):
        resp1 = client.post(
            "/api/itineraries/generate",
            json={
                "lat": 23.8227,
                "lng": 91.2800,
                "radius": 5000,
                "max_budget_level": 2,
                "location_name": "Agartala",
            },
        )
        assert resp1.status_code == 200
        stops1 = resp1.json()["stops"]
        assert all(s["name"] != "Lane Field Park Market" for s in stops1)
        assert all(s["travel_from_prev_km"] < 50 for s in stops1)

        # Regenerate with randomize=True and exclude_ids from first run
        excluded = [s["id"] for s in stops1]
        resp2 = client.post(
            "/api/itineraries/generate",
            json={
                "lat": 23.8227,
                "lng": 91.2800,
                "radius": 5000,
                "max_budget_level": 2,
                "location_name": "Agartala",
                "randomize": True,
                "exclude_ids": excluded,
            },
        )
        assert resp2.status_code == 200
        stops2 = resp2.json()["stops"]
        assert all(s["name"] != "Lane Field Park Market" for s in stops2)
        assert [s["id"] for s in stops2] != excluded


def test_save_itinerary_schedules_36h_12h_4h_reminders_and_tracks_progress():
    import sqlite3
    from app.services.user_store import DB_PATH

    email = f"planner_{uuid.uuid4().hex[:8]}@example.com"
    with patch("app.services.email_service._dispatch_email", return_value={"sent": False, "status": "simulated", "detail": "mocked", "subject": "mock"}):
        reg = client.post(
            "/api/auth/register",
            json={"name": "Trip Planner", "email": email, "password": "password123"},
        )
        assert reg.status_code == 201
        conn = sqlite3.connect(DB_PATH)
        verify_token = conn.execute("SELECT verification_token FROM users WHERE email = ?", (email,)).fetchone()[0]
        conn.close()
        assert client.get(f"/api/auth/verify?token={verify_token}").status_code == 200

        login = client.post("/api/auth/login", json={"email": email, "password": "password123"})
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Schedule trip 3 days from now so all 3 reminders (36h, 12h, 4h) are in the future
        future_dt = datetime.now() + timedelta(days=3)
        trip_date = future_dt.strftime("%Y-%m-%d")
        start_time = "09:00"

        save_resp = client.post(
            "/api/itineraries",
            json={
                "title": "Bhubaneswar Day Trip",
                "location_name": "Patia",
                "trip_date": trip_date,
                "start_time": start_time,
                "stops": [
                    {"step": 1, "time_slot": "09:00 AM - 10:00 AM", "name": "Morning Cafe"},
                    {"step": 2, "time_slot": "10:15 AM - 12:15 PM", "name": "Museum"},
                ],
                "completed_stops": [],
            },
            headers=headers,
        )
        assert save_resp.status_code == 201
        save_body = save_resp.json()
        assert save_body["confirmation_email"]["status"] in ("simulated", "sent")
        plan = save_body["itinerary"]
        assert len(plan["reminders"]) == 3
        hours = sorted([r["hours_before"] for r in plan["reminders"]], reverse=True)
        assert hours == [36, 12, 4]
        assert all(r["status"] == "scheduled" for r in plan["reminders"])
        assert all(r["email"] == email for r in plan["reminders"])

        # Update stop tracking progress
        prog_resp = client.patch(
            f"/api/itineraries/{plan['id']}/progress",
            json={"completed_stops": [1]},
            headers=headers,
        )
        assert prog_resp.status_code == 200
        assert prog_resp.json()["completed_stops"] == [1]

        # Trigger test reminder (mocked in unit tests)
        rem_resp = client.post(f"/api/itineraries/{plan['id']}/test-reminder", headers=headers)
        assert rem_resp.status_code == 200
        assert rem_resp.json()["status"] in ("simulated", "sent")

        # Verify due reminder query picks up 36h reminder when simulated future time crosses remind_at
        future_check_ts = plan["trip_timestamp"] - (35 * 3600)
        due = get_due_reminders(now_ts=future_check_ts)
        assert any(d["itinerary_id"] == plan["id"] and d["hours_before"] == 36 for d in due)
