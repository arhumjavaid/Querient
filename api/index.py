"""Vercel entrypoint: every request the CDN can't answer from public/ is rewritten here (see vercel.json)."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from backend.main import app  # noqa: E402,F401
