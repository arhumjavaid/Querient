"""Vercel entrypoint: Vercel's FastAPI support looks for an `app` in main.py at the project root."""
from backend.main import app  # noqa: F401
