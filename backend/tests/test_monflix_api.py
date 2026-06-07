"""
Monflix Backend API tests — health, auth, TMDB proxy, catalog, watchlist, requests, admin.
"""
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://site-operationnel-2.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@monflix.com"
ADMIN_PASSWORD = "MonflixAdmin2026!"


# ─── Fixtures ──────────────────────────────────────────────────────
@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def admin_token(session):
    r = session.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=20)
    assert r.status_code == 200, f"Admin login failed: {r.status_code} {r.text}"
    data = r.json()
    assert "access_token" in data
    assert data["user"]["is_admin"] is True
    return data["access_token"]


@pytest.fixture(scope="session")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}


# ─── Health ─────────────────────────────────────────────────────────
class TestHealth:
    def test_root(self, session):
        r = session.get(f"{API}/", timeout=15)
        assert r.status_code == 200
        j = r.json()
        assert j.get("ok") is True
        assert j.get("name") == "Monflix API"
        assert j.get("version") == "1.0"

    def test_health(self, session):
        r = session.get(f"{API}/health", timeout=15)
        assert r.status_code == 200
        assert r.json().get("status") == "ok"


# ─── Auth ──────────────────────────────────────────────────────────
class TestAuth:
    def test_login_admin_success(self, session):
        r = session.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d["user"]["email"] == ADMIN_EMAIL
        assert d["user"]["is_admin"] is True
        assert isinstance(d["access_token"], str) and len(d["access_token"]) > 20

    def test_me_with_bearer(self, session, admin_token):
        r = session.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {admin_token}"}, timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d["email"] == ADMIN_EMAIL
        assert d["is_admin"] is True

    def test_login_wrong_password(self, session):
        r = session.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"}, timeout=15)
        assert r.status_code == 401
        assert "incorrect" in r.json().get("detail", "").lower()

    def test_register_empty_turnstile_rejected(self, session):
        r = session.post(
            f"{API}/auth/register",
            json={"username": f"TEST_{uuid.uuid4().hex[:6]}", "email": f"test_{uuid.uuid4().hex[:6]}@x.com",
                  "password": "pwd12345", "turnstile_token": ""},
            timeout=15,
        )
        assert r.status_code == 400
        assert "captcha" in r.json().get("detail", "").lower()

    def test_register_fake_turnstile_rejected(self, session):
        r = session.post(
            f"{API}/auth/register",
            json={"username": f"TEST_{uuid.uuid4().hex[:6]}", "email": f"test_{uuid.uuid4().hex[:6]}@x.com",
                  "password": "pwd12345", "turnstile_token": "fake-token-xyz"},
            timeout=15,
        )
        assert r.status_code == 400
        assert "captcha" in r.json().get("detail", "").lower()

    def test_logout(self, session):
        r = session.post(f"{API}/auth/logout", timeout=15)
        assert r.status_code == 200
        assert r.json().get("ok") is True

    def test_me_unauth(self, session):
        r = requests.get(f"{API}/auth/me", timeout=15)
        assert r.status_code == 401


# ─── TMDB proxy ────────────────────────────────────────────────────
class TestTMDB:
    def test_search(self, session):
        r = session.get(f"{API}/tmdb/search", params={"q": "batman"}, timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json().get("results"), list)
        assert len(r.json()["results"]) > 0

    def test_movie_details(self, session):
        r = session.get(f"{API}/tmdb/movie/550", timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert d.get("id") == 550
        assert "title" in d

    def test_tv_details(self, session):
        r = session.get(f"{API}/tmdb/tv/1399", timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert d.get("id") == 1399

    def test_trending(self, session):
        r = session.get(f"{API}/tmdb/trending", timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json().get("results"), list)

    def test_popular_movie(self, session):
        r = session.get(f"{API}/tmdb/popular", params={"type": "movie"}, timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json().get("results"), list)


# ─── Catalog ───────────────────────────────────────────────────────
class TestCatalog:
    def test_sections(self, session):
        # Wait briefly in case seed task still running
        for _ in range(6):
            r = session.get(f"{API}/catalog/sections", timeout=20)
            assert r.status_code == 200
            j = r.json()
            for k in ["featured", "trending", "movies_recent", "tv_recent", "anime_recent", "top_rated"]:
                assert k in j, f"Missing section {k}"
            if j["trending"] or j["movies_recent"]:
                break
            time.sleep(2)
        assert j["trending"] or j["movies_recent"], "Seed data appears empty"

    def test_list_filter_movie(self, session):
        r = session.get(f"{API}/catalog", params={"type": "movie", "limit": 20}, timeout=20)
        assert r.status_code == 200
        j = r.json()
        assert "items" in j
        for item in j["items"]:
            assert item["media_type"] == "movie"

    def test_search_query(self, session):
        # get a title from seed first
        r0 = session.get(f"{API}/catalog", params={"limit": 5}, timeout=20)
        items = r0.json().get("items", [])
        if not items:
            pytest.skip("No catalog items to query against")
        title = items[0]["title"][:4]
        r = session.get(f"{API}/catalog", params={"q": title}, timeout=20)
        assert r.status_code == 200

    def test_get_detail_increments_views(self, session):
        r0 = session.get(f"{API}/catalog", params={"limit": 1}, timeout=20)
        items = r0.json().get("items", [])
        if not items:
            pytest.skip("No catalog items")
        mid = items[0]["id"]
        r = session.get(f"{API}/catalog/{mid}", timeout=15)
        assert r.status_code == 200
        first = r.json()
        assert first["id"] == mid
        # Fetch again — second call should show incremented views (response uses pre-increment value)
        r2 = session.get(f"{API}/catalog/{mid}", timeout=15)
        assert r2.json().get("views", 0) > first.get("views", 0)

    def test_create_requires_admin(self, session):
        r = requests.post(f"{API}/catalog", json={"media_type": "movie", "title": "TEST_unauth"}, timeout=15)
        assert r.status_code in (401, 403)

    def test_admin_create_update_delete(self, session, admin_headers):
        payload = {
            "media_type": "movie",
            "title": f"TEST_Movie_{uuid.uuid4().hex[:6]}",
            "overview": "Test overview",
            "is_featured": False,
            "genres": ["Test"],
        }
        r = requests.post(f"{API}/catalog", json=payload, headers=admin_headers, timeout=15)
        assert r.status_code == 200, r.text
        created = r.json()
        assert created["title"] == payload["title"]
        assert "id" in created
        mid = created["id"]

        # GET verify persistence
        rg = session.get(f"{API}/catalog/{mid}", timeout=15)
        assert rg.status_code == 200
        assert rg.json()["title"] == payload["title"]

        # UPDATE
        new_title = payload["title"] + "_upd"
        ru = requests.put(f"{API}/catalog/{mid}",
                          json={"media_type": "movie", "title": new_title},
                          headers=admin_headers, timeout=15)
        assert ru.status_code == 200
        assert ru.json()["title"] == new_title

        # GET verify update
        rg2 = session.get(f"{API}/catalog/{mid}", timeout=15)
        assert rg2.json()["title"] == new_title

        # DELETE
        rd = requests.delete(f"{API}/catalog/{mid}", headers=admin_headers, timeout=15)
        assert rd.status_code == 200

        # Confirm 404 after delete
        rg3 = session.get(f"{API}/catalog/{mid}", timeout=15)
        assert rg3.status_code == 404


# ─── Watchlist ─────────────────────────────────────────────────────
class TestWatchlist:
    def test_unauth(self):
        r = requests.get(f"{API}/watchlist", timeout=15)
        assert r.status_code == 401

    def test_add_get_remove(self, session, admin_headers):
        # pick a media id
        r0 = session.get(f"{API}/catalog", params={"limit": 1}, timeout=15)
        items = r0.json().get("items", [])
        if not items:
            pytest.skip("No catalog items")
        mid = items[0]["id"]

        ra = requests.post(f"{API}/watchlist", json={"media_id": mid}, headers=admin_headers, timeout=15)
        assert ra.status_code == 200

        rg = requests.get(f"{API}/watchlist", headers=admin_headers, timeout=15)
        assert rg.status_code == 200
        ids = [it["id"] for it in rg.json().get("items", [])]
        assert mid in ids

        rd = requests.delete(f"{API}/watchlist/{mid}", headers=admin_headers, timeout=15)
        assert rd.status_code == 200

        rg2 = requests.get(f"{API}/watchlist", headers=admin_headers, timeout=15)
        ids2 = [it["id"] for it in rg2.json().get("items", [])]
        assert mid not in ids2


# ─── Requests (content requests) ───────────────────────────────────
class TestRequests:
    def test_create_and_list(self, admin_headers):
        payload = {"title": f"TEST_Req_{uuid.uuid4().hex[:6]}", "media_type": "movie", "year": 2024}
        rc = requests.post(f"{API}/requests", json=payload, headers=admin_headers, timeout=15)
        assert rc.status_code == 200
        assert rc.json().get("status") == "pending"

        rl = requests.get(f"{API}/requests", headers=admin_headers, timeout=15)
        assert rl.status_code == 200
        titles = [r["title"] for r in rl.json().get("items", [])]
        assert payload["title"] in titles

    def test_list_requires_admin(self):
        r = requests.get(f"{API}/requests", timeout=15)
        assert r.status_code == 401


# ─── Admin ─────────────────────────────────────────────────────────
class TestAdmin:
    def test_stats(self, admin_headers):
        r = requests.get(f"{API}/admin/stats", headers=admin_headers, timeout=15)
        assert r.status_code == 200
        s = r.json()
        for k in ["users", "catalog", "movies", "tv", "anime", "requests", "pending_requests"]:
            assert k in s
            assert isinstance(s[k], int)

    def test_users(self, admin_headers):
        r = requests.get(f"{API}/admin/users", headers=admin_headers, timeout=15)
        assert r.status_code == 200
        items = r.json().get("items", [])
        assert any(u["email"] == ADMIN_EMAIL for u in items)
        for u in items:
            assert "password_hash" not in u

    def test_stats_requires_admin(self):
        r = requests.get(f"{API}/admin/stats", timeout=15)
        assert r.status_code == 401
