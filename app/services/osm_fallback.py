import httpx
from typing import List, Dict, Any

OVERPASS_URL = "https://overpass-api.de/api/interpreter"

# Map common travel queries to OpenStreetMap tag filters
QUERY_TAG_MAP = [
    (("cafe", "coffee", "tea", "bakery"), [("amenity", "cafe"), ("shop", "bakery")]),
    (("restaurant", "food", "eat", "dining", "lunch", "dinner", "breakfast", "street food", "fast food"), [("amenity", "restaurant"), ("amenity", "fast_food"), ("amenity", "food_court")]),
    (("hotel", "stay", "hostel", "lodge", "guest house", "accommodation"), [("tourism", "hostel"), ("tourism", "guest_house"), ("tourism", "hotel")]),
    (("park", "garden", "nature", "lake"), [("leisure", "park"), ("leisure", "garden")]),
    (("museum", "gallery", "art", "history", "monument", "sight", "attraction", "tourist"), [("tourism", "museum"), ("tourism", "attraction"), ("historic", "monument")]),
    (("temple", "church", "mosque", "shrine", "worship"), [("amenity", "place_of_worship")]),
    (("bar", "pub", "nightlife", "club"), [("amenity", "bar"), ("amenity", "pub")]),
    (("market", "shop", "mall", "bazaar"), [("amenity", "marketplace"), ("shop", "mall")]),
]


def _resolve_osm_tags(query: str) -> List[tuple]:
    q = (query or "").lower()
    for keywords, tags in QUERY_TAG_MAP:
        if any(kw in q for kw in keywords):
            return tags
    # Default broad travel mix
    return [("amenity", "restaurant"), ("amenity", "cafe"), ("tourism", "attraction")]


def _format_osm_element(el: Dict[str, Any], max_budget_level: int) -> Dict[str, Any]:
    tags = el.get("tags", {})
    name = tags.get("name") or tags.get("name:en")
    if not name:
        return None

    lat = el.get("lat") or el.get("center", {}).get("lat")
    lng = el.get("lon") or el.get("center", {}).get("lon")
    if lat is None or lng is None:
        return None

    # Build readable address from OSM addr:* tags
    addr_parts = [
        tags.get("addr:housenumber"),
        tags.get("addr:street"),
        tags.get("addr:suburb") or tags.get("addr:neighbourhood"),
        tags.get("addr:city"),
    ]
    address = ", ".join(p for p in addr_parts if p) or "Address via OpenStreetMap"

    raw_category = (
        tags.get("amenity")
        or tags.get("tourism")
        or tags.get("leisure")
        or tags.get("shop")
        or tags.get("historic")
        or "Place"
    )
    category = raw_category.replace("_", " ").title()

    # Conservative budget inference for OSM spots
    is_free = raw_category in ("park", "garden", "monument", "place_of_worship", "attraction") or tags.get("fee") == "no"
    price_score = 0 if is_free else 1
    if price_score > max_budget_level:
        return None

    price_label, price_symbol = ("Free", "🆓") if price_score == 0 else ("Inexpensive", "$")
    gmaps_url = f"https://www.google.com/maps/search/?api=1&query={lat},{lng}"

    return {
        "id": f"osm/{el.get('type', 'node')}/{el.get('id')}",
        "name": name,
        "address": address,
        "rating": 4.2,  # Neutral placeholder since OSM has no star ratings
        "user_rating_count": 0,
        "price_level": price_label,
        "price_symbol": price_symbol,
        "price_score": price_score,
        "category": category,
        "open_now": None,
        "google_maps_url": gmaps_url,
        "website_url": tags.get("website") or tags.get("contact:website"),
        "location": {"latitude": lat, "longitude": lng},
        "types": [raw_category],
        "data_source": "openstreetmap",
    }


async def search_places_osm_fallback(
    query: str,
    lat: float,
    lng: float,
    radius: int = 5000,
    max_budget_level: int = 1,
    limit: int = 20,
) -> List[Dict[str, Any]]:
    """
    Free, zero-key OpenStreetMap Overpass API fallback when Google Places
    is rate-limited, quota-exhausted, or temporarily unreachable.
    """
    tags = _resolve_osm_tags(query)
    capped_radius = min(max(radius, 500), 15000)

    filters = "\n".join(
        f'  nwr["{k}"="{v}"]["name"](around:{capped_radius},{lat},{lng});'
        for k, v in tags
    )
    overpass_ql = f"[out:json][timeout:10];\n(\n{filters}\n);\nout center {limit * 2};"

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            OVERPASS_URL,
            data={"data": overpass_ql},
            headers={"User-Agent": "BudgetTravelAI/1.0"},
        )
        resp.raise_for_status()
        elements = resp.json().get("elements", [])

    results: List[Dict[str, Any]] = []
    seen_names = set()
    for el in elements:
        formatted = _format_osm_element(el, max_budget_level)
        if not formatted:
            continue
        key = formatted["name"].strip().lower()
        if key in seen_names:
            continue
        seen_names.add(key)
        results.append(formatted)
        if len(results) >= limit:
            break

    return results
