"""Measure how often photos are read as the right book colour.

Put photos in a folder with a labels.csv next to them:

    file,colour
    beige-tee-daylight.jpg,Ecru
    beige-tee-roomlight.jpg,Ecru
    peach-tee.webp,Ochraceous Salmon

`colour` is the book colour you judge correct by eye (hold the clothes next to the swatch in
the app's Colours tab, in daylight). Optional `x,y` columns (0-1) give where to tap the fabric.

    uv run python scripts/accuracy.py ~/match-photos

Photos stay on this computer: they are read here, not sent to any server.
"""

from __future__ import annotations

import csv
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.colors import get_book  # noqa: E402
from app.image import ImageError, analyse  # noqa: E402


def main(folder: Path) -> int:
    book = get_book()
    labels = folder / "labels.csv"
    if not labels.exists():
        print(f"No labels.csv in {folder}. See the top of this script for the format.")
        return 1

    rows = list(csv.DictReader(labels.open()))
    exact = shown = close_hit = done = 0
    for row in rows:
        want = book.resolve(row["colour"].strip())
        if want is None:
            print(f"  ?  {row['file']}: unknown book colour {row['colour']!r}")
            continue
        x = float(row["x"]) if row.get("x") else None
        y = float(row["y"]) if row.get("y") else None
        try:
            rgb = analyse((folder / row["file"]).read_bytes(), x, y).rgb
        except (OSError, ImageError) as exc:
            print(f"  !  {row['file']}: {exc}")
            continue
        ranked = [c for _, c in book.nearest(rgb)]
        close = book.describe(rgb)["close"]
        done += 1
        exact += ranked[0].id == want.id
        shown += want.id in {c.id for c in ranked[:4]}  # the choices the app shows
        close_hit += want.id in {c.id for c in close}
        mark = "ok" if ranked[0].id == want.id else ("~ " if want.id in {c.id for c in ranked[:4]} else "X ")
        print(f"  {mark} {row['file']}: read {ranked[0].name}, expected {want.name}")

    if not done:
        print("No photos could be checked.")
        return 1
    pct = lambda n: f"{100 * n / done:.0f}%"  # noqa: E731
    print(f"\n{done} photos")
    print(f"  Exact book colour:                       {pct(exact)}")
    print(f"  Right colour among close alternatives:   {pct(close_hit)}")
    print(f"  Right colour among the 4 choices shown:  {pct(shown)}")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(Path(sys.argv[1]).expanduser()))
