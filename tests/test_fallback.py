import time
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient
from app.main import app
from app.services.cache import TTLCache, search_cache, geocode_cache, make_search_cache_key, make_geocode_cache_key

client = TestClient(app)


def test_ttl_cache_get_stale_preserves_expired_entry():
    cache = TTLCache(maxsize=10, default_ttl=1)
    cache.set("k_stale", {"count": 2}, ttl=1)
    time.sleep(1.1)

    # Normal get returns None after expiration
    assert cache.get("k_stale") is None
    # Stale get still rescues the value for offline fallback
    assert cache.get_stale("k_stale") == {"count": 2}


def test_search_falls_back_to_stale_cache():
    search_cache.clear()
    payload = {
        "query": "cafe",
        "lat": 20.3605,
        "lng": 85.8248,
        "radius": 5000,
        "max_budget_level": 2,
    }
    key = make_search_cache_key("cafe", 20.3605, 85.8248, 5000, 2)
    search_cache.set(
        key,
        {
            "count": 1,
            "ai_summary": "Cached cafe summary",
            "results": [{"id": "1", "name": "Stale Cafe", "price_score": 1}],
        },
        ttl=1,
    )
    time.sleep(1.1)

    with patch("app.routers.search.search_places", new=AsyncMock(side_effect=RuntimeError("Quota exceeded"))):
        resp = client.post("/api/search", json=payload)

    assert resp.status_code == 200
    data = resp.json()
    assert data["fallback_mode"] == "stale_cache"
    assert data["cached"] is True
    assert data["results"][0]["name"] == "Stale Cafe"


def test_search_falls_back_to_osm_when_no_cache():
    search_cache.clear()
    payload = {
        "query": "cafe",
        "lat": 20.3605,
        "lng": 85.8248,
        "radius": 5000,
        "max_budget_level": 2,
    }
    fake_osm = [
        {
            "id": "osm/node/101",
            "name": "OSM Corner Cafe",
            "address": "Patia, Bhubaneswar",
            "rating": 4.2,
            "user_rating_count": 0,
            "price_level": "Inexpensive",
            "price_symbol": "$",
            "price_score": 1,
            "category": "Cafe",
            "open_now": None,
            "google_maps_url": "https://www.google.com/maps/search/?api=1&query=20.36,85.82",
            "website_url": None,
            "location": {"latitude": 20.36, "longitude": 85.82},
            "types": ["cafe"],
            "data_source": "openstreetmap",
        }
    ]

    with patch("app.routers.search.search_places", new=AsyncMock(side_effect=RuntimeError("429 Too Many Requests"))), \
         patch("app.routers.search.search_places_osm_fallback", new=AsyncMock(return_value=fake_osm)):
        resp = client.post("/api/search", json=payload)

    assert resp.status_code == 200
    data = resp.json()
    assert data["fallback_mode"] == "osm_fallback"
    assert data["count"] == 1
    assert data["results"][0]["name"] == "OSM Corner Cafe"


def test_search_graceful_offline_when_all_upstreams_fail():
    search_cache.clear()
    payload = {
        "query": "restaurant",
        "lat": 20.3605,
        "lng": 85.8248,
        "radius": 5000,
        "max_budget_level": 1,
    }

    with patch("app.routers.search.search_places", new=AsyncMock(side_effect=RuntimeError("Network down"))), \
         patch("app.routers.search.search_places_osm_fallback", new=AsyncMock(side_effect=RuntimeError("OSM down"))):
        resp = client.post("/api/search", json=payload)

    assert resp.status_code == 200
    data = resp.json()
    assert data["fallback_mode"] == "offline"
    assert data["results"] == []
    assert data["count"] == 0


def test_geocode_graceful_fallback():
    geocode_cache.clear()
    key = make_geocode_cache_key("Bhubaneswar")
    geocode_cache.set(key, [{"formatted_address": "Bhubaneswar, India", "lat": 20.2961, "lng": 85.8245}], ttl=1)
    time.sleep(1.1)

    with patch("app.routers.geocode.geocode_place", new=AsyncMock(side_effect=RuntimeError("Nominatim timeout"))):
        resp = client.get("/api/geocode?place=Bhubaneswar")

    assert resp.status_code == 200
    data = resp.json()
    assert data["fallback_mode"] == "stale_cache"
    assert data["cached"] is True
    assert len(data["matches"]) == 1

    # Now test uncached offline fallback
    with patch("app.routers.geocode.geocode_place", new=AsyncMock(side_effect=RuntimeError("Nominatim timeout"))):
        resp2 = client.get("/api/geocode?place=UnknownCity123")

    assert resp2.status_code == 200
    data2 = resp2.json()
    assert data2["fallback_mode"] == "offline"
    assert data2["matches"] == []
