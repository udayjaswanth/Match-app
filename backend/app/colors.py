"""Sanzo Wada colour book: lookup, nearest-colour matching and combinations."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np
import webcolors

DATA_FILE = Path(__file__).parent / "data" / "wada_colors.json"

# Everyday clothing words that are not CSS colour names.
EXTRA_NAMES = {
    "navy": "#1f2a44",
    "navyblue": "#1f2a44",
    "skyblue": "#87ceeb",
    "mustard": "#d4a017",
    "burgundy": "#800020",
    "wine": "#722f37",
    "cream": "#fffdd0",
    "mint": "#98ff98",
    "peach": "#ffcba4",
    "rust": "#b7410e",
    "denim": "#3b5f8a",
    "charcoal": "#36454f",
    "offwhite": "#f5f3ea",
    "bottlegreen": "#006a4e",
    "camel": "#c19a6b",
    "olive": "#808000",
}

# Two colours count as "close" to a photo colour if within this many Delta-E of the best.
CLOSE_MARGIN = 5.0


@dataclass(frozen=True)
class WadaColor:
    id: int
    name: str
    rgb: tuple[int, int, int]
    combinations: tuple[int, ...]

    @property
    def hex(self) -> str:
        return "#{:02x}{:02x}{:02x}".format(*self.rgb)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "rgb": list(self.rgb),
            "hex": self.hex,
            "combinations": list(self.combinations),
        }


def rgb_to_lab(rgb: np.ndarray) -> np.ndarray:
    """Convert sRGB (0-255, shape (..., 3)) to CIE Lab (D65)."""
    c = np.asarray(rgb, dtype=np.float64) / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    m = np.array(
        [
            [0.4124, 0.3576, 0.1805],
            [0.2126, 0.7152, 0.0722],
            [0.0193, 0.1192, 0.9505],
        ]
    )
    xyz = c @ m.T
    xyz = xyz / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    lab = np.stack(
        [116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])],
        axis=-1,
    )
    return lab


class ColorBook:
    def __init__(self, colors: list[WadaColor]):
        self.colors = colors
        self.lab = rgb_to_lab(np.array([c.rgb for c in colors]))
        self.by_combination: dict[int, list[WadaColor]] = {}
        for c in colors:
            for n in c.combinations:
                self.by_combination.setdefault(n, []).append(c)

    def get(self, color_id: int) -> WadaColor:
        return self.colors[color_id]

    def nearest(self, rgb) -> list[tuple[float, WadaColor]]:
        q = rgb_to_lab(np.array(rgb))
        d = np.linalg.norm(self.lab - q, axis=1)
        order = np.argsort(d)
        return [(float(d[i]), self.colors[i]) for i in order]

    def describe(self, rgb) -> dict:
        """Nearest book colour and close alternatives."""
        ranked = self.nearest(rgb)
        best = ranked[0][0]
        close = [c for i, (d, c) in enumerate(ranked[:3]) if i == 0 or d < best + CLOSE_MARGIN]
        return {
            "rgb": [int(v) for v in rgb],
            "main": ranked[0][1],
            "close": close,
            "distance": round(best, 2),
        }

    def combinations_for(self, color: WadaColor, limit: int = 6) -> list[dict]:
        out = []
        for n in color.combinations[:limit]:
            partners = [c for c in self.by_combination.get(n, []) if c.id != color.id]
            out.append({"id": n, "colors": [c.to_dict() for c in partners]})
        return out

    @staticmethod
    def why_match(a_close: list[WadaColor], b_close: list[WadaColor]) -> tuple[bool, list[int]]:
        """(same book colour?, ids of book combinations that contain both pieces)."""
        same = bool({c.id for c in a_close} & {c.id for c in b_close})
        combos = {n for c in a_close for n in c.combinations} & {n for c in b_close for n in c.combinations}
        return same, sorted(combos)

    @classmethod
    def shares(cls, a_close: list[WadaColor], b_close: list[WadaColor]) -> bool:
        """True when two pieces are the same book colour or appear in a shared combination."""
        same, combos = cls.why_match(a_close, b_close)
        return same or bool(combos)

    def resolve(self, query: str) -> WadaColor | None:
        """Turn a book colour name, a hex code or an everyday colour name into a book colour."""
        q = query.strip().lower()
        if not q:
            return None
        for c in self.colors:
            if c.name.lower() == q:
                return c
        words = q.split()
        candidates = ["".join(words), words[-1]] if words else []
        for cand in [q, *candidates]:
            rgb = _parse_colour(cand)
            if rgb is not None:
                return self.nearest(rgb)[0][1]
        return None


_HEX = re.compile(r"^#?([0-9a-f]{3}|[0-9a-f]{6})$")


def _parse_colour(text: str) -> tuple[int, int, int] | None:
    text = text.replace(" ", "")
    if text in EXTRA_NAMES:
        text = EXTRA_NAMES[text]
    m = _HEX.match(text)
    if m:
        h = m.group(1)
        if len(h) == 3:
            h = "".join(ch * 2 for ch in h)
        return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))
    try:
        r = webcolors.name_to_rgb(text)
        return (r.red, r.green, r.blue)
    except ValueError:
        return None


@lru_cache
def get_book() -> ColorBook:
    raw = json.loads(DATA_FILE.read_text())
    return ColorBook(
        [
            WadaColor(c["id"], c["name"], tuple(c["rgb"]), tuple(c["combinations"]))
            for c in raw
        ]
    )
