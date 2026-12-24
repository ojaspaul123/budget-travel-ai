import asyncio
import math
import random
from typing import List, Dict, Any, Tuple, Optional
from app.services.places_client import search_places
from app.services.ranker import score_by_budget
from app.services.cache import search_cache, make_search_cache_key
from app.services.osm_fallback import search_places_osm_fallback

DEFAULT_SLOTS: List[Tuple[str, str, str, int]] = [
    ("Morning Breakfast & Coffee", "cafe breakfast", "☕", 60),
    ("Morning Sightseeing", "tourist attraction museum park", "🏛️", 120),
    ("Budget Lunch", "budget restaurant", "🍽️", 75),
    ("Afternoon Local Gem", "street food cafe", "💎", 90),
    ("Evening Dinner", "restaurant dinner", "🌙", 90),
]


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lng / 2) ** 2
    )
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _format_minutes(total_minutes: int) -> str:
    total_minutes = total_minutes % (24 * 60)
    h = total_minutes // 60
    m = total_minutes % 60
    period = "AM" if h < 12 else "PM"
    display_h = h % 12 or 12
    return f"{display_h:02d}:{m:02d} {period}"


def _filter_by_radius(
    candidates: List[Dict[str, Any]],
    origin_lat: float,
    origin_lng: float,
    radius_meters: int,
) -> List[Dict[str, Any]]:
    """
    Strictly reject places outside the requested search area (e.g. Google locationBias
    sometimes leaks famous places thousands of km away).
    """
    max_km = max((radius_meters / 1000.0) * 1.25, 2.0)
    hard_cap_km = min(max_km, 50.0)

    nearby: List[Dict[str, Any]] = []
    for cand in candidates:
        loc = cand.get("location") or {}
        c_lat = loc.get("latitude")
        c_lng = loc.get("longitude")
        if c_lat is None or c_lng is None:
            continue
        dist = _haversine_km(origin_lat, origin_lng, c_lat, c_lng)
        if dist <= hard_cap_km:
            nearby.append(cand)
    return nearby


async def _fetch_slot_candidates(
    query: str,
    lat: float,
    lng: float,
    radius: int,
    max_budget_level: int,
) -> List[Dict[str, Any]]:
    cache_key = make_search_cache_key(query, lat, lng, radius, max_budget_level)
    cached = search_cache.get(cache_key)
    if cached and cached.get("results"):
        return _filter_by_radius(cached["results"], lat, lng, radius)

    try:
        raw_places = await search_places(query=query, lat=lat, lng=lng, radius=radius)
        ranked = score_by_budget(raw_places, max_budget_level)
        nearby = _filter_by_radius(ranked, lat, lng, radius)
        if nearby:
            search_cache.set(cache_key, {"count": len(nearby), "ai_summary": "", "results": nearby})
            return nearby
    except Exception:
        stale = search_cache.get_stale(cache_key)
        if stale and stale.get("results"):
            nearby_stale = _filter_by_radius(stale["results"], lat, lng, radius)
            if nearby_stale:
                return nearby_stale

    try:
        osm = await search_places_osm_fallback(
            query=query,
            lat=lat,
            lng=lng,
            radius=radius,
            max_budget_level=max_budget_level,
        )
        if osm:
            return _filter_by_radius(osm, lat, lng, radius)
    except Exception:
        pass

    return []


async def generate_day_itinerary(
    lat: float,
    lng: float,
    radius: int = 5000,
    max_budget_level: int = 2,
    start_time: str = "09:00",
    location_name: str = "Selected Area",
    randomize: bool = False,
    exclude_ids: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Chains multiple category searches into a time-slotted full-day itinerary
    strictly within the user's search radius, with optional randomization and
    per-stop alternatives for customization.
    """
    try:
        start_h, start_m = [int(x) for x in start_time.split(":", 1)]
        current_minutes = start_h * 60 + start_m
    except Exception:
        current_minutes = 9 * 60

    candidate_lists = await asyncio.gather(
        *[
            _fetch_slot_candidates(query, lat, lng, radius, max_budget_level)
            for _, query, _, _ in DEFAULT_SLOTS
        ]
    )

    stops: List[Dict[str, Any]] = []
    used_ids = set()
    used_names = set()
    excluded = set(exclude_ids or [])
    prev_lat, prev_lng = lat, lng
    total_distance_km = 0.0

    for idx, (slot_title, query, icon, duration_mins) in enumerate(DEFAULT_SLOTS):
        candidates = candidate_lists[idx]
        available = [
            c for c in candidates
            if c.get("id") not in used_ids and (c.get("name") or "").strip().lower() not in used_names
        ]
        if not available:
            continue

        # Prefer places not shown in the previous generation when regenerating
        fresh_pool = [c for c in available if c.get("id") not in excluded]
        pool = fresh_pool if fresh_pool else available

        if randomize:
            chosen = random.choice(pool[: min(len(pool), 8)])
        else:
            chosen = pool[0]

        used_ids.add(chosen.get("id"))
        used_names.add((chosen.get("name") or "").strip().lower())

        loc = chosen.get("location") or {}
        c_lat = loc.get("latitude", prev_lat)
        c_lng = loc.get("longitude", prev_lng)
        dist_km = round(_haversine_km(prev_lat, prev_lng, c_lat, c_lng), 2)
        travel_mins = max(5, int(round((dist_km / 18.0) * 60))) if dist_km > 0.3 else 5

        if stops:
            current_minutes += travel_mins
            total_distance_km += dist_km

        # Provide up to 6 nearby alternatives so the user can swap any stop
        alternatives = [
            {
                "id": alt.get("id"),
                "name": alt.get("name"),
                "address": alt.get("address"),
                "category": alt.get("category"),
                "rating": alt.get("rating"),
                "price_symbol": alt.get("price_symbol", "$"),
                "price_level": alt.get("price_level", "Budget"),
                "google_maps_url": alt.get("google_maps_url"),
                "location": alt.get("location"),
            }
            for alt in available[:6]
        ]

        time_label = f"{_format_minutes(current_minutes)} – {_format_minutes(current_minutes + duration_mins)}"
        stops.append(
            {
                "step": len(stops) + 1,
                "slot_title": slot_title,
                "slot_icon": icon,
                "time_slot": time_label,
                "duration_mins": duration_mins,
                "travel_from_prev_km": dist_km if stops else 0.0,
                "travel_from_prev_mins": travel_mins if stops else 0,
                "id": chosen.get("id"),
                "name": chosen.get("name"),
                "address": chosen.get("address"),
                "category": chosen.get("category"),
                "rating": chosen.get("rating"),
                "price_symbol": chosen.get("price_symbol", "$"),
                "price_level": chosen.get("price_level", "Budget"),
                "google_maps_url": chosen.get("google_maps_url"),
                "location": {"latitude": c_lat, "longitude": c_lng},
                "alternatives": alternatives,
            }
        )

        current_minutes += duration_mins
        prev_lat, prev_lng = c_lat, c_lng

    return {
        "title": f"Day Plan in {location_name}",
        "location_name": location_name,
        "stops_count": len(stops),
        "total_distance_km": round(total_distance_km, 2),
        "stops": stops,
    }
