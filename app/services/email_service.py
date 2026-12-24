import smtplib
from email.message import EmailMessage
from typing import List, Dict, Any
from app.config import settings


def is_smtp_configured() -> bool:
    return bool(settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD)


def send_reminder_email(
    to_email: str,
    user_name: str,
    plan_title: str,
    trip_date: str,
    start_time: str,
    hours_before: int,
    stops: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Send a trip reminder email via SMTP if configured; otherwise return a
    simulated result so local development works without SMTP credentials.
    """
    stop_lines = "\n".join(
        f"  {idx + 1}. {s.get('time_slot', '')} - {s.get('name', 'Stop')} ({s.get('category', 'Place')})"
        for idx, s in enumerate(stops)
    )
    subject = f"Trip Reminder ({hours_before}h left): {plan_title} on {trip_date}"
    body = (
        f"Hi {user_name or 'Traveler'},\n\n"
        f"This is your {hours_before}-hour reminder for your planned trip:\n"
        f"  Plan: {plan_title}\n"
        f"  Date: {trip_date} at {start_time}\n\n"
        f"Your Scheduled Stops:\n{stop_lines}\n\n"
        f"Have a great budget-friendly trip!\n"
        f"- Budget Travel AI"
    )

    if not is_smtp_configured():
        print(f"[REMINDER SIMULATED] To: {to_email} | Subject: {subject}")
        return {
            "sent": False,
            "status": "simulated",
            "detail": "SMTP not configured in .env; reminder logged locally.",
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
            "detail": f"Reminder email sent to {to_email}.",
            "subject": subject,
        }
    except Exception as exc:
        print(f"[REMINDER ERROR] Failed sending to {to_email}: {exc!r}")
        return {
            "sent": False,
            "status": "failed",
            "detail": f"SMTP error: {exc}",
            "subject": subject,
        }
