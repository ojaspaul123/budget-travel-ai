import asyncio
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from app.routers import search, geocode, auth, bucket_list, itineraries
from app.routers.itineraries import process_due_reminders
from app.services.cache import search_cache, geocode_cache


@asynccontextmanager
async def lifespan(app: FastAPI):
    stop_event = asyncio.Event()

    async def reminder_loop():
        while not stop_event.is_set():
            try:
                process_due_reminders()
            except Exception as exc:
                print("REMINDER LOOP ERROR:", repr(exc))
            try:
                await asyncio.wait_for(stop_event.wait(), timeout=60.0)
            except asyncio.TimeoutError:
                pass

    task = asyncio.create_task(reminder_loop())
    try:
        yield
    finally:
        stop_event.set()
        task.cancel()


app = FastAPI(
    title="Budget Travel AI",
    description="Find budget-friendly places using Google Places API and AI recommendations",
    version="1.1.0",
    lifespan=lifespan,
)

# Allow CORS for Vercel and local frontend calls
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API Routers
app.include_router(search.router, prefix="/api", tags=["search"])
app.include_router(geocode.router, prefix="/api", tags=["geocode"])
app.include_router(auth.router, prefix="/api", tags=["auth"])
app.include_router(bucket_list.router, prefix="/api", tags=["bucket-list"])
app.include_router(itineraries.router, prefix="/api", tags=["itineraries"])

# Health check endpoint
@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "message": "Budget Travel AI API is running",
        "cache": {
            "search_entries": search_cache.stats()["size"],
            "geocode_entries": geocode_cache.stats()["size"],
        },
    }

# Cache statistics and monitoring endpoint
@app.get("/api/cache/stats")
def cache_stats():
    return {
        "search_cache": search_cache.stats(),
        "geocode_cache": geocode_cache.stats(),
    }

# Cache invalidation endpoint
@app.post("/api/cache/clear")
def clear_cache():
    search_cache.clear()
    geocode_cache.clear()
    return {"status": "ok", "message": "All server-side caches cleared successfully"}

# Serve Frontend static assets from public/ directory
static_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public")
if os.path.exists(static_dir):
    app.mount("/static", StaticFiles(directory=static_dir), name="static")

    @app.get("/")
    def serve_index():
        return FileResponse(os.path.join(static_dir, "index.html"))
