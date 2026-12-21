"""Vercel entry point: Vercel runs this file as a Python function serving the FastAPI app."""

from app.main import app

__all__ = ["app"]
