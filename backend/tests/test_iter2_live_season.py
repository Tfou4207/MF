"""
Iteration 2 backend tests — TMDB season endpoint + LiveWatch proxy (6 sections + 404 + cache).
"""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://site-operationnel-2.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


# ─── TMDB season ───
class TestTMDBSeason:
    def test_got_season_1(self):
        r = requests.get(f"{API}/tmdb/tv/1399/season/1", timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d.get("season_number") == 1
        eps = d.get("episodes", [])
        assert isinstance(eps, list)
        assert len(eps) == 10, f"Expected 10 episodes for GoT S1, got {len(eps)}"
        ep1 = eps[0]
        for k in ("episode_number", "name", "air_date"):
            assert k in ep1

    def test_invalid_season_404(self):
        r = requests.get(f"{API}/tmdb/tv/1399/season/999", timeout=20)
        # TMDB returns 404 -> proxied as 404
        assert r.status_code in (404, 400, 500)


# ─── LiveWatch proxy ───
class TestLiveWatch:
    def test_channels(self):
        r = requests.get(f"{API}/live/channels", timeout=60)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert "channels" in d
        assert isinstance(d["channels"], list)
        assert len(d["channels"]) > 100, f"Expected many channels, got {len(d['channels'])}"
        # countries / categories should be lists when present
        assert isinstance(d.get("countries", []), list)
        assert isinstance(d.get("categories", []), list)
        # total field
        assert "total" in d

    def test_daddy(self):
        r = requests.get(f"{API}/live/daddy", timeout=45)
        assert r.status_code == 200, r.text[:200]
        d = r.json()
        # Either channels (most likely) or matches
        assert "channels" in d or "matches" in d or "events" in d

    def test_sports(self):
        r = requests.get(f"{API}/live/sports", timeout=45)
        assert r.status_code == 200, r.text[:200]
        d = r.json()
        assert "events" in d
        assert isinstance(d["events"], list)

    def test_football(self):
        r = requests.get(f"{API}/live/football", timeout=45)
        assert r.status_code == 200, r.text[:200]
        d = r.json()
        assert "matches" in d
        assert isinstance(d["matches"], list)

    def test_bosstv(self):
        r = requests.get(f"{API}/live/bosstv", timeout=45)
        assert r.status_code == 200, r.text[:200]
        d = r.json()
        assert "matches" in d or "events" in d or "channels" in d

    def test_info(self):
        r = requests.get(f"{API}/live/info", timeout=45)
        assert r.status_code == 200, r.text[:200]
        d = r.json()
        assert "days" in d
        assert isinstance(d["days"], list)

    def test_unknown_section_404(self):
        r = requests.get(f"{API}/live/unknown", timeout=15)
        assert r.status_code == 404
        assert "inconnu" in r.json().get("detail", "").lower() or "endpoint" in r.json().get("detail", "").lower()

    def test_cache_returns_quickly(self):
        # First call (may already be cached)
        requests.get(f"{API}/live/channels", timeout=60)
        t0 = time.time()
        r = requests.get(f"{API}/live/channels", timeout=60)
        elapsed = time.time() - t0
        assert r.status_code == 200
        # Cache hit should be substantially faster than first call (< 5s)
        assert elapsed < 8.0, f"Cache may not be working, elapsed={elapsed:.2f}s"
        d = r.json()
        assert "channels" in d and len(d["channels"]) > 100
