"""HTTP API for the Match app."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .colors import WadaColor, get_book
from .image import ImageError, analyse

MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_PIECES = 100
PieceType = Literal["Top", "Bottom", "Shoes", "Other"]

app = FastAPI(title="Match app API", version="0.1.0")

origins = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in origins if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _describe(rgb) -> dict:
    book = get_book()
    d = book.describe(rgb)
    return {
        "rgb": d["rgb"],
        "main": d["main"].to_dict(),
        "close": [c.to_dict() for c in d["close"]],
        "distance": d["distance"],
        "combinations": book.combinations_for(d["main"]),
    }


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/api/colors")
def list_colors() -> list[dict]:
    return [c.to_dict() for c in get_book().colors]


@app.get("/api/colors/search")
def search_color(q: Annotated[str, Query(max_length=100)]) -> dict:
    book = get_book()
    color = book.resolve(q)
    if color is None:
        raise HTTPException(404, "No colour found. Try a simple name like blue, or pick one from the list.")
    return {"color": color.to_dict(), "combinations": book.combinations_for(color)}


@app.post("/api/analyze")
async def analyze_photo(
    file: UploadFile = File(...),
    x: float | None = Form(None, ge=0, le=1),
    y: float | None = Form(None, ge=0, le=1),
    white_x: float | None = Form(None, ge=0, le=1),
    white_y: float | None = Form(None, ge=0, le=1),
) -> dict:
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "That photo is too large. Try one under 15 MB.")
    try:
        result = analyse(data, x, y, white_x, white_y)
    except ImageError as exc:
        raise HTTPException(422, str(exc)) from exc
    return {
        **_describe(result.rgb),
        "palette": result.palette,
        "gain": result.gain,
        "size": {"width": result.width, "height": result.height},
    }


class Piece(BaseModel):
    type: PieceType = "Top"
    id: str = Field(max_length=64)
    rgb: list[Annotated[int, Field(ge=0, le=255)]] = Field(min_length=3, max_length=3)


class MatchRequest(BaseModel):
    items: list[Piece] = Field(max_length=MAX_PIECES)


@app.post("/api/match")
def match(req: MatchRequest) -> dict:
    """Which pairs of pieces go together, and which top/bottom/shoes outfits work.

    Book only: two pieces go together only when they are the same book colour or appear together
    in one of the book's 348 combinations. There is no extra rule for neutrals.
    """
    book = get_book()
    info: dict[str, tuple[Piece, list[WadaColor]]] = {}
    for p in req.items:
        d = book.describe(p.rgb)
        info[p.id] = (p, d["close"])

    pieces = list(info.values())
    # Every pair, with the book's reason when it matches: the same colour, or the combinations
    # (by number in the book) that contain both.
    pairs = []
    for i, (a, ac) in enumerate(pieces):
        for b, bc in pieces[i + 1 :]:
            same, combos = book.why_match(ac, bc)
            pairs.append(
                {
                    "a": a.id,
                    "b": b.id,
                    "status": "match" if same or combos else "no_match",
                    "same_colour": same,
                    "combinations": combos,
                }
            )

    def goes(a, b) -> bool:
        return book.shares(a[1], b[1])

    by_type = lambda t: [x for x in pieces if x[0].type == t]  # noqa: E731
    outfits = []
    for top in by_type("Top"):
        for bottom in by_type("Bottom"):
            if not goes(top, bottom):
                continue
            shoes = next(
                (s for s in by_type("Shoes") if goes(s, top) or goes(s, bottom)),
                None,
            )
            outfits.append(
                {"top": top[0].id, "bottom": bottom[0].id, "shoes": shoes[0].id if shoes else None}
            )

    # For each piece and each of its suggested combinations: which of your other pieces fit it.
    from_photos: dict[str, dict[str, list[str]]] = {}
    for p, close in pieces:
        main = close[0]
        fits: dict[str, list[str]] = {}
        for combo in book.combinations_for(main):
            partner_ids = {c["id"] for c in combo["colors"]}
            own = [
                q.id
                for q, q_close in pieces
                if q.id != p.id and q_close[0].id != main.id and any(c.id in partner_ids for c in q_close)
            ]
            if own:
                fits[str(combo["id"])] = own
        from_photos[p.id] = fits

    return {"pairs": pairs, "outfits": outfits, "from_photos": from_photos}


# Serve the built front end from the same server in production (`npm run build` in frontend/).
_dist = Path(os.getenv("FRONTEND_DIST", Path(__file__).resolve().parents[2] / "frontend" / "dist"))
if _dist.is_dir():
    app.mount("/", StaticFiles(directory=_dist, html=True), name="frontend")
