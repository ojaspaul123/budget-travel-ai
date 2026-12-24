import json
from datetime import datetime
from typing import List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from app.services.auth import get_current_user
from app.services.itinerary_planner import generate_day_itinerary
from app.services.email_service import (
    send_confirmation_email,
    send_reminder_email,
    is_smtp_configured,
)
from app.services.user_store import (
    create_itinerary,
    get_itineraries,
    get_itinerary_by_id,
    update_itinerary_progress,
    delete_itinerary,
    get_due_reminders,
    mark_reminder_status,
)

router = APIRouter()


class GenerateItineraryRequest(BaseModel):
    lat: float
    lng: float
    radius: int = 5000
    max_budget_level: int = Field(default=2, ge=0, le=4)
    start_time: str = "09:00"
    location_name: str = "Selected Area"
    randomize: bool = False
    exclude_ids: List[str] = []


class SaveItineraryRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=120)
    location_name: str = "Selected Area"
    trip_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: str = Field(default="09:00", pattern=r"^\d{2}:\d{2}$")
    stops: List[Dict[str, Any]]
    completed_stops: List[int] = []


class UpdateProgressRequest(BaseModel):
    completed_stops: List[int] = []


def process_due_reminders() -> int:
    """Check and dispatch all due 36h/12h/4h reminders."""
    due = get_due_reminders()
    processed = 0
    for item in due:
        stops = json.loads(item["stops_json"])
        res = send_reminder_email(
            to_email=item["email"],
            user_name=item.get("user_name", ""),
            plan_title=item["title"],
            trip_date=item["trip_date"],
            start_time=item["start_time"],
            hours_before=item["hours_before"],
            stops=stops,
        )
        mark_reminder_status(item["reminder_id"], res["status"])
        processed += 1
    return processed


@router.post("/itineraries/generate")
async def generate_itinerary(payload: GenerateItineraryRequest):
    return await generate_day_itinerary(
        lat=payload.lat,
        lng=payload.lng,
        radius=payload.radius,
        max_budget_level=payload.max_budget_level,
        start_time=payload.start_time,
        location_name=payload.location_name,
        randomize=payload.randomize,
        exclude_ids=payload.exclude_ids,
    )


@router.get("/itineraries")
async def list_itineraries(current_user: dict = Depends(get_current_user)):
    plans = get_itineraries(current_user["id"])
    return {
        "itineraries": plans,
        "smtp_configured": is_smtp_configured(),
    }


@router.post("/itineraries", status_code=201)
async def save_itinerary(
    payload: SaveItineraryRequest,
    current_user: dict = Depends(get_current_user),
):
    try:
        dt = datetime.strptime(f"{payload.trip_date} {payload.start_time}", "%Y-%m-%d %H:%M")
        trip_ts = int(dt.timestamp())
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid trip_date or start_time format.")

    plan = create_itinerary(
        user_id=current_user["id"],
        email=current_user["email"],
        title=payload.title,
        location_name=payload.location_name,
        trip_date=payload.trip_date,
        start_time=payload.start_time,
        trip_timestamp=trip_ts,
        stops=payload.stops,
        completed_stops=payload.completed_stops,
    )
    confirmation_email = send_confirmation_email(
        to_email=current_user["email"],
        user_name=current_user.get("name", ""),
        plan_title=payload.title,
        trip_date=payload.trip_date,
        start_time=payload.start_time,
        stops=payload.stops,
    )
    return {
        "itinerary": plan,
        "confirmation_email": confirmation_email,
        "smtp_configured": is_smtp_configured(),
    }


@router.patch("/itineraries/{itinerary_id}/progress")
async def update_progress(
    itinerary_id: int,
    payload: UpdateProgressRequest,
    current_user: dict = Depends(get_current_user),
):
    ok = update_itinerary_progress(current_user["id"], itinerary_id, payload.completed_stops)
    if not ok:
        raise HTTPException(status_code=404, detail="Itinerary not found.")
    return {"status": "ok", "completed_stops": payload.completed_stops}


@router.delete("/itineraries/{itinerary_id}")
async def remove_itinerary(
    itinerary_id: int,
    current_user: dict = Depends(get_current_user),
):
    ok = delete_itinerary(current_user["id"], itinerary_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Itinerary not found.")
    return {"status": "ok"}


@router.post("/itineraries/{itinerary_id}/test-reminder")
async def send_test_reminder(
    itinerary_id: int,
    current_user: dict = Depends(get_current_user),
):
    plan = get_itinerary_by_id(current_user["id"], itinerary_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Itinerary not found.")

    result = send_reminder_email(
        to_email=current_user["email"],
        user_name=current_user.get("name", ""),
        plan_title=plan["title"],
        trip_date=plan["trip_date"],
        start_time=plan["start_time"],
        hours_before=36,
        stops=plan["stops"],
    )
    return result


@router.post("/itineraries/reminders/process")
async def run_due_reminders():
    count = process_due_reminders()
    return {"processed": count}
