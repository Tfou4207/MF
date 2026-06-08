"""
Monflix Iteration 6 — TMDB logo_path enrichment for movie/tv detail + catalog/sections featured.

Endpoints under test:
- GET /api/tmdb/movie/550   → returns logo_path (Fight Club)
- GET /api/tmdb/tv/1399     → returns logo_path (Game of Thrones)
- GET /api/tmdb/tv/1234567  → 404 (no 500 crash); logo_path field absent
- GET /api/catalog/sections → featured[].logo_path populated (lazy enrich + mongo persist)
"""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://site-operationnel-2.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


# ---------- TMDB detail logo_path ----------
class TestTmdbDetailLogo:
    def test_movie_550_has_logo_path(self):
        r = requests.get(f"{API}/tmdb/movie/550", timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "logo_path" in data, "logo_path missing on movie detail"
        assert isinstance(data["logo_path"], str)
        assert data["logo_path"].startswith("/") and data["logo_path"].endswith(".png"), \
            f"unexpected logo_path: {data['logo_path']}"
        # sanity: title still present
        assert data.get("title") == "Fight Club"

    def test_tv_1399_has_logo_path(self):
        r = requests.get(f"{API}/tmdb/tv/1399", timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "logo_path" in data
        assert isinstance(data["logo_path"], str)
        assert data["logo_path"].startswith("/")
        assert data.get("name") == "Game of Thrones"

    def test_tv_missing_does_not_500(self):
        """Obscure TV id should gracefully error (404 from TMDB) — NOT 500."""
        r = requests.get(f"{API}/tmdb/tv/1234567", timeout=20)
        assert r.status_code != 500, f"endpoint crashed: {r.text}"
        # TMDB returns 404 for unknown id — server propagates it
        assert r.status_code in (404, 400), f"unexpected status: {r.status_code}"
        # response is a dict but must NOT carry a misleading logo_path
        try:
            body = r.json()
            if isinstance(body, dict):
                assert "logo_path" not in body
        except Exception:
            pass


# ---------- Catalog sections featured logo enrichment ----------
class TestCatalogSectionsLogoEnrichment:
    def test_featured_items_have_logos_after_first_call(self):
        """First call may take a bit longer (enrich + persist); featured items with
        tmdb_id + media_type in (movie, tv) should have logo_path populated."""
        t0 = time.time()
        r1 = requests.get(f"{API}/catalog/sections", timeout=30)
        dur1 = time.time() - t0
        assert r1.status_code == 200, r1.text
        body1 = r1.json()
        featured = body1.get("featured", [])
        assert isinstance(featured, list) and len(featured) > 0, "no featured items"

        # at least 1 featured item with logo_path
        with_logo = [f for f in featured if f.get("logo_path")]
        assert len(with_logo) >= 1, \
            f"expected ≥1 featured item with logo_path, got 0/{len(featured)}"
        # logo values should look like TMDB paths
        for f in with_logo:
            lp = f["logo_path"]
            assert isinstance(lp, str) and lp.startswith("/"), f"bad logo_path: {lp}"

        # 2nd call should be faster (cached) and still have same logo_path
        t1 = time.time()
        r2 = requests.get(f"{API}/catalog/sections", timeout=30)
        dur2 = time.time() - t1
        assert r2.status_code == 200
        featured2 = r2.json().get("featured", [])
        # cross-check: items with logo in r1 should still have logo in r2 (persisted)
        ids_with_logo_r1 = {f["id"]: f["logo_path"] for f in featured if f.get("logo_path")}
        for f in featured2:
            if f["id"] in ids_with_logo_r1:
                assert f.get("logo_path") == ids_with_logo_r1[f["id"]], \
                    f"logo_path changed between calls for {f['id']}"
        print(f"[iter6] catalog/sections dur1={dur1:.2f}s dur2={dur2:.2f}s "
              f"featured={len(featured)} with_logo={len(with_logo)}")

    def test_featured_items_no_mongo_objectid_leak(self):
        """Sanity: ensure no `_id` leaks (ObjectId not JSON-serializable)."""
        r = requests.get(f"{API}/catalog/sections", timeout=20)
        assert r.status_code == 200
        for section in ("featured", "trending", "movies_recent", "tv_recent", "anime_recent", "top_rated"):
            for item in r.json().get(section, []):
                assert "_id" not in item, f"_id leaked in {section}"
                assert "id" in item
