import html
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field
from app.services.auth import create_access_token, get_current_user
from app.services.email_service import send_verification_email, send_welcome_email
from app.services.user_store import create_user, authenticate_user, verify_user_by_token

router = APIRouter()


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=60)
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, request: Request):
    if "@" not in payload.email or "." not in payload.email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    user = create_user(payload.name, payload.email, payload.password)
    if not user:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    base_url = str(request.base_url).rstrip("/")
    verify_url = f"{base_url}/api/auth/verify?token={user['verification_token']}"
    email_res = send_verification_email(user["email"], user["name"], verify_url)

    if email_res.get("status") == "simulated":
        print(f"[DEV VERIFY LINK] {verify_url}")

    return {
        "verification_required": True,
        "message": f"Verification email sent to {user['email']}. Please open your inbox and click the link to verify.",
        "email_status": email_res,
        "user": {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
            "is_verified": False,
        },
    }


@router.get("/auth/verify", response_class=HTMLResponse)
async def verify_email(token: str = Query(..., min_length=10)):
    user = verify_user_by_token(token)
    if not user:
        return HTMLResponse(
            status_code=400,
            content="""
            <!DOCTYPE html><html><body style="font-family:sans-serif;background:#0f172a;color:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
              <div style="background:#1e293b;padding:2rem;border-radius:16px;max-width:440px;text-align:center;border:1px solid rgba(239,68,68,0.4);">
                <h2 style="color:#fca5a5;">Verification Link Invalid or Already Used</h2>
                <p style="color:#cbd5e1;">Please return to Budget Travel AI and sign in or create a new account.</p>
                <a href="/" style="display:inline-block;margin-top:1rem;padding:0.65rem 1.25rem;background:#14b8a6;color:#0f172a;text-decoration:none;border-radius:8px;font-weight:700;">Go to Budget Travel AI</a>
              </div>
            </body></html>
            """,
        )

    send_welcome_email(user["email"], user["name"])
    safe_name = html.escape(user["name"] or "Traveler")
    safe_email = html.escape(user["email"])
    return HTMLResponse(
        status_code=200,
        content=f"""
        <!DOCTYPE html><html><body style="font-family:sans-serif;background:#0f172a;color:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
          <div style="background:#1e293b;padding:2rem;border-radius:16px;max-width:460px;text-align:center;border:1px solid rgba(45,212,191,0.45);">
            <div style="font-size:2.5rem;margin-bottom:0.5rem;">✅</div>
            <h2 style="color:#2dd4bf;margin-top:0;">Email Verified, {safe_name}!</h2>
            <p style="color:#cbd5e1;line-height:1.5;">Thank you for verifying <strong>{safe_email}</strong>. A welcome &amp; thank-you message has been sent to your inbox.</p>
            <a href="/" style="display:inline-block;margin-top:1rem;padding:0.7rem 1.4rem;background:linear-gradient(135deg,#14b8a6,#0ea5e9);color:#0f172a;text-decoration:none;border-radius:8px;font-weight:700;">Return &amp; Sign In</a>
          </div>
        </body></html>
        """,
    )


@router.post("/auth/login")
async def login(payload: LoginRequest):
    user = authenticate_user(payload.email, payload.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.get("is_verified", False):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email first. Check your inbox for the verification link.",
        )

    token = create_access_token(user["id"], user["email"], user["name"])
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user["id"], "name": user["name"], "email": user["email"]},
    }


@router.get("/auth/me")
async def me(current_user: dict = Depends(get_current_user)):
    return {"user": current_user}
