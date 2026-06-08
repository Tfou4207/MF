"""
Iter 7 backend tests:
- Live endpoints: adult/18+ content filtering (daddy, channels, sports, football, bosstv)
- Random pick endpoint: /api/random untyped + ?type=movie + ?type=tv
- Chat global room: GET history, POST with rate-limit, DELETE admin-only
"""
import os
import time
import re
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
ADMIN_EMAIL = "admin@monflix.com"
ADMIN_PASSWORD = "MonflixAdmin2026!"

ADULT_KEYS = ("xxx", "adult", "18+", "18 +", "porn", "erotic", "sex")


def _has_adult(text):
    if not text:
        return False
    t = str(text).lower()
    return any(k in t for k in ADULT_KEYS)


# ─────── ADULT FILTER ───────
class TestLiveAdultFilter:
    def test_daddy_no_adult(self):
        r = requests.get(f"{BASE_URL}/api/live/daddy", timeout=30)
        assert r.status_code == 200
        data = r.json()
        cats = data.get("categories") or []
        for c in cats:
            assert not _has_adult(c), f"adult category leaked: {c}"
        chans = data.get("channels") or []
        for ch in chans:
            assert not _has_adult(ch.get("category")), f"adult channel category: {ch}"
            for x in (ch.get("categories") or []):
                assert not _has_adult(x), f"adult in categories[]: {ch}"
            assert not _has_adult(ch.get("name")), f"adult channel name: {ch}"
        # total count consistency (if present)
        if "total" in data:
            assert data["total"] == len(chans), f"total {data['total']} != len(channels) {len(chans)}"

    def test_channels_no_adult(self):
        r = requests.get(f"{BASE_URL}/api/live/channels", timeout=30)
        assert r.status_code == 200
        data = r.json()
        chans = data.get("channels") or data.get("items") or []
        for ch in chans:
            assert not _has_adult(ch.get("category"))
            assert not _has_adult(ch.get("name"))
            for x in (ch.get("categories") or []):
                assert not _has_adult(x)

    def test_sports_no_adult(self):
        r = requests.get(f"{BASE_URL}/api/live/sports", timeout=30)
        assert r.status_code == 200
        data = r.json()
        events = data.get("events") or data.get("matches") or []
        for e in events:
            assert not _has_adult(e.get("sport"))
            assert not _has_adult(e.get("title"))

    def test_football_no_adult(self):
        r = requests.get(f"{BASE_URL}/api/live/football", timeout=30)
        assert r.status_code == 200
        data = r.json()
        matches = data.get("matches") or data.get("events") or []
        for m in matches:
            assert not _has_adult(m.get("league"))
            assert not _has_adult(m.get("title"))

    def test_bosstv_no_adult(self):
        r = requests.get(f"{BASE_URL}/api/live/bosstv", timeout=30)
        assert r.status_code == 200
        data = r.json()
        chans = data.get("channels") or data.get("items") or []
        for ch in chans:
            assert not _has_adult(ch.get("category"))
            assert not _has_adult(ch.get("name"))


# ─────── RANDOM ───────
class TestRandomPick:
    LINK_RE = re.compile(r"^/tmdb/(movie|tv)/\d+$")

    def test_random_basic(self):
        r = requests.get(f"{BASE_URL}/api/random", timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert "id" in d and "media_type" in d and "title" in d and "link" in d
        assert d["media_type"] in ("movie", "tv")
        assert self.LINK_RE.match(d["link"]), f"bad link: {d['link']}"

    def test_random_variety(self):
        # 5 calls — expect at least 2 distinct ids (random)
        ids = set()
        for _ in range(5):
            r = requests.get(f"{BASE_URL}/api/random", timeout=30)
            assert r.status_code == 200
            ids.add(r.json().get("id"))
        assert len(ids) >= 2, f"random not varied: {ids}"

    def test_random_movie(self):
        r = requests.get(f"{BASE_URL}/api/random", params={"type": "movie"}, timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["media_type"] == "movie"
        assert d["link"].startswith("/tmdb/movie/")

    def test_random_tv(self):
        r = requests.get(f"{BASE_URL}/api/random", params={"type": "tv"}, timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["media_type"] == "tv"
        assert d["link"].startswith("/tmdb/tv/")


# ─────── CHAT ───────
@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{BASE_URL}/api/auth/login",
                      json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=15)
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text}"
    return r.json().get("access_token")


@pytest.fixture(scope="module")
def user_token():
    # Try registering a chat test user; if exists, login.
    import uuid
    email = f"chat_user_{uuid.uuid4().hex[:6]}@test.com"
    pwd = "TestChat2026!"
    username = f"chat{uuid.uuid4().hex[:6]}"
    r = requests.post(f"{BASE_URL}/api/auth/register",
                      json={"username": username, "email": email, "password": pwd,
                            "turnstile_token": "test"}, timeout=15)
    if r.status_code in (200, 201):
        return r.json().get("access_token")
    # Fallback: try a known non-admin if turnstile blocks
    pytest.skip(f"could not register chat user: {r.status_code} {r.text[:120]}")


class TestChat:
    def test_chat_history_shape(self):
        r = requests.get(f"{BASE_URL}/api/chat", timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert "items" in d and isinstance(d["items"], list)

    def test_chat_post_requires_auth(self):
        r = requests.post(f"{BASE_URL}/api/chat", json={"message": "anon"}, timeout=15)
        assert r.status_code in (401, 403)

    def test_chat_post_and_rate_limit(self, admin_token):
        h = {"Authorization": f"Bearer {admin_token}"}
        # Wait to clear any previous rate limit
        time.sleep(2.5)
        msg = f"hello-iter7-{int(time.time())}"
        r = requests.post(f"{BASE_URL}/api/chat", headers=h, json={"message": msg}, timeout=15)
        assert r.status_code == 200, r.text
        # Confirm via GET
        time.sleep(0.5)
        h_get = requests.get(f"{BASE_URL}/api/chat", timeout=15)
        items = h_get.json()["items"]
        latest = items[-1] if items else {}
        assert latest.get("message") == msg
        assert latest.get("username")
        assert latest.get("at")
        # Rate limit: post again immediately
        r2 = requests.post(f"{BASE_URL}/api/chat", headers=h, json={"message": "spam"}, timeout=15)
        assert r2.status_code == 429, f"expected 429 got {r2.status_code}: {r2.text}"

    def test_chat_admin_delete(self, admin_token):
        h = {"Authorization": f"Bearer {admin_token}"}
        time.sleep(2.5)
        # create
        msg = f"to-delete-{int(time.time())}"
        rp = requests.post(f"{BASE_URL}/api/chat", headers=h, json={"message": msg}, timeout=15)
        assert rp.status_code == 200, rp.text
        # find id
        time.sleep(0.3)
        g = requests.get(f"{BASE_URL}/api/chat", timeout=15).json()["items"]
        target = next((x for x in g if x.get("message") == msg), None)
        assert target, "posted msg not found"
        mid = target["id"]
        # delete as admin
        rd = requests.delete(f"{BASE_URL}/api/chat/{mid}", headers=h, timeout=15)
        assert rd.status_code == 200
        # verify gone
        g2 = requests.get(f"{BASE_URL}/api/chat", timeout=15).json()["items"]
        assert all(x["id"] != mid for x in g2)

    def test_chat_delete_non_admin_forbidden(self, user_token):
        h = {"Authorization": f"Bearer {user_token}"}
        # use a likely-existing or fake ObjectId — must 403 before any lookup
        r = requests.delete(f"{BASE_URL}/api/chat/507f1f77bcf86cd799439011", headers=h, timeout=15)
        assert r.status_code == 403, f"expected 403 got {r.status_code}: {r.text}"
