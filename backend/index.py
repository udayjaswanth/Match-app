"""Vercel entry point.

Vercel's FastAPI preset looks for a FastAPI instance named `app` in `index.py` at the project root
(Root Directory = backend) and serves every path with it, so no rewrites are needed.
"""

from app.main import app

__all__ = ["app"]
