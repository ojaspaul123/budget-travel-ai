from fastapi.testclient import TestClient
from app.main import app
from app.services.cache import search_cache, geocode_cache

client = TestClient(app)

def test_health_endpoint():
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert "cache" in data

def test_cache_stats_endpoint():
    response = client.get("/api/cache/stats")
    assert response.status_code == 200
    data = response.json()
    assert "search_cache" in data
    assert "geocode_cache" in data
    assert data["search_cache"]["maxsize"] == 1000

def test_cache_clear_endpoint():
    search_cache.set("test_key", {"dummy": 123})
    assert search_cache.get("test_key") is not None
    
    response = client.post("/api/cache/clear")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    
    assert search_cache.get("test_key") is None


def test_ai_recommender_multilanguage_fallback():
    from app.services.ai_recommender import _heuristic_recommendations

    sample_places = [
        {"id": "1", "name": "Chai Corner", "category": "Cafe", "rating": 4.7, "user_rating_count": 200, "price_score": 1}
    ]
    res_es = _heuristic_recommendations("cafe", sample_places, 1, language="es")
    assert "lugares económicos" in res_es["ai_summary"]

    res_hi = _heuristic_recommendations("cafe", sample_places, 1, language="hi")
    assert "किफ़ायती" in res_hi["ai_summary"]
