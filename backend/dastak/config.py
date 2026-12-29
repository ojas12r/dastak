"""Settings, read from the environment or from .env, and the few facts shared by every part."""

import os
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from dotenv import load_dotenv

BACKEND = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND.parent / ".env")

POSTGRES_URL = os.getenv("POSTGRES_URL", "postgresql://postgres:postgres@localhost:5432/dastak")
MONGO_URL = os.getenv("MONGO_URL", "mongodb://localhost:27017")
MONGO_DB = os.getenv("MONGO_DB", "dastak")

# "provider:model", as LangChain writes it. Any provider that can return structured output will do.
MODEL = os.getenv("MODEL", "google_genai:gemini-3.5-flash-lite")
MODEL_PER_MINUTE = int(os.getenv("MODEL_PER_MINUTE", "12"))  # free plans allow only a few calls a minute
EMBEDDINGS = os.getenv("EMBEDDINGS", "google_genai:gemini-embedding-001")

SLOTS = ("09-11", "11-13", "14-16", "16-18")
APPLIANCES = ("geyser", "fridge", "washing_machine", "microwave", "water_purifier")


def today() -> date:
    return datetime.now(ZoneInfo("Asia/Kolkata")).date()


def tomorrow() -> date:
    return today() + timedelta(days=1)
