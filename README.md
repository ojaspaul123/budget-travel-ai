# 🧳 Budget Travel AI

A modern, full-stack web application that helps travelers and locals discover budget-friendly restaurants, cafes, stays, and sights around any location — using live GPS detection or typed place search, AI-powered recommendations, multi-stop route optimization, and offline-resilient caching.

**Live demo:** [ai-budget-travel.vercel.app](https://ai-budget-travel.vercel.app/)

---

## 💡 The Problem, in Plain Words

When you are in a new city (or even a new neighborhood) and want an affordable meal, cafe, or place to stay, most map apps show **everything**—from ₹100 street stalls to ₹5,000 luxury spots—mixed together. You end up opening 10 different tabs, guessing price ranges, and manually figuring out the shortest route between places you want to visit.

**Budget Travel AI** solves this in one screen: pick your location, set your budget tier and radius, and immediately see filtered, rated places on an interactive map with AI suggestions, walking-distance rings, and an optimized multi-stop tour.

---

## 👥 Who Is This For?

- **Budget travelers & backpackers** who want to filter out expensive places before they even browse.
- **Students & early-career travelers** exploring a new city on a tight budget.
- **Locals** looking for quick, affordable eats, study cafes, or hangout spots nearby.
- **Digital nomads** planning short stays who want an affordability-first overview of an area.
- **Developers & recruiters** reviewing a full-stack project with API orchestration, caching, multi-layer fallbacks, JWT auth, and geospatial routing.

---

## ✨ Key Features

- **Smart Location Detection**: Detect your live location via browser GPS, pick from geocoded autocomplete suggestions, or type any city/neighborhood and press Search to auto-detect.
- **5-Tier Budget Filtering & Ranking**: Filter across Free (`🆓`), Inexpensive (`$`), Moderate (`$$`), Expensive (`$$$`), and Very Expensive (`$$$$`) within a `0.5 km – 25.0 km` radius.
- **AI Budget Concierge**: Google Gemini Flash (with zero-config heuristic fallback) summarizes results and tags places with natural-language vibes (*⚡ Quick Solo Lunch*, *👥 Group Budget*, *☕ Study & Work*, *💎 Hidden Gem*, *💰 Best Value*).
- **Interactive Multi-Layer Map**: Switch between **Topo**, **Dark**, **Street**, and **Satellite** layers in Leaflet.js, toggle **15m / 30m walking distance rings**, and filter dynamically by category, rating, reviews, or open-now status.
- **Multi-Stop Route Optimizer**: Uses a nearest-neighbor Traveling Salesperson Problem (TSP) algorithm + OSRM routing to order your **Saved Trip Bucket List** (or top results) into an efficient walking or driving tour with 1-click Google Maps export.
- **User Accounts & Cloud Sync**: Optional Sign In / Create Account (`PBKDF2-SHA256` + `HS256` JWT + SQLite) that merges your `localStorage` Trip Bucket List with your account so saved spots sync across sessions.
- **Server-Side Caching**: Thread-safe in-memory TTL cache (2-hr search, 24-hr geocode) with LRU eviction and live metrics at `/api/cache/stats`.
- **Multi-Layer Offline-Friendly Fallback**: Automatically rescues failed or rate-limited searches via **Stale Cache → Free OpenStreetMap Overpass API → Browser `localStorage` Snapshot (`bt_last_search`)**.

---

## ⚙️ How It Works & Workflow

1. **Choose a Location**: Click **GPS** or type a place name. The frontend resolves coordinates via `GET /api/geocode` (OpenStreetMap Nominatim, cached for 24h).
2. **Search & Budget Filter**: Submitting sends `POST /api/search` with your query, coordinates, radius, and max budget tier.
3. **Cache & Fallback Pipeline**:
   - **Cache Hit**: Returns stored results in `<10ms` with zero external API usage.
   - **Live Search**: Queries Google Places API (New), filters/ranks by budget in `ranker.py`, enriches with Gemini Flash (or heuristic fallback) in `ai_recommender.py`, and caches the result.
   - **Graceful Fallback**: If Google Places is rate-limited or unreachable, the backend automatically falls back to **expired stale cache**, then to the **OpenStreetMap Overpass API**, and finally to a graceful offline response (while the frontend rescues your last search from `localStorage`).
4. **Explore, Save & Optimize**: Filter by vibe or category on the map, save favorites to your **Trip Bucket List** (synced to your account if signed in), and click **Plan Optimized Tour** to generate the shortest multi-stop route.

---

## 🏗️ Architecture

**In one line:** you choose a location and budget, the server finds places that fit, and the map helps you explore and plan a route.

```mermaid
flowchart TD
    U([You]) --> F["1. Frontend<br/>HTML, JavaScript, Leaflet"]
    F -->|HTTP / JSON| A["2. API<br/>FastAPI"]
    A --> L["3. Logic<br/>search, rank, tag, login"]
    L --> M[("4. Memory<br/>TTL cache, SQLite")]
    L --> E["5. Server-side services<br/>Google Places, Nominatim,<br/>Gemini, Overpass"]
    F --> B["5. Browser-side services<br/>OSRM, map tiles"]
    F --> S[("4. Browser storage<br/>localStorage")]
```

### Layer by layer

| Layer | What it does, in plain words | Main files |
|---|---|---|
| **1. Frontend** | The page you see: map, filters, saved places and tour planning | `public/index.html`, `app.js`, `style.css` |
| **2. API** | The front door: receives requests and sends back answers | `app/main.py`, `app/routers/` |
| **3. Logic** | The brain: fetches places, applies your budget, adds tags, handles login | `app/services/` |
| **4. Memory** | Remembers searches, accounts and saved places | `cache.py`, `user_store.py`, `localStorage` |
| **5. Outside services** | Supplies places, coordinates, AI text, routes and map images | Google, OpenStreetMap, Gemini, OSRM, Esri, CARTO |
| **6. Safety net** | Takes over when a search fails | `cache.py`, `osm_fallback.py`, `app.js` |

## ⚙️ Pipelines

### Search

```mermaid
flowchart TD
    A[Choose location, radius and budget] --> B[POST /api/search]
    B --> C{Fresh result in cache?}
    C -->|Yes| Z[Show places on map]
    C -->|No| D{Google Places works?}
    D -->|Yes| E[Filter by budget and rank]
    E --> F[Add AI or rule-based tags]
    F --> G[Save to cache]
    G --> Z
    D -->|No| H{Old cached copy?}
    H -->|Yes| Z
    H -->|No| I{OpenStreetMap works?}
    I -->|Yes| Z
    I -->|No| J[Show last search saved in browser]
```

A typed place name is first turned into coordinates by `GET /api/geocode`. OpenStreetMap results have no Google star ratings or live opening status.

### Tour planning

1. Save places to your **Trip Bucket List** (or use the top results).
2. The app repeatedly picks the nearest unvisited place (*nearest-neighbor*).
3. OSRM draws the walking or driving route.
4. Export the tour to Google Maps.

This gives an efficient route quickly, though not always the shortest possible one.

### Accounts and sync

1. You register. Your password is stored as a PBKDF2-SHA256 hash, never as plain text.
2. You sign in and receive a signed token (JWT).
3. The browser sends that token with account requests.
4. Places saved in your browser are merged with your account.

### Components at a Glance

| Component | File(s) | Responsibility |
|---|---|---|
| **API Gateway & Static Host** | `app/main.py` | Serves the SPA, registers routers, exposes `/api/health` and `/api/cache/*` |
| **Search & Fallback Router** | `app/routers/search.py` | Orchestrates cache lookup, Google Places, budget ranking, AI tags, and fallbacks |
| **Places & OSM Clients** | `app/services/places_client.py`, `osm_fallback.py` | Fetches places from Google Places API (New) with Overpass API backup |
| **Ranker & AI Recommender** | `app/services/ranker.py`, `ai_recommender.py` | Filters by price tier and adds Gemini Flash / heuristic vibe tags |
| **TTL + LRU Cache** | `app/services/cache.py` | In-memory cache with GPS coordinate rounding and stale-cache rescue |
| **Auth & Bucket List Sync** | `app/services/auth.py`, `user_store.py`, `routers/auth.py`, `routers/bucket_list.py` | Handles registration, login, JWT verification, and SQLite bucket-list sync |
| **Interactive Frontend** | `public/index.html`, `style.css`, `app.js` | Map rendering, OSRM routing, offline snapshot, and account modal |

---

## 🛠️ Tech Stack

- **Backend**: Python 3.10+, FastAPI, httpx, Pydantic, Uvicorn, SQLite (`sqlite3`)
- **Frontend**: HTML5, Vanilla CSS3 (Dark Glassmorphism), Vanilla JavaScript (ES6+)
- **Mapping & Routing**: Leaflet.js, Esri World Topo / Imagery, OpenStreetMap / CARTO, OSRM
- **APIs & AI**: Google Places API (New), Google Gemini Flash, OpenStreetMap Nominatim & Overpass API
- **Testing & Deployment**: Pytest, Vercel Serverless (`vercel.json`)

---

## 🚀 Installation & Quickstart

### Prerequisites
- Python 3.10 or higher
- A Google Cloud API key with **Places API (New)** enabled
- *(Optional)* A **Gemini API key** for LLM-generated concierge summaries (falls back to built-in heuristics if omitted)

### Run Locally

```bash
# 1. Clone the repository
git clone https://github.com/ojaspaul123/budget-travel-ai.git
cd budget-travel-ai

# 2. Create and activate a virtual environment
python -m venv venv
venv\Scripts\activate          # Windows PowerShell
# source venv/bin/activate     # macOS / Linux

# 3. Install dependencies
pip install -r requirements.txt

# 4. Configure environment variables (.env)
# GOOGLE_MAPS_API_KEY=your_google_key_here
# GEMINI_API_KEY=your_gemini_key_here        (optional)
# JWT_SECRET=your_random_secret_here         (optional for local dev)

# 5. Start the web app (Backend + Frontend together)
python -m uvicorn app.main:app --reload
```

Open **`http://127.0.0.1:8000`** in your browser.

### Run the Test Suite

```bash
python -m pytest tests/
```

---

## 🗂️ Project Structure

```text
budget-travel-ai/
├── app/
│   ├── main.py                    # FastAPI entry point, cache endpoints & static server
│   ├── config.py                  # Loads API keys, JWT_SECRET & DB path from env
│   ├── models/
│   │   └── schemas.py             # Pydantic request/response models
│   ├── routers/
│   │   ├── search.py              # POST /api/search (cache + multi-layer fallback)
│   │   ├── geocode.py             # GET /api/geocode (cached + stale/offline fallback)
│   │   ├── auth.py                # POST /api/auth/register, /login, GET /api/auth/me
│   │   ├── bucket_list.py         # Cloud bucket-list CRUD & sync endpoints
│   │   └── itineraries.py         # Day itinerary generator, calendar & 36h/12h/4h reminders
│   └── services/
│       ├── places_client.py       # Google Places API (New) client
│       ├── geocode_client.py      # OpenStreetMap Nominatim geocoder
│       ├── osm_fallback.py        # Free OpenStreetMap Overpass fallback
│       ├── ranker.py              # Budget tier filtering & rating sort
│       ├── ai_recommender.py      # Gemini Flash recommendations + heuristic fallback
│       ├── cache.py               # Thread-safe TTL + LRU cache with stale rescue
│       ├── auth.py                # PBKDF2 password hashing & HS256 JWT helpers
│       ├── user_store.py          # SQLite persistence for users, places & itineraries
│       ├── itinerary_planner.py   # Multi-category day planner with radius filter
│       └── email_service.py       # SMTP email reminder dispatcher (with local simulation)
├── public/
│   ├── index.html                 # Responsive SPA frontend + Auth modal
│   ├── style.css                  # Dark glassmorphism UI styles
│   └── app.js                     # Map, OSRM routing, offline snapshot & cloud sync
├── tests/
│   ├── test_api_endpoints.py      # Health & cache endpoint tests
│   ├── test_auth_and_sync.py      # Auth & bucket-list sync tests
│   ├── test_cache.py              # TTL, LRU eviction & key normalization tests
│   ├── test_fallback.py           # Stale-cache, Overpass & offline fallback tests
│   └── test_itineraries.py        # Day planner, radius filter & 36h/12h/4h reminder tests
├── DOCUMENTATION.md               # Detailed engineering documentation
├── Budget_Travel_AI_Documentation.pdf
├── generate_pdf.py                # PDF generator for DOCUMENTATION.md
├── requirements.txt
├── vercel.json                    # Vercel serverless + static deployment config
└── LICENSE
```

---

## 🌍 Real-World Impact

- **Zero-Friction Price Filtering**: Eliminates manual price comparison across apps by filtering directly on price tiers.
- **Quota & Cost Protection**: Server-side TTL caching with coordinate rounding prevents redundant Google Places API calls.
- **Resilient Travel UX**: Multi-layer fallback (stale cache → OpenStreetMap → `localStorage`) keeps the app usable even on patchy travel networks or during API rate limits.
- **From Search to Action**: Combines discovery, saved bucket lists, and TSP/OSRM multi-stop routing in a single workflow.

---

## 🐛 Issues Faced & How They Were Fixed

| Issue | Root Cause | Fix |
|---|---|---|
| `ModuleNotFoundError: app` when running backend files directly | Running scripts as `python app/services/file.py` | Standardized package execution via `python -m ...` |
| `400 INVALID_ARGUMENT` on Google Places `FREE` filter | Google Places API (New) rejects `PRICE_LEVEL_FREE` in raw `priceLevels` payload | Removed raw payload filter and implemented accurate budget scoring in `ranker.py` |
| CartoDB map tile watermarks | Public Carto endpoints added mandatory API key watermarks | Switched default layer to watermark-free Esri World Topo with a 4-layer switcher |
| Second location search reused old coordinates | `locationInput` didn't reset `state.lat`/`state.lng` when edited without clicking the dropdown | Cleared stale coordinates on input change and checked `placeText !== state.locationName` on submit |
| Deployed frontend couldn't reach backend | Frontend pointed to `127.0.0.1` instead of relative/public routes | Unified FastAPI + static serving via `vercel.json` |
| Exposed API keys during early debugging | Keys were pasted into logs while testing | Rotated keys immediately and moved all secrets to `.env` / hosting environment variables |

---

## ⚠️ Limitations

- **Serverless SQLite Persistence**: Locally, user accounts and synced bucket lists persist permanently in `data/budget_travel.db`. On ephemeral serverless platforms like Vercel (when no external database is attached), SQLite falls back to `/tmp/budget_travel.db`, which resets on cold starts.
- **OpenStreetMap Fallback Ratings**: When Google Places is unavailable and the OpenStreetMap Overpass fallback activates, OSM entries do not include Google star ratings or live `open_now` hours.
- **Public Routing Server**: Multi-stop route geometry uses the public OSRM demo server (`router.project-osrm.org`), which is best suited for personal/demo traffic rather than high-volume production loads.
- **No Place Photos / Review Snippets**: Intentionally omitted to avoid Google Places' higher-cost `GetPhotoMedia` / `LookupReviewPosts` billing tiers.

---

## 🚀 Future Improvements

- [x] **AI-powered recommendations**: Layer Gemini Flash (with heuristic fallback) over filtered results for natural-language vibe tags
- [x] **Route optimization**: TSP nearest-neighbor + OSRM multi-stop tour planning with 15/30-min walking rings
- [x] **Caching**: Thread-safe in-memory TTL caching (2-hr search, 24-hr geocode) with LRU eviction and `/api/cache/stats`
- [x] **Offline-friendly fallback**: Stale-cache rescue, free OpenStreetMap Overpass backup, and browser `localStorage` snapshot (`bt_last_search`)
- [x] **User accounts**: JWT authentication (`PBKDF2-SHA256` + `HS256`) with SQLite persistence and cloud bucket-list sync
- [x] **Full itinerary planning**: Multi-category day planner with drag-and-drop reordering, calendar saving, progress tracking, and 36h/12h/4h email reminders
- [ ] **Reviews & photos**: Surface a top review snippet or photo per place (requires higher-cost Places API tier)
- [x] **Multi-language support**: Top-right language selector covering 14 languages (`EN`, `HI`, `BN`, `OR`, `TE`, `TA`, `ML`, `KN`, `AS`, `GU`, `MR`, `BHO`, `ES`, `FR`) with localized UI and AI recommendation summaries

---

## 📄 License and Credits

- **License**: Released under the [MIT License](LICENSE) — Copyright (c) 2026 `ojaspaul123`.
- **Credits & Data Sources**: Built with [FastAPI](https://fastapi.tiangolo.com/), [Leaflet.js](https://leafletjs.com/), [Esri World Topo](https://www.esri.com/), [OpenStreetMap](https://www.openstreetmap.org/) (Nominatim & Overpass), [OSRM](http://project-osrm.org/), [Google Places API (New)](https://developers.google.com/maps/documentation/places/web-service/op-overview), and [Google Gemini](https://ai.google.dev/).
