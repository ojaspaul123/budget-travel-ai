from dotenv import load_dotenv
import os

load_dotenv()

class Settings:
    GOOGLE_MAPS_API_KEY: str = os.getenv("GOOGLE_MAPS_API_KEY", "AIzaSyCaAcQnBSrOistuuBXIl_AU5i3lVMxvklk")
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    JWT_SECRET: str = os.getenv("JWT_SECRET", "budget-travel-ai-dev-secret-change-in-prod")
    DATABASE_PATH: str = os.getenv("DATABASE_PATH", "")
    SMTP_HOST: str = os.getenv("SMTP_HOST", "")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER: str = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    SMTP_FROM: str = os.getenv("SMTP_FROM", "")

settings = Settings()

if __name__ == "__main__":
    print("Google Maps Key loaded:", bool(settings.GOOGLE_MAPS_API_KEY))
    print("Gemini Key loaded:", bool(settings.GEMINI_API_KEY))