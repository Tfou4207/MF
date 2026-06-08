"""
Monflix Iteration 3 — Account dashboard, Notifications, Activity, Admin (users/requests/broadcast/activity) tests.
"""
import os
import uuid
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://site-operationnel-2.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@monflix.com"
ADMIN_PASSWORD = "MonflixAdmin2026!"


def login(email, password):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=15)
    return r


@pytest.fixture(scope="module")
def admin_token():
    r = login(ADMIN_EMAIL, ADMIN_PASSWORD)
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def throwaway_user(admin_headers):
    """Create a throwaway user via direct DB seed using admin endpoints? We have no admin-create-user.
    Use the register flow with a faked Turnstile — that will fail. So instead we DIRECTLY insert via mongo? No.
    The simplest path: skip if no register without captcha. But we need a real user.
    Workaround: create user via Mongo through Python motor in test process? Easier: call register endpoint —
    we already know empty turnstile returns 400.
    Strategy: use admin to PROMOTE a user we register via DB driver.
    Since this complicates things, we use a separate motor connection.
    """
    # Use motor directly
    import asyncio
    from motor.motor_asyncio import AsyncIOMotorClient
    import bcrypt
    from datetime import datetime, timezone
    from bson import ObjectId

    mongo_url = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
    db_name = os.environ.get("DB_NAME", "monflix_db")
    client = AsyncIOMotorClient(mongo_url)
    db = client[db_name]
    suffix = uuid.uuid4().hex[:6]
    email = f"test_{suffix}@example.com"
    username = f"TEST_{suffix}"
    password = "passw0rd!"

    async def create():
        h = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
        doc = {
            "email": email, "username": username, "username_lower": username.lower(),
            "password_hash": h, "is_admin": False, "avatar": None,
            "created_at": datetime.now(timezone.utc),
        }
        res = await db.users.insert_one(doc)
        return str(res.inserted_id)

    async def cleanup(uid):
        try:
            oid = ObjectId(uid)
            await db.users.delete_one({"_id": oid})
            await db.watchlist.delete_many({"user_id": oid})
            await db.notifications.delete_many({"user_id": oid})
            await db.activity.delete_many({"user_id": oid})
            await db.prefs.delete_many({"user_id": oid})
            await db.requests.delete_many({"user_id": oid})
        except Exception:
            pass

    loop = asyncio.new_event_loop()
    uid = loop.run_until_complete(create())
    # login as throwaway
    r = login(email, password)
    assert r.status_code == 200, r.text
    token = r.json()["access_token"]

    yield {
        "id": uid, "email": email, "username": username, "password": password,
        "token": token, "headers": {"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    }

    loop.run_until_complete(cleanup(uid))
    client.close()
    loop.close()


# ─── ACCOUNT ──────────────────────────────────────────────────────
class TestAccountStats:
    def test_stats_unauth(self):
        r = requests.get(f"{API}/account/stats", timeout=15)
        assert r.status_code == 401

    def test_stats_authenticated(self, throwaway_user):
        r = requests.get(f"{API}/account/stats", headers=throwaway_user["headers"], timeout=15)
        assert r.status_code == 200
        s = r.json()
        for k in ("requests_total", "requests_done", "requests_pending", "watchlist", "unread_notifications"):
            assert k in s
            assert isinstance(s[k], int)


class TestAccountRequests:
    def test_create_and_list_own(self, throwaway_user):
        payload = {"title": f"TEST_Req_{uuid.uuid4().hex[:6]}", "media_type": "movie", "year": 2025}
        rc = requests.post(f"{API}/requests", json=payload, headers=throwaway_user["headers"], timeout=15)
        assert rc.status_code == 200
        rl = requests.get(f"{API}/account/requests", headers=throwaway_user["headers"], timeout=15)
        assert rl.status_code == 200
        items = rl.json().get("items", [])
        titles = [i["title"] for i in items]
        assert payload["title"] in titles
        # ensure status & admin_reply fields present
        for it in items:
            assert "status" in it
            assert "admin_reply" in it


class TestAccountPrefs:
    def test_get_defaults(self, throwaway_user):
        r = requests.get(f"{API}/account/prefs", headers=throwaway_user["headers"], timeout=15)
        assert r.status_code == 200
        p = r.json()
        for k in ("notif_request_accepted", "notif_request_rejected", "notif_new_content", "notif_announcements", "disable_intro"):
            assert k in p
            assert isinstance(p[k], bool)
        assert p["notif_request_accepted"] is True

    def test_update_persists(self, throwaway_user):
        r = requests.put(f"{API}/account/prefs",
                         json={"notif_request_accepted": False},
                         headers=throwaway_user["headers"], timeout=15)
        assert r.status_code == 200
        assert r.json()["notif_request_accepted"] is False
        # confirm via GET
        rg = requests.get(f"{API}/account/prefs", headers=throwaway_user["headers"], timeout=15)
        assert rg.json()["notif_request_accepted"] is False


class TestAccountProfile:
    def test_update_username(self, throwaway_user):
        new_name = f"TEST_{uuid.uuid4().hex[:6]}"
        r = requests.put(f"{API}/account/profile",
                         json={"username": new_name},
                         headers=throwaway_user["headers"], timeout=15)
        assert r.status_code == 200
        assert r.json()["username"] == new_name
        # verify /auth/me
        rm = requests.get(f"{API}/auth/me", headers=throwaway_user["headers"], timeout=15)
        assert rm.json()["username"] == new_name

    def test_duplicate_username_rejected(self, throwaway_user):
        # try to take "Admin" — already used by admin
        r = requests.put(f"{API}/account/profile",
                         json={"username": "Admin"},
                         headers=throwaway_user["headers"], timeout=15)
        assert r.status_code == 400


class TestAccountPassword:
    def test_wrong_old_password(self, throwaway_user):
        r = requests.post(f"{API}/account/password",
                          json={"old_password": "wrongpwd!", "new_password": "newpass123"},
                          headers=throwaway_user["headers"], timeout=15)
        assert r.status_code == 400

    def test_correct_change_and_relogin(self, throwaway_user):
        new_pw = "newPass987"
        r = requests.post(f"{API}/account/password",
                          json={"old_password": throwaway_user["password"], "new_password": new_pw},
                          headers=throwaway_user["headers"], timeout=15)
        assert r.status_code == 200
        # re-login with new password
        rl = login(throwaway_user["email"], new_pw)
        assert rl.status_code == 200
        # old password no longer works
        rfail = login(throwaway_user["email"], throwaway_user["password"])
        assert rfail.status_code == 401
        # update token for subsequent fixture-bound tests
        throwaway_user["password"] = new_pw
        throwaway_user["token"] = rl.json()["access_token"]
        throwaway_user["headers"] = {"Authorization": f"Bearer {throwaway_user['token']}", "Content-Type": "application/json"}


class TestAccountActivity:
    def test_track_creates_entry(self, throwaway_user):
        r = requests.post(f"{API}/account/track",
                          json={"action": "test_action", "meta": {"k": "v"}},
                          headers=throwaway_user["headers"], timeout=15)
        assert r.status_code == 200
        ra = requests.get(f"{API}/account/activity", headers=throwaway_user["headers"], timeout=15)
        assert ra.status_code == 200
        actions = [it["action"] for it in ra.json().get("items", [])]
        assert "test_action" in actions

    def test_activity_includes_profile_and_password(self, throwaway_user):
        # depends on previous tests in same class order
        ra = requests.get(f"{API}/account/activity", headers=throwaway_user["headers"], timeout=15)
        actions = [it["action"] for it in ra.json().get("items", [])]
        assert "profile_updated" in actions
        assert "password_changed" in actions


# ─── NOTIFICATIONS ─────────────────────────────────────────────────
class TestNotifications:
    def test_list_initially(self, throwaway_user):
        r = requests.get(f"{API}/notifications", headers=throwaway_user["headers"], timeout=15)
        assert r.status_code == 200
        j = r.json()
        assert "items" in j and "unread" in j

    def test_mark_all_read(self, throwaway_user):
        r = requests.post(f"{API}/notifications/read-all", headers=throwaway_user["headers"], timeout=15)
        assert r.status_code == 200
        # unread should now be 0
        rg = requests.get(f"{API}/notifications", headers=throwaway_user["headers"], timeout=15)
        assert rg.json()["unread"] == 0


# ─── ADMIN ─────────────────────────────────────────────────────────
class TestAdminUsers:
    def test_list_users_no_pwd(self, admin_headers):
        r = requests.get(f"{API}/admin/users", headers=admin_headers, timeout=15)
        assert r.status_code == 200
        items = r.json().get("items", [])
        assert len(items) > 0
        for u in items:
            assert "password_hash" not in u

    def test_promote_demote_user(self, admin_headers, throwaway_user):
        uid = throwaway_user["id"]
        # promote
        r = requests.put(f"{API}/admin/users/{uid}/role",
                        params={"is_admin": "true"},
                        headers=admin_headers, timeout=15)
        assert r.status_code == 200
        # verify
        rl = requests.get(f"{API}/admin/users", headers=admin_headers, timeout=15)
        found = [u for u in rl.json()["items"] if u["id"] == uid]
        assert found and found[0]["is_admin"] is True
        # demote
        r2 = requests.put(f"{API}/admin/users/{uid}/role",
                         params={"is_admin": "false"},
                         headers=admin_headers, timeout=15)
        assert r2.status_code == 200
        rl2 = requests.get(f"{API}/admin/users", headers=admin_headers, timeout=15)
        found2 = [u for u in rl2.json()["items"] if u["id"] == uid]
        assert found2 and found2[0]["is_admin"] is False

    def test_cannot_delete_self(self, admin_headers, admin_token):
        # find admin id
        rm = requests.get(f"{API}/auth/me", headers=admin_headers, timeout=15)
        admin_id = rm.json()["id"]
        rd = requests.delete(f"{API}/admin/users/{admin_id}", headers=admin_headers, timeout=15)
        assert rd.status_code == 400


class TestAdminRequests:
    def test_update_status_creates_notification(self, admin_headers, throwaway_user):
        # create a request as user
        payload = {"title": f"TEST_AdminReq_{uuid.uuid4().hex[:6]}", "media_type": "movie", "year": 2025}
        rc = requests.post(f"{API}/requests", json=payload, headers=throwaway_user["headers"], timeout=15)
        assert rc.status_code == 200
        req_id = rc.json()["id"]
        # admin updates
        ru = requests.put(f"{API}/admin/requests/{req_id}",
                         json={"status": "done", "admin_reply": "OK ajouté"},
                         headers=admin_headers, timeout=15)
        assert ru.status_code == 200
        # verify request updated for user
        rl = requests.get(f"{API}/account/requests", headers=throwaway_user["headers"], timeout=15)
        match = [i for i in rl.json()["items"] if i["id"] == req_id]
        assert match and match[0]["status"] == "done"
        assert match[0]["admin_reply"] == "OK ajouté"
        # verify notification created
        rn = requests.get(f"{API}/notifications", headers=throwaway_user["headers"], timeout=15)
        notif_titles = [n["title"] for n in rn.json()["items"]]
        assert any("acceptée" in t.lower() or "Demande" in t for t in notif_titles)


class TestAdminBroadcast:
    def test_broadcast_to_all(self, admin_headers, throwaway_user):
        payload = {"title": f"TEST_BCast_{uuid.uuid4().hex[:6]}", "message": "Hello all", "user_id": None}
        r = requests.post(f"{API}/admin/notifications", json=payload, headers=admin_headers, timeout=15)
        assert r.status_code == 200
        j = r.json()
        assert j["ok"] is True and j["broadcast"] is True
        assert j["sent"] >= 1
        # throwaway should have received
        rn = requests.get(f"{API}/notifications", headers=throwaway_user["headers"], timeout=15)
        titles = [n["title"] for n in rn.json()["items"]]
        assert payload["title"] in titles

    def test_single_user_notification(self, admin_headers, throwaway_user):
        payload = {"title": f"TEST_Direct_{uuid.uuid4().hex[:6]}", "message": "Direct msg", "user_id": throwaway_user["id"]}
        r = requests.post(f"{API}/admin/notifications", json=payload, headers=admin_headers, timeout=15)
        assert r.status_code == 200
        assert r.json()["broadcast"] is False
        rn = requests.get(f"{API}/notifications", headers=throwaway_user["headers"], timeout=15)
        titles = [n["title"] for n in rn.json()["items"]]
        assert payload["title"] in titles


class TestAdminActivity:
    def test_activity_includes_user(self, admin_headers):
        r = requests.get(f"{API}/admin/activity", headers=admin_headers, timeout=15)
        assert r.status_code == 200
        items = r.json().get("items", [])
        assert isinstance(items, list)
        # each item has user OR is anonymous; structure check
        for it in items[:5]:
            assert "action" in it
            assert "at" in it


# ─── ACCOUNT DELETE (last) ────────────────────────────────────────
class TestAccountDelete:
    def test_delete_throwaway(self, throwaway_user):
        r = requests.delete(f"{API}/account", headers=throwaway_user["headers"], timeout=15)
        assert r.status_code == 200
        # subsequent /auth/me should fail
        rm = requests.get(f"{API}/auth/me", headers=throwaway_user["headers"], timeout=15)
        assert rm.status_code == 401
