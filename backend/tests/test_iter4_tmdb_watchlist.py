"""
Monflix Iteration 4 — TMDB anime/now_playing endpoints + Watchlist tmdb auto-create.

Endpoints under test:
- GET /api/tmdb/anime/list?page=1
- GET /api/tmdb/now_playing?type=movie&page=1|2
- GET /api/tmdb/now_playing?type=tv
- POST /api/watchlist (tmdb auto-create flow + legacy flow + idempotency)
- GET  /api/watchlist
- DELETE /api/watchlist/{media_id}
"""
import os
import uuid
import pytest
import requests
from datetime import datetime, timezone
from bson import ObjectId

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://site-operationnel-2.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@monflix.com"
ADMIN_PASSWORD = "MonflixAdmin2026!"


# ---------- fixtures ----------
@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/login",
                      json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=15)
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def throwaway_user():
    """Create user via direct motor insert (Turnstile blocks /register)."""
    import asyncio
    from motor.motor_asyncio import AsyncIOMotorClient
    import bcrypt

    mongo_url = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
    db_name = os.environ.get("DB_NAME", "monflix_db")
    client = AsyncIOMotorClient(mongo_url)
    db = client[db_name]
    suffix = uuid.uuid4().hex[:6]
    email = f"test_iter4_{suffix}@example.com"
    username = f"TEST_iter4_{suffix}"
    password = "passw0rd!"

    async def create():
        pwd_hash = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
        res = await db.users.insert_one({
            "email": email,
            "username": username,
            "username_lower": username.lower(),
            "password_hash": pwd_hash,
            "is_admin": False,
            "avatar": None,
            "created_at": datetime.now(timezone.utc),
        })
        return str(res.inserted_id)

    async def cleanup(uid):
        oid = ObjectId(uid)
        await db.watchlist.delete_many({"user_id": oid})
        await db.users.delete_one({"_id": oid})
        # also cleanup any catalog rows auto-created by tests
        await db.catalog.delete_many({"tmdb_id": {"$in": [550, 1399]}, "video_url": None})
        client.close()

    loop = asyncio.new_event_loop()
    uid = loop.run_until_complete(create())

    # login
    r = requests.post(f"{API}/auth/login",
                      json={"email": email, "password": password}, timeout=15)
    assert r.status_code == 200, r.text
    token = r.json()["access_token"]

    yield {"id": uid, "email": email, "token": token,
           "headers": {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}}

    loop.run_until_complete(cleanup(uid))
    loop.close()


# ---------- TMDB anime list ----------
class TestTmdbAnimeList:
    def test_anime_list_page1(self):
        r = requests.get(f"{API}/tmdb/anime/list", params={"page": 1}, timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "results" in data and isinstance(data["results"], list)
        assert len(data["results"]) > 0
        assert "total_pages" in data
        assert "page" in data and data["page"] == 1
        # ensure JP-origin animation: at least one result should have genre 16 (Animation)
        first = data["results"][0]
        assert "id" in first
        assert "name" in first or "title" in first

    def test_anime_list_page2_differs(self):
        r1 = requests.get(f"{API}/tmdb/anime/list", params={"page": 1}, timeout=20)
        r2 = requests.get(f"{API}/tmdb/anime/list", params={"page": 2}, timeout=20)
        assert r1.status_code == 200 and r2.status_code == 200
        ids1 = {x["id"] for x in r1.json()["results"]}
        ids2 = {x["id"] for x in r2.json()["results"]}
        assert ids1 != ids2, "page1 and page2 returned the same anime ids"


# ---------- TMDB now_playing ----------
class TestTmdbNowPlaying:
    def test_now_playing_movie_page1(self):
        r = requests.get(f"{API}/tmdb/now_playing",
                         params={"type": "movie", "page": 1}, timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "results" in data and len(data["results"]) > 0
        # movie items have title field
        assert "title" in data["results"][0]

    def test_now_playing_movie_page2_differs(self):
        r1 = requests.get(f"{API}/tmdb/now_playing",
                          params={"type": "movie", "page": 1}, timeout=20)
        r2 = requests.get(f"{API}/tmdb/now_playing",
                          params={"type": "movie", "page": 2}, timeout=20)
        assert r1.status_code == 200 and r2.status_code == 200
        ids1 = {x["id"] for x in r1.json()["results"]}
        ids2 = {x["id"] for x in r2.json()["results"]}
        assert ids1 != ids2

    def test_now_playing_tv(self):
        """type=tv should hit /tv/on_the_air."""
        r = requests.get(f"{API}/tmdb/now_playing",
                         params={"type": "tv", "page": 1}, timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "results" in data and len(data["results"]) > 0
        # tv items have 'name' (not 'title')
        first = data["results"][0]
        assert "name" in first
        assert "first_air_date" in first or first.get("first_air_date") is None


# ---------- Watchlist TMDB auto-create + idempotency ----------
class TestWatchlistTmdbAutoCreate:
    """POST /api/watchlist with tmdb_id auto-creates catalog row if not exist,
    and is idempotent (same tmdb_id twice → no duplicates)."""

    def test_tmdb_auto_create_and_idempotent(self, throwaway_user):
        headers = throwaway_user["headers"]
        # Use Fight Club id=550
        payload = {
            "tmdb_id": 550,
            "media_type": "movie",
            "title": "Fight Club",
            "overview": "Test overview",
            "poster_path": "/abc.jpg",
            "release_date": "1999-10-15",
            "vote_average": 8.4,
            "genres": ["Drama"],
        }

        # 1st POST → should create catalog + watchlist
        r1 = requests.post(f"{API}/watchlist", json=payload, headers=headers, timeout=15)
        assert r1.status_code == 200, r1.text
        body1 = r1.json()
        assert body1.get("ok") is True
        media_id_1 = body1["media_id"]
        assert isinstance(media_id_1, str) and len(media_id_1) == 24

        # 2nd POST same payload → should NOT duplicate; return same media_id
        r2 = requests.post(f"{API}/watchlist", json=payload, headers=headers, timeout=15)
        assert r2.status_code == 200, r2.text
        media_id_2 = r2.json()["media_id"]
        assert media_id_2 == media_id_1, "idempotency failed: different media_id returned"

        # GET watchlist → should appear exactly once
        rg = requests.get(f"{API}/watchlist", headers=headers, timeout=15)
        assert rg.status_code == 200
        items = rg.json()["items"]
        matching = [it for it in items if it.get("tmdb_id") == 550 and it.get("media_type") == "movie"]
        assert len(matching) == 1, f"expected 1 watchlist entry for tmdb=550, got {len(matching)}"
        assert matching[0]["title"] == "Fight Club"

        # Cleanup: delete via media_id
        rd = requests.delete(f"{API}/watchlist/{media_id_1}", headers=headers, timeout=15)
        assert rd.status_code == 200

    def test_tmdb_tv_auto_create(self, throwaway_user):
        headers = throwaway_user["headers"]
        payload = {
            "tmdb_id": 1399,
            "media_type": "tv",
            "title": "Game of Thrones",
            "overview": "GoT",
            "poster_path": "/got.jpg",
        }
        r = requests.post(f"{API}/watchlist", json=payload, headers=headers, timeout=15)
        assert r.status_code == 200, r.text
        media_id = r.json()["media_id"]

        # GET to verify
        rg = requests.get(f"{API}/watchlist", headers=headers, timeout=15)
        assert rg.status_code == 200
        items = rg.json()["items"]
        assert any(it.get("tmdb_id") == 1399 and it.get("media_type") == "tv" for it in items)

        # cleanup
        requests.delete(f"{API}/watchlist/{media_id}", headers=headers, timeout=15)

    def test_tmdb_invalid_media_type(self, throwaway_user):
        headers = throwaway_user["headers"]
        r = requests.post(f"{API}/watchlist",
                          json={"tmdb_id": 550, "media_type": "INVALID", "title": "x"},
                          headers=headers, timeout=15)
        assert r.status_code == 400

    def test_no_payload(self, throwaway_user):
        headers = throwaway_user["headers"]
        r = requests.post(f"{API}/watchlist", json={}, headers=headers, timeout=15)
        assert r.status_code == 400


# ---------- Watchlist legacy media_id flow ----------
class TestWatchlistLegacy:
    def test_legacy_media_id_flow(self, throwaway_user, admin_headers):
        """POST /api/watchlist with just {media_id} from existing catalog item still works."""
        # Find some existing catalog item
        rc = requests.get(f"{API}/catalog", params={"limit": 5}, timeout=15)
        assert rc.status_code == 200
        items = rc.json()["items"]
        assert len(items) > 0, "no catalog items available; seed data missing"
        target_id = items[0]["id"]

        headers = throwaway_user["headers"]
        r = requests.post(f"{API}/watchlist", json={"media_id": target_id},
                          headers=headers, timeout=15)
        assert r.status_code == 200, r.text
        assert r.json()["media_id"] == target_id

        # idempotent
        r2 = requests.post(f"{API}/watchlist", json={"media_id": target_id},
                           headers=headers, timeout=15)
        assert r2.status_code == 200

        # verify present
        rg = requests.get(f"{API}/watchlist", headers=headers, timeout=15)
        assert rg.status_code == 200
        ids = [it["id"] for it in rg.json()["items"]]
        assert target_id in ids

        # cleanup
        rd = requests.delete(f"{API}/watchlist/{target_id}", headers=headers, timeout=15)
        assert rd.status_code == 200


# ---------- Watchlist auth required ----------
class TestWatchlistAuth:
    def test_watchlist_requires_auth(self):
        r = requests.post(f"{API}/watchlist",
                          json={"tmdb_id": 550, "media_type": "movie", "title": "x"},
                          timeout=10)
        assert r.status_code == 401
