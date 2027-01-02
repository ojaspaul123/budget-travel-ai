from fastapi import APIRouter
from app.models.schemas import SearchRequest
from app.services.places_client import search_places
from app.services.ranker import score_by_budget
from app.services.ai_recommender import enrich_with_ai
from app.services.cache import search_cache, make_search_cache_key
from app.services.osm_fallback import search_places_osm_fallback

router = APIRouter()

@router.post("/search")
async def search(request: SearchRequest):
    # 1. Check fresh in-memory TTL cache first
    cache_key = make_search_cache_key(
        query=request.query,
        lat=request.lat,
        lng=request.lng,
        radius=request.radius,
        budget=request.max_budget_level,
        language=request.language,
    )

    cached_response = search_cache.get(cache_key)
    if cached_response is not None:
        return {
            **cached_response,
            "cached": True,
            "fallback_mode": None,
            "fallback_notice": None,
        }

    # 2. Cache miss: Try live Google Places API
    try:
        places = await search_places(
            query=request.query,
            lat=request.lat,
            lng=request.lng,
            radius=request.radius,
        )
        ranked = score_by_budget(places, request.max_budget_level)
        ai_enrichment = await enrich_with_ai(
            query=request.query,
            places=ranked,
            budget_level=request.max_budget_level,
            language=request.language,
        )

        response_data = {
            "count": len(ai_enrichment["enriched_places"]),
            "ai_summary": ai_enrichment["ai_summary"],
            "results": ai_enrichment["enriched_places"],
        }
        search_cache.set(cache_key, response_data)

        return {
            **response_data,
            "cached": False,
            "fallback_mode": None,
            "fallback_notice": None,
        }
    except Exception as places_err:
        print("PLACES API ERROR (activating fallback):", repr(places_err))

    # 3a. Fallback Layer 1: Stale cache (expired TTL, still in memory)
    stale_response = search_cache.get_stale(cache_key)
    if stale_response is not None:
        return {
            **stale_response,
            "cached": True,
            "fallback_mode": "stale_cache",
            "fallback_notice": "Live Google Places is temporarily unavailable. Showing previously cached results.",
        }

    # 3b. Fallback Layer 2: Free OpenStreetMap Overpass API
    try:
        osm_places = await search_places_osm_fallback(
            query=request.query,
            lat=request.lat,
            lng=request.lng,
            radius=request.radius,
            max_budget_level=request.max_budget_level,
        )
        if osm_places:
            ai_enrichment = await enrich_with_ai(
                query=request.query,
                places=osm_places,
                budget_level=request.max_budget_level,
                language=request.language,
            )
            fallback_data = {
                "count": len(ai_enrichment["enriched_places"]),
                "ai_summary": ai_enrichment["ai_summary"],
                "results": ai_enrichment["enriched_places"],
            }
            # Cache OSM fallback briefly (15 min) so repeated retries stay fast
            search_cache.set(cache_key, fallback_data, ttl=900)
            return {
                **fallback_data,
                "cached": False,
                "fallback_mode": "osm_fallback",
                "fallback_notice": "Google Places is rate-limited or unreachable. Showing community OpenStreetMap results.",
            }
    except Exception as osm_err:
        print("OSM FALLBACK ERROR:", repr(osm_err))

    # 3c. Fallback Layer 3: Graceful offline response (never crash with 502)
    return {
        "count": 0,
        "ai_summary": "Live map services are currently unreachable. Your saved Trip Bucket List remains available offline.",
        "results": [],
        "cached": False,
        "fallback_mode": "offline",
        "fallback_notice": "Unable to reach live search services right now. Check your connection or open your saved Trip Bucket List.",
    }
