import io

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
    assert body["pairs"] == [{"a": "t", "b": "b", "status": "match"}]
    assert body["outfits"] == [{"top": "t", "bottom": "b", "shoes": None}]
    combo_id = str(book.combinations_for(a)[0]["id"])
    assert "b" in body["from_photos"]["t"][combo_id]


def test_book_has_all_348_combinations():
    book = get_book()
    assert len(book.colors) == 159
    assert set(book.by_combination) == set(range(1, 349))
