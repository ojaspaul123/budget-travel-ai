import smtplib
from email.message import EmailMessage
from typing import List, Dict, Any
from app.config import settings


def is_smtp_configured() -> bool:
    return bool(settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD)


def _format_stops_text(stops: List[Dict[str, Any]]) -> str:
    return "\n".join(
        f"  {idx + 1}. {s.get('time_slot', '')} - {s.get('name', 'Stop')} ({s.get('category', 'Place')})"
        for idx, s in enumerate(stops)
    )


def _dispatch_email(to_email: str, subject: str, body: str) -> Dict[str, Any]:
    """Send an email via SMTP if configured; otherwise log and return simulated status."""
    if not is_smtp_configured():
        print(f"[EMAIL SIMULATED] To: {to_email} | Subject: {subject}")
        return {
            "sent": False,
            "status": "simulated",
            "detail": "SMTP not configured in .env; email logged locally.",
            "subject": subject,
        }

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings.SMTP_FROM or settings.SMTP_USER
    msg["To"] = to_email
    msg.set_content(body)

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
            server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return {
            "sent": True,
            "status": "sent",
            "detail": f"Email sent to {to_email}.",
            "subject": subject,
        }
    except Exception as exc:
        print(f"[EMAIL ERROR] Failed sending to {to_email}: {exc!r}")
        return {
            "sent": False,
            "status": "failed",
            "detail": f"SMTP error: {exc}",
            "subject": subject,
        }


def send_verification_email(to_email: str, user_name: str, verify_url: str) -> Dict[str, Any]:
    """Send an account verification link when a user registers."""
    subject = "Verify your email - Budget Travel AI"
    body = (
        f"Hi {user_name or 'Traveler'},\n\n"
        f"Thanks for creating an account on Budget Travel AI!\n"
        f"Please click the link below to verify your email address:\n\n"
        f"  {verify_url}\n\n"
        f"Once verified, you can sign in and receive trip confirmations and reminders.\n"
        f"- Budget Travel AI"
    )
    return _dispatch_email(to_email, subject, body)


def send_welcome_email(to_email: str, user_name: str) -> Dict[str, Any]:
    """Send a welcome and thank-you email right after email verification."""
    subject = "Welcome to Budget Travel AI! Thank you for verifying"
    body = (
        f"Hi {user_name or 'Traveler'},\n\n"
        f"Welcome to Budget Travel AI, and thank you for verifying your email!\n\n"
        f"Your account is now active. You can:\n"
        f"  - Save your Trip Bucket List across devices\n"
        f"  - Build full-day budget itineraries on your calendar\n"
        f"  - Receive instant plan confirmations and 36h / 12h / 4h trip reminders\n\n"
        f"Happy budget traveling!\n"
        f"- Budget Travel AI"
    )
    return _dispatch_email(to_email, subject, body)


def send_confirmation_email(
    to_email: str,
    user_name: str,
    plan_title: str,
    trip_date: str,
    start_time: str,
    stops: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Send an immediate confirmation email when a user saves an itinerary."""
    subject = f"Plan Confirmed: {plan_title} on {trip_date}"
    body = (
        f"Hi {user_name or 'Traveler'},\n\n"
        f"Your travel itinerary has been saved!\n"
        f"  Plan: {plan_title}\n"
        f"  Date: {trip_date} at {start_time}\n\n"
        f"Scheduled Stops:\n{_format_stops_text(stops)}\n\n"
        f"We'll also remind you 36 hours, 12 hours, and 4 hours before your trip.\n"
        f"- Budget Travel AI"
    )
    return _dispatch_email(to_email, subject, body)


def send_reminder_email(
    to_email: str,
    user_name: str,
    plan_title: str,
    trip_date: str,
    start_time: str,
    hours_before: int,
    stops: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Send a timed trip reminder email (36h, 12h, or 4h before trip)."""
    subject = f"Trip Reminder ({hours_before}h left): {plan_title} on {trip_date}"
    body = (
        f"Hi {user_name or 'Traveler'},\n\n"
        f"This is your {hours_before}-hour reminder for your planned trip:\n"
        f"  Plan: {plan_title}\n"
        f"  Date: {trip_date} at {start_time}\n\n"
        f"Your Scheduled Stops:\n{_format_stops_text(stops)}\n\n"
        f"Have a great budget-friendly trip!\n"
        f"- Budget Travel AI"
    )
    return _dispatch_email(to_email, subject, body)
