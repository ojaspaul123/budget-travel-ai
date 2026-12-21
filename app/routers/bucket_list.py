from typing import Dict, Any
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from app.services.auth import get_current_user
from app.services.user_store import (
    get_saved_places,
    upsert_saved_place,
    delete_saved_place,
    clear_saved_places,
    sync_saved_places,
)

router = APIRouter()


class SyncBucketListRequest(BaseModel):
    places: Dict[str, Any] = {}


class UpsertPlaceRequest(BaseModel):
    place_id: str
    place: Dict[str, Any]


@router.get("/bucket-list")
async def list_bucket_list(current_user: dict = Depends(get_current_user)):
    places = get_saved_places(current_user["id"])
    return {"places": places, "count": len(places)}


@router.post("/bucket-list/sync")
async def sync_bucket_list(
    payload: SyncBucketListRequest,
    current_user: dict = Depends(get_current_user),
):
    merged = sync_saved_places(current_user["id"], payload.places)
    return {"places": merged, "count": len(merged)}


@router.put("/bucket-list/item")
async def save_bucket_list_item(
    payload: UpsertPlaceRequest,
    current_user: dict = Depends(get_current_user),
):
    upsert_saved_place(current_user["id"], payload.place_id, payload.place)
    return {"status": "ok", "place_id": payload.place_id}


@router.delete("/bucket-list/item")
async def remove_bucket_list_item(
    place_id: str = Query(..., min_length=1),
    current_user: dict = Depends(get_current_user),
):
    delete_saved_place(current_user["id"], place_id)
    return {"status": "ok", "place_id": place_id}


@router.delete("/bucket-list")
async def clear_bucket_list(current_user: dict = Depends(get_current_user)):
    clear_saved_places(current_user["id"])
    return {"status": "ok"}
