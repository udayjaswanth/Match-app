"""Find the colour of a piece of clothing in a photo."""

from __future__ import annotations

import io
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageCms, ImageOps, UnidentifiedImageError

from .colors import rgb_to_lab

MAX_SIDE = 600
# Refuse images that would decode into huge pixel buffers ("decompression bombs").
MAX_PIXELS = 40_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS
CLUSTERS = 6
SAMPLE_LIMIT = 30_000
# A colour group holding more than this share of the photo's edge pixels is background.
BACKGROUND_BORDER_SHARE = 0.2
# How tightly "the middle of the photo" is weighted (fraction of half the width/height).
CENTRE_SIGMA = 0.45
WHITE_MIN = 90
# Automatic white balance: brightest 5% of pixels are taken as white.
WHITE_PERCENTILE = 95
MAX_AUTO_GAIN = 2.5
# Only correct strong casts. Skin, beige walls and studio backdrops make the brightest areas look
# a little warm even in well-lit photos; a white sock under warm room light looks far more orange.
MIN_CAST = 1.75
# When the brightest areas have the same colour as both the whole photo and its middle, one fabric
# fills the frame and they are just its lit side, not a white object under coloured light.
# Measured as the difference in chromaticity (r, g, b shares); 0.02 sits between a peach
# close-up (~0.007) and a warm-lit room with white socks and a shirt in it (~0.055).
SAME_SURFACE_CHROMA = 0.02
# Clusters with a hue within this many degrees of the garment's are its lit/shaded parts.
SAME_HUE_DEGREES = 25
NEUTRAL_CHROMA = 8
# A garment's colour is read from its better-lit pixels (shadows make every fabric look darker).
LIT_PERCENTILES = (65, 92)


def kmeans(points: np.ndarray, k: int, n_init: int = 3, iters: int = 40, seed: int = 0) -> tuple[np.ndarray, np.ndarray]:
    """k-means with k-means++ starts; returns (labels, centres) of the best of n_init runs.

    Plain NumPy, so the backend stays small enough for serverless hosting.
    """
    rng = np.random.default_rng(seed)
    best: tuple[float, np.ndarray, np.ndarray] | None = None
    for _ in range(n_init):
        centres = points[[rng.integers(len(points))]]
        for _ in range(1, k):
            d2 = ((points[:, None, :] - centres[None]) ** 2).sum(-1).min(1)
            centres = np.vstack([centres, points[rng.choice(len(points), p=d2 / d2.sum())]])
        for _ in range(iters):
            labels = ((points[:, None, :] - centres[None]) ** 2).sum(-1).argmin(1)
            new = np.array([points[labels == j].mean(0) if np.any(labels == j) else centres[j] for j in range(k)])
            if np.allclose(new, centres):
                break
            centres = new
        labels = ((points[:, None, :] - centres[None]) ** 2).sum(-1).argmin(1)
        inertia = float(((points - centres[labels]) ** 2).sum())
        if best is None or inertia < best[0]:
            best = (inertia, labels, centres)
    if best is None:
        raise ValueError("n_init must be at least 1")
    return best[1], best[2]


class ImageError(ValueError):
    """The photo could not be used; the message is safe to show the user."""


@dataclass
class Analysis:
    rgb: list[int]
    palette: list[dict]
    width: int
    height: int
    gain: list[float] | None


_SRGB = ImageCms.createProfile("sRGB")


def _to_srgb(img: Image.Image, icc: bytes) -> Image.Image:
    """Convert photos saved in another colour space (iPhones use Display P3) to sRGB.

    The book's colours are sRGB, so reading P3 numbers as sRGB would shift every colour,
    most of all reds and oranges.
    """
    try:
        src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
        return ImageCms.profileToProfile(img, src, _SRGB, outputMode="RGB")
    except (ImageCms.PyCMSError, OSError, ValueError):
        return img  # unreadable profile: treat the photo as sRGB, like browsers do


def load_image(data: bytes) -> np.ndarray:
    try:
        img = Image.open(io.BytesIO(data))
        icc = img.info.get("icc_profile")
        if img.width * img.height > MAX_PIXELS:
            raise ImageError("That photo is too large. Try one under 40 megapixels.")
        img.draft("RGB", (MAX_SIDE * 2, MAX_SIDE * 2))  # decode JPEGs at reduced size: faster, less memory
        img = ImageOps.exif_transpose(img)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise ImageError("That photo couldn't be opened. Try a JPG or PNG.") from exc
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
        img = Image.alpha_composite(bg, img)
    img = img.convert("RGB")
    img.thumbnail((MAX_SIDE, MAX_SIDE))
    if icc:
        img = _to_srgb(img, icc)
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


def auto_white_gain(px: np.ndarray) -> np.ndarray | None:
    """Correct a colour cast (warm room lights, cold daylight) using the brightest areas as white.

    Returns None when the photo already looks neutral, so well-lit photos are left alone.
    """
    h, w = px.shape[:2]
    centre = px[h // 4 : h - h // 4, w // 4 : w - w // 4].reshape(-1, 3)  # usually the garment
    flat = px.reshape(-1, 3)
    flat = flat[flat.max(axis=1) < 250]  # clipped highlights carry no colour information
    if len(flat) < 100:
        return None
    lum = flat @ np.array([0.299, 0.587, 0.114])
    bright = flat[lum >= np.percentile(lum, WHITE_PERCENTILE)].mean(axis=0)
    if bright.min() < WHITE_MIN:
        return None  # nothing light enough in the photo to trust as white
    gain = np.clip(bright.max() / bright, 1.0, MAX_AUTO_GAIN)
    if gain.max() <= MIN_CAST:
        return None
    share = lambda v: v / np.maximum(v.sum(axis=-1, keepdims=True), 1e-6)  # noqa: E731
    differs = lambda pixels: np.abs(share(bright) - np.median(share(pixels), axis=0)).sum()  # noqa: E731
    if max(differs(flat), differs(centre)) < SAME_SURFACE_CHROMA:
        return None
    return gain


def dominant_colour(px: np.ndarray) -> tuple[np.ndarray, list[dict]]:
    """Main colour of the garment.

    The whole photo is grouped into colours (k-means in Lab). A colour that covers much of the photo's
    edge is background (floor, wall, bed). Of the rest, the one that covers most of the middle wins.
    """
    h, w, _ = px.shape
    yy, xx = np.mgrid[0:h, 0:w]
    bw = max(1, int(min(h, w) * 0.05))
    on_border = (yy < bw) | (yy >= h - bw) | (xx < bw) | (xx >= w - bw)
    # Pixels near the centre count more: people frame the garment in the middle.
    dist = np.hypot((xx / w - 0.5) / 0.5, (yy / h - 0.5) / 0.5)
    weight = np.exp(-(dist**2) / (2 * CENTRE_SIGMA**2))

    flat, flat_border, flat_weight = px.reshape(-1, 3), on_border.ravel(), weight.ravel()
    rng = np.random.default_rng(0)
    idx = np.arange(len(flat))
    if len(idx) > SAMPLE_LIMIT:
        idx = rng.choice(len(idx), SAMPLE_LIMIT, replace=False)
    sample, s_border, s_weight = flat[idx], flat_border[idx], flat_weight[idx]

    k = min(CLUSTERS, len(np.unique(sample, axis=0)))
    labels, centres = kmeans(rgb_to_lab(sample), k)
    n_border = max(1, int(s_border.sum()))

    palette = []
    for i in range(k):
        mine = labels == i
        members = sample[mine]
        border_share = float(s_border[mine].sum() / n_border)
        palette.append(
            {
                "rgb": [int(round(v)) for v in np.median(members, axis=0)],
                "share": round(float(mine.mean()), 3),
                "background": border_share > BACKGROUND_BORDER_SHARE,
                "_score": float(s_weight[mine].sum()),
            }
        )
    candidates = [i for i, p in enumerate(palette) if not p["background"]] or list(range(k))
    best = max(candidates, key=lambda i: palette[i]["_score"])

    # Join the garment's lit and shaded parts: other clusters of the same hue (or, for a neutral
    # garment, other neutrals of similar lightness).
    def chroma(c):
        return float(np.hypot(c[1], c[2]))
    def hue(c):
        return float(np.degrees(np.arctan2(c[2], c[1])))
    same = [best]
    for i in candidates:
        if i == best:
            continue
        a, b = centres[best], centres[i]
        if chroma(a) > NEUTRAL_CHROMA and chroma(b) > NEUTRAL_CHROMA:
            diff = abs((hue(a) - hue(b) + 180) % 360 - 180)
            if diff < SAME_HUE_DEGREES:
                same.append(i)
        elif chroma(a) <= NEUTRAL_CHROMA and chroma(b) <= NEUTRAL_CHROMA and abs(a[0] - b[0]) < 20:
            same.append(i)

    garment_px = sample[np.isin(labels, same)]
    lum = garment_px @ np.array([0.299, 0.587, 0.114])
    lo, hi = np.percentile(lum, LIT_PERCENTILES)
    lit = garment_px[(lum >= lo) & (lum <= hi)]
    colour = np.median(lit if len(lit) else garment_px, axis=0)

    for i, p in enumerate(palette):
        p.pop("_score")
        p["garment"] = i in same
    palette.sort(key=lambda p: p["share"], reverse=True)
    return colour, palette


def analyse(
    data: bytes,
    x: float | None = None,
    y: float | None = None,
    white_x: float | None = None,
    white_y: float | None = None,
) -> Analysis:
    px = load_image(data)
    h, w, _ = px.shape
    if white_x is not None and white_y is not None:
        gain = white_gain(px, white_x, white_y)
    else:
        gain = auto_white_gain(px)
    if gain is not None:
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
