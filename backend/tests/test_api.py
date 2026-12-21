import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.colors import get_book
from app.main import app

client = TestClient(app)


def photo(garment=(30, 60, 140), background=(245, 245, 240), size=(400, 500)) -> bytes:
    """A plain background with a block of 'clothing' in the middle."""
    img = Image.new("RGB", size, background)
    w, h = size
    img.paste(Image.new("RGB", (w // 2, h // 2), garment), (w // 4, h // 4))
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=95)
    return buf.getvalue()


def upload(data: bytes, **form):
    return client.post("/api/analyze", files={"file": ("p.jpg", data, "image/jpeg")}, data=form)


def test_health():
    assert client.get("/api/health").json() == {"status": "ok"}


def test_colour_list():
    colours = client.get("/api/colors").json()
    assert len(colours) == 159
    assert colours[0]["name"] == "Hermosa Pink"
    assert colours[0]["hex"] == "#f9c1ce"


@pytest.mark.parametrize(
    "query,expected",
    [("Black", "Black"), ("navy", "Dark Tyrian Blue"), ("#000000", "Black"), ("dark red", None)],
)
def test_search(query, expected):
    r = client.get("/api/colors/search", params={"q": query})
    assert r.status_code == 200
    body = r.json()
    if expected:
        assert body["color"]["name"] == expected
    assert body["combinations"]


def test_search_unknown():
    assert client.get("/api/colors/search", params={"q": "zzzz"}).status_code == 404


def test_analyze_ignores_background():
    body = upload(photo()).json()
    r, g, b = body["rgb"]
    assert b > r and b > g, body["rgb"]
    assert any(p["background"] for p in body["palette"]) or len(body["palette"]) <= 2
    assert body["main"]["name"]
    assert body["combinations"]


def test_analyze_point():
    # The corner is background, so tapping there should give the background colour.
    body = upload(photo(), x="0.02", y="0.02").json()
    assert min(body["rgb"]) > 220


def test_white_balance():
    # A yellow cast: tapping the 'white' background should correct it.
    data = photo(garment=(200, 200, 200), background=(240, 230, 170))
    body = upload(data, white_x="0.02", white_y="0.02").json()
    assert body["gain"][2] > 1.2


def test_white_balance_too_dark():
    r = upload(photo(background=(20, 20, 20)), white_x="0.02", white_y="0.02")
    assert r.status_code == 422


def test_bad_image():
    r = client.post("/api/analyze", files={"file": ("p.jpg", b"not an image", "image/jpeg")})
    assert r.status_code == 422


def test_match_pairs_and_outfits():
    book = get_book()
    a = book.colors[0]
    partner = book.combinations_for(a)[0]["colors"][0]
    items = [
        {"id": "t", "type": "Top", "rgb": list(a.rgb)},
        {"id": "b", "type": "Bottom", "rgb": partner["rgb"]},
    ]
    body = client.post("/api/match", json={"items": items}).json()
    (pair,) = body["pairs"]
    assert (pair["a"], pair["b"], pair["status"]) == ("t", "b", "match")
    assert book.combinations_for(a)[0]["id"] in pair["combinations"]
    assert body["outfits"] == [{"top": "t", "bottom": "b", "shoes": None}]
    combo_id = str(book.combinations_for(a)[0]["id"])
    assert "b" in body["from_photos"]["t"][combo_id]


def test_book_has_all_348_combinations():
    book = get_book()
    assert len(book.colors) == 159
    assert set(book.by_combination) == set(range(1, 349))


def test_auto_white_balance_warm_light():
    # Light-blue jeans and a white sock under warm room light, on an orange wooden floor.
    warm = np.array([1.0, 0.8, 0.55])
    img = np.full((500, 400, 3), np.array([235, 170, 110]) * 1.0)  # floor
    img[100:420, 120:280] = np.array([150, 175, 205]) * warm  # jeans
    img[420:470, 140:260] = np.array([245, 245, 245]) * warm  # sock
    buf = io.BytesIO()
    Image.fromarray(img.astype("uint8")).save(buf, "PNG")
    body = upload(buf.getvalue()).json()
    r, g, b = body["rgb"]
    assert body["gain"] is not None
    assert b > r, body
    assert "Blue" in body["main"]["name"] or "Glaucous" in body["main"]["name"], body["main"]["name"]


def test_neutral_photo_not_rebalanced():
    assert upload(photo()).json()["gain"] is None


def test_matching_is_book_only_for_neutrals():
    """Black matches only what the book pairs it with: no 'neutrals go with anything' rule."""
    book = get_book()
    black = next(c for c in book.colors if c.name == "Black")
    black_combos = set(black.combinations)
    stranger = next(
        c for c in book.colors
        if c.id != black.id and not black_combos & set(c.combinations)
        and not any(set(o.combinations) & set(c.combinations) for o in book.describe(black.rgb)["close"])
    )
    items = [
        {"id": "t", "type": "Top", "rgb": list(stranger.rgb)},
        {"id": "b", "type": "Bottom", "rgb": list(black.rgb)},
    ]
    body = client.post("/api/match", json={"items": items}).json()
    assert body["pairs"] == [
        {"a": "t", "b": "b", "status": "no_match", "same_colour": False, "combinations": []}
    ]
    assert body["outfits"] == []


def test_decompression_bomb_rejected():
    # A tiny PNG whose header claims a huge image.
    buf = io.BytesIO()
    Image.new("L", (9000, 9000)).save(buf, "PNG")
    r = client.post("/api/analyze", files={"file": ("big.png", buf.getvalue(), "image/png")})
    assert r.status_code == 422


def test_match_limits():
    too_many = [{"id": str(i), "type": "Top", "rgb": [1, 2, 3]} for i in range(101)]
    assert client.post("/api/match", json={"items": too_many}).status_code == 422
    bad_rgb = [{"id": "a", "type": "Top", "rgb": [300, 0, 0]}]
    assert client.post("/api/match", json={"items": bad_rgb}).status_code == 422
    assert client.get("/api/colors/search", params={"q": "x" * 101}).status_code == 422


def test_match_returns_every_pair():
    items = [{"id": str(i), "type": "Top", "rgb": [10 * i, 50, 90]} for i in range(4)]
    body = client.post("/api/match", json={"items": items}).json()
    assert len(body["pairs"]) == 6
