"""Find the colour of a piece of clothing in a photo."""

from __future__ import annotations

import io
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError
from sklearn.cluster import KMeans

from .colors import rgb_to_lab

MAX_SIDE = 600
CLUSTERS = 5
SAMPLE_LIMIT = 20_000
# A cluster this close (Delta-E) to the photo's border colour is treated as background.
BACKGROUND_DELTA = 14.0
WHITE_MIN = 90


class ImageError(ValueError):
    """The photo could not be used; the message is safe to show the user."""


@dataclass
class Analysis:
    rgb: list[int]
    palette: list[dict]
    width: int
    height: int
    gain: list[float] | None


def load_image(data: bytes) -> np.ndarray:
    try:
        img = Image.open(io.BytesIO(data))
        img = ImageOps.exif_transpose(img)
    except (UnidentifiedImageError, OSError) as exc:
        raise ImageError("That photo couldn't be opened. Try a JPG or PNG.") from exc
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
        img = Image.alpha_composite(bg, img)
    img = img.convert("RGB")
    img.thumbnail((MAX_SIDE, MAX_SIDE))
    return np.asarray(img, dtype=np.float64)


def _patch(px: np.ndarray, x: float, y: float, radius: int) -> np.ndarray:
    """Pixels in a square around a point given as fractions (0-1) of width and height."""
    h, w, _ = px.shape
    cx = int(np.clip(x, 0, 1) * (w - 1))
    cy = int(np.clip(y, 0, 1) * (h - 1))
    return px[max(0, cy - radius) : cy + radius + 1, max(0, cx - radius) : cx + radius + 1].reshape(-1, 3)


def white_gain(px: np.ndarray, x: float, y: float) -> np.ndarray:
    white = np.median(_patch(px, x, y, 6), axis=0)
    if white.min() < WHITE_MIN:
        raise ImageError("That spot is too dark. Tap something white.")
    return 240.0 / white


def dominant_colour(px: np.ndarray) -> tuple[np.ndarray, list[dict]]:
    """Main colour of the garment: cluster the middle of the photo and drop background clusters."""
    h, w, _ = px.shape
    my, mx = int(h * 0.2), int(w * 0.2)
    centre = px[my : h - my or h, mx : w - mx or w].reshape(-1, 3)
    bw = max(1, int(min(h, w) * 0.05))
    border = np.concatenate(
        [px[:bw].reshape(-1, 3), px[-bw:].reshape(-1, 3), px[:, :bw].reshape(-1, 3), px[:, -bw:].reshape(-1, 3)]
    )

    rng = np.random.default_rng(0)
    if len(centre) > SAMPLE_LIMIT:
        centre = centre[rng.choice(len(centre), SAMPLE_LIMIT, replace=False)]

    lab = rgb_to_lab(centre)
    k = min(CLUSTERS, len(np.unique(centre, axis=0)))
    km = KMeans(n_clusters=k, n_init=3, random_state=0).fit(lab)
    counts = np.bincount(km.labels_, minlength=k)

    # The border's most common colour is most likely the background.
    border_lab = rgb_to_lab(border)
    bk = min(2, len(np.unique(border, axis=0)))
    bkm = KMeans(n_clusters=bk, n_init=2, random_state=0).fit(border_lab)
    bcounts = np.bincount(bkm.labels_, minlength=bk)
    backgrounds = [bkm.cluster_centers_[i] for i in range(bk) if bcounts[i] / len(border) > 0.3]

    palette = []
    for i in range(k):
        members = centre[km.labels_ == i]
        rgb = np.median(members, axis=0)
        is_bg = any(np.linalg.norm(km.cluster_centers_[i] - b) < BACKGROUND_DELTA for b in backgrounds)
        palette.append(
            {
                "rgb": [int(round(v)) for v in rgb],
                "share": round(float(counts[i] / len(centre)), 3),
                "background": bool(is_bg),
            }
        )
    palette.sort(key=lambda p: p["share"], reverse=True)
    garment = [p for p in palette if not p["background"]] or palette
    return np.array(garment[0]["rgb"], dtype=np.float64), palette


def analyse(
    data: bytes,
    x: float | None = None,
    y: float | None = None,
    white_x: float | None = None,
    white_y: float | None = None,
) -> Analysis:
    px = load_image(data)
    h, w, _ = px.shape
    gain = None
    if white_x is not None and white_y is not None:
        gain = white_gain(px, white_x, white_y)
        px = np.clip(px * gain, 0, 255)

    if x is not None and y is not None:
        rgb = np.median(_patch(px, x, y, 8), axis=0)
        palette = [{"rgb": [int(round(v)) for v in rgb], "share": 1.0, "background": False}]
    else:
        rgb, palette = dominant_colour(px)

    return Analysis(
        rgb=[int(round(v)) for v in rgb],
        palette=palette,
        width=w,
        height=h,
        gain=[round(float(g), 4) for g in gain] if gain is not None else None,
    )
