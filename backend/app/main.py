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
        # The four nearest book colours, for choosing by eye when the photo is off.
        "nearby": [c.to_dict() for _, c in book.nearest(rgb)[:4]],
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
    # The book colour you confirmed for this piece; when set, the photo's reading is not used.
    colour_id: int | None = Field(None, ge=0)


class MatchRequest(BaseModel):
    items: list[Piece] = Field(max_length=MAX_PIECES)


@app.post("/api/match")
def match(req: MatchRequest) -> dict:
    """Which pairs of pieces go together, and which top/bottom/shoes outfits work.

    Book only: two pieces go together only when they are the same book colour or appear together
    in one of the book's 348 combinations. There is no extra rule for neutrals.

    Each piece has one main book colour (the confirmed one, or the closest to the photo) and,
    when the photo sits between colours, close alternatives. A pair is a "match" when the main
    colours go together, "possible" when only an alternative does (so an uncertain reading is never
    reported as a firm yes or no), and "no_match" otherwise.
    """
    book = get_book()
    info: dict[str, tuple[Piece, list[WadaColor]]] = {}
    for p in req.items:
        if p.colour_id is not None:
            if p.colour_id >= len(book.colors):
                raise HTTPException(422, f"Unknown book colour {p.colour_id}.")
            info[p.id] = (p, [book.get(p.colour_id)])
        else:
            info[p.id] = (p, book.describe(p.rgb)["close"])

    pieces = list(info.values())

    def verdict(ac: list[WadaColor], bc: list[WadaColor]) -> dict:
        same, combos = book.why_match(ac[:1], bc[:1])
        if same or combos:
            return {"status": "match", "same_colour": same, "combinations": combos,
                    "a_colour": ac[0].id, "b_colour": bc[0].id}
        for ca in ac:
            for cb in bc:
                same, combos = book.why_match([ca], [cb])
                if same or combos:
                    return {"status": "possible", "same_colour": same, "combinations": combos,
                            "a_colour": ca.id, "b_colour": cb.id}
        return {"status": "no_match", "same_colour": False, "combinations": [],
                "a_colour": ac[0].id, "b_colour": bc[0].id}

    pairs = []
    status: dict[tuple[str, str], str] = {}
    for i, (a, ac) in enumerate(pieces):
        for b, bc in pieces[i + 1 :]:
            v = verdict(ac, bc)
            status[(a.id, b.id)] = status[(b.id, a.id)] = v["status"]
            pairs.append({"a": a.id, "b": b.id, **v})

    def goes(a, b) -> bool:
        return status[(a[0].id, b[0].id)] == "match"

    by_type = lambda t: [x for x in pieces if x[0].type == t]  # noqa: E731
    # Suggested outfits use firm matches only.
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
                if q.id != p.id and q_close[0].id != main.id and q_close[0].id in partner_ids
            ]
            if own:
                fits[str(combo["id"])] = own
        from_photos[p.id] = fits

    return {"pairs": pairs, "outfits": outfits, "from_photos": from_photos}


# Serve the built front end from the same server in production (`npm run build` in frontend/).
_dist = Path(os.getenv("FRONTEND_DIST", Path(__file__).resolve().parents[2] / "frontend" / "dist"))
if _dist.is_dir():
    app.mount("/", StaticFiles(directory=_dist, html=True), name="frontend")
