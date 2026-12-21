from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from app.services.auth import create_access_token, get_current_user
from app.services.user_store import create_user, authenticate_user

router = APIRouter()


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=60)
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest):
    if "@" not in payload.email or "." not in payload.email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    user = create_user(payload.name, payload.email, payload.password)
    if not user:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    token = create_access_token(user["id"], user["email"], user["name"])
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.post("/auth/login")
async def login(payload: LoginRequest):
    user = authenticate_user(payload.email, payload.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    token = create_access_token(user["id"], user["email"], user["name"])
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.get("/auth/me")
async def me(current_user: dict = Depends(get_current_user)):
    return {"user": current_user}
