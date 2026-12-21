# Does it match?

An outfit colour checker. Add photos of your clothes and see whether their colours appear together in
Sanzo Wada's *A Dictionary of Color Combinations* (159 colours, 348 combinations), with suggested colours
to wear with each piece.

## How it is built

| Part | Folder | What it does |
| --- | --- | --- |
| Backend (Python, FastAPI) | `backend/` | All colour logic: finds the clothing colour in a photo, maps it to the nearest book colour, and decides matches, combinations and outfits |
| Front end (React + Vite + TypeScript) | `frontend/` | Upload photos, tap to correct the colour, show the results the backend returns |

The front end makes no colour decisions itself: every match, combination and outfit comes from the API.

### How a photo's colour is found

1. The photo is resized. Lighting is corrected: by the white spot you tapped, or automatically when
   the brightest areas show a strong colour cast (for example warm changing-room lights).
2. If you tapped the fabric, the colour around that point is used.
3. Otherwise the photo is grouped into 6 colours with k-means (in Lab colour space). Groups that
   cover much of the photo's edge (floor, wall, backdrop) are background. Of the rest, the group
   covering most of the middle is the garment; groups of the same hue are its lit and shaded
   parts. The colour is read from the garment's better-lit pixels, as your eye does.
4. That colour is matched to the nearest book colour (Delta-E in Lab).

### Matching is book-only

Two pieces match only when they are the same book colour or appear together in one of the book's
348 combinations. There are no extra styling rules (for example, black, white and grey are not
treated as "goes with anything"); they match only where the book pairs them.

The book data lives in `backend/app/data/wada_colors.json`.

## Run it locally

You need [uv](https://docs.astral.sh/uv/) and Node.js 20+.

```bash
# Terminal 1: API on http://localhost:8000
cd backend
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

```bash
# Terminal 2: front end on http://localhost:5173 (forwards /api to the backend)
cd frontend
npm install
npm run dev
```

### One server for production

```bash
cd frontend && npm run build
cd ../backend && uv run uvicorn app.main:app --host 0.0.0.0 --port 8000
```

The backend serves the built front end from `frontend/dist` when it exists.

## Tests

```bash
cd backend && uv run pytest
```

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/colors` | All 159 book colours |
| GET | `/api/colors/search?q=navy` | A colour name or hex code → nearest book colour and its combinations |
| POST | `/api/analyze` | Photo (`file`), optional `x`,`y` tap and `white_x`,`white_y` (0–1) → colour, book colour, combinations |
| POST | `/api/match` | Your pieces → which pairs match, possible outfits, and which photos fit each combination |
