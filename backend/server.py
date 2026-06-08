"""
Monflix Backend — FastAPI + MongoDB
React + Python + MongoDB streaming platform
"""
from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import logging
import asyncio
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Annotated

import bcrypt
import jwt
import httpx
from bson import ObjectId
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, Query, status
from fastapi.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field, ConfigDict

# ────────────────────────────────────────────────────────────────────
# Config & DB
# ────────────────────────────────────────────────────────────────────
MONGO_URL = os.environ['MONGO_URL']
DB_NAME = os.environ['DB_NAME']
JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGO = "HS256"
TMDB_API_KEY = os.environ['TMDB_API_KEY']
TURNSTILE_SECRET = os.environ['TURNSTILE_SECRET_KEY']
ADMIN_EMAIL = os.environ.get('ADMIN_EMAIL', 'admin@monflix.com')
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'MonflixAdmin2026!')

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger("monflix")

# ────────────────────────────────────────────────────────────────────
# Helpers
# ────────────────────────────────────────────────────────────────────
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False

def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id, "email": email, "type": "access",
        "exp": datetime.now(timezone.utc) + timedelta(hours=12)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)

def create_refresh_token(user_id: str) -> str:
    payload = {
        "sub": user_id, "type": "refresh",
        "exp": datetime.now(timezone.utc) + timedelta(days=30)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)

def user_to_dict(u: dict) -> dict:
    return {
        "id": str(u["_id"]),
        "email": u["email"],
        "username": u.get("username", ""),
        "is_admin": bool(u.get("is_admin", False)),
        "avatar": u.get("avatar"),
        "created_at": u.get("created_at").isoformat() if u.get("created_at") else None,
    }

# ────────────────────────────────────────────────────────────────────
# Turnstile verification
# ────────────────────────────────────────────────────────────────────
TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

async def verify_turnstile(token: str, remote_ip: Optional[str] = None) -> bool:
    if not token:
        return False
    data = {"secret": TURNSTILE_SECRET, "response": token}
    if remote_ip:
        data["remoteip"] = remote_ip
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(8.0, connect=4.0)) as c:
            r = await c.post(TURNSTILE_URL, data=data)
            r.raise_for_status()
            j = r.json()
            if not j.get("success"):
                logger.warning(f"Turnstile rejected: {j.get('error-codes')}")
            return bool(j.get("success"))
    except Exception as e:
        logger.error(f"Turnstile verify error: {e}")
        return False

# ────────────────────────────────────────────────────────────────────
# Auth dependency
# ────────────────────────────────────────────────────────────────────
async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Non authentifié")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Type de token invalide")
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="Utilisateur introuvable")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expirée")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token invalide")
    except Exception:
        raise HTTPException(status_code=401, detail="Auth invalide")

async def get_optional_user(request: Request) -> Optional[dict]:
    try:
        return await get_current_user(request)
    except Exception:
        return None

async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if not user.get("is_admin"):
        raise HTTPException(status_code=403, detail="Accès admin requis")
    return user

# ────────────────────────────────────────────────────────────────────
# Pydantic models
# ────────────────────────────────────────────────────────────────────
class RegisterIn(BaseModel):
    username: str = Field(min_length=2, max_length=40)
    email: EmailStr
    password: str = Field(min_length=6, max_length=120)
    turnstile_token: str

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class MediaIn(BaseModel):
    tmdb_id: Optional[int] = None
    media_type: str  # 'movie' | 'tv' | 'anime'
    title: str
    original_title: Optional[str] = None
    overview: Optional[str] = None
    poster_path: Optional[str] = None
    backdrop_path: Optional[str] = None
    release_date: Optional[str] = None
    vote_average: Optional[float] = None
    genres: List[str] = []
    runtime: Optional[int] = None
    video_url: Optional[str] = None
    trailer_url: Optional[str] = None
    is_featured: bool = False

class WatchlistIn(BaseModel):
    media_id: Optional[str] = None
    # OR auto-create from TMDB info
    tmdb_id: Optional[int] = None
    media_type: Optional[str] = None
    title: Optional[str] = None
    original_title: Optional[str] = None
    overview: Optional[str] = None
    poster_path: Optional[str] = None
    backdrop_path: Optional[str] = None
    release_date: Optional[str] = None
    vote_average: Optional[float] = None
    genres: List[str] = []
    runtime: Optional[int] = None

class RequestIn(BaseModel):
    title: str
    media_type: str
    year: Optional[int] = None
    note: Optional[str] = None

# ────────────────────────────────────────────────────────────────────
# App + Router
# ────────────────────────────────────────────────────────────────────
app = FastAPI(title="Monflix API")
api = APIRouter(prefix="/api")

@api.get("/")
async def root():
    return {"ok": True, "name": "Monflix API", "version": "1.0"}

@api.get("/health")
async def health():
    return {"status": "ok"}

@api.get("/config")
async def public_config():
    return {"turnstile_site_key": os.environ.get("TURNSTILE_SITE_KEY", "")}

# ─────── AUTH ───────
def _set_auth_cookies(resp: Response, access: str, refresh: str):
    resp.set_cookie("access_token", access, httponly=True, secure=True, samesite="none", max_age=43200, path="/")
    resp.set_cookie("refresh_token", refresh, httponly=True, secure=True, samesite="none", max_age=2592000, path="/")

@api.post("/auth/register")
async def register(payload: RegisterIn, request: Request, response: Response):
    ip = request.client.host if request.client else None
    if not await verify_turnstile(payload.turnstile_token, ip):
        raise HTTPException(status_code=400, detail="Captcha invalide ou expiré. Veuillez réessayer.")

    email = payload.email.lower().strip()
    username = payload.username.strip()

    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Un compte existe déjà avec cet email")
    if await db.users.find_one({"username_lower": username.lower()}):
        raise HTTPException(status_code=400, detail="Ce pseudo est déjà pris")

    doc = {
        "email": email,
        "username": username,
        "username_lower": username.lower(),
        "password_hash": hash_password(payload.password),
        "is_admin": False,
        "avatar": None,
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.users.insert_one(doc)
    doc["_id"] = res.inserted_id

    access = create_access_token(str(res.inserted_id), email)
    refresh = create_refresh_token(str(res.inserted_id))
    _set_auth_cookies(response, access, refresh)
    return {"user": user_to_dict(doc), "access_token": access}

@api.post("/auth/login")
async def login(payload: LoginIn, response: Response):
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect")

    access = create_access_token(str(user["_id"]), email)
    refresh = create_refresh_token(str(user["_id"]))
    _set_auth_cookies(response, access, refresh)
    return {"user": user_to_dict(user), "access_token": access}

@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return {"ok": True}

@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user_to_dict(user)

# ─────── TMDB PROXY ───────
TMDB_BASE = "https://api.themoviedb.org/3"

async def tmdb_get(path: str, params: dict | None = None) -> dict:
    p = dict(params or {})
    p.setdefault("api_key", TMDB_API_KEY)
    p.setdefault("language", "fr-FR")
    async with httpx.AsyncClient(timeout=httpx.Timeout(12.0, connect=5.0)) as c:
        r = await c.get(f"{TMDB_BASE}{path}", params=p)
        if r.status_code != 200:
            raise HTTPException(status_code=r.status_code, detail=f"TMDB error: {r.text[:200]}")
        return r.json()

async def tmdb_fetch_logo(media_type: str, tmdb_id: int) -> Optional[str]:
    """Fetch the best title logo (multi-language) for a movie or tv. Returns file_path or None."""
    if media_type not in ("movie", "tv"):
        return None
    cache_key = f"logo:{media_type}:{tmdb_id}"
    cached = _livewatch_cache.get(cache_key) if "_livewatch_cache" in globals() else None
    if cached:
        return cached["data"]
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(8.0, connect=4.0)) as c:
            r = await c.get(
                f"{TMDB_BASE}/{media_type}/{tmdb_id}/images",
                params={"api_key": TMDB_API_KEY, "include_image_language": "fr,en,null"},
            )
            if r.status_code != 200:
                return None
            data = r.json()
        logos = data.get("logos") or []
        if not logos:
            return None
        # Prefer fr → en → null → first
        prio = {"fr": 0, "en": 1, None: 2}
        logos_sorted = sorted(logos, key=lambda l: (prio.get(l.get("iso_639_1"), 3), -(l.get("vote_count") or 0)))
        path = logos_sorted[0].get("file_path")
        if "_livewatch_cache" in globals():
            _livewatch_cache[cache_key] = {"at": datetime.now(timezone.utc).timestamp(), "data": path}
        return path
    except Exception:
        return None

@api.get("/tmdb/search")
async def tmdb_search(q: str = Query(..., min_length=1), type: str = Query("multi"), page: int = 1):
    type = type if type in ("movie", "tv", "multi") else "multi"
    path = "/search/multi" if type == "multi" else f"/search/{type}"
    return await tmdb_get(path, {"query": q, "page": page, "include_adult": "false"})

@api.get("/tmdb/movie/{movie_id}")
async def tmdb_movie(movie_id: int):
    data = await tmdb_get(
        f"/movie/{movie_id}",
        {"append_to_response": "credits,videos,images,similar", "include_image_language": "fr,en,null"}
    )
    # Pick a logo for convenience
    logos = (data.get("images") or {}).get("logos") or []
    if logos:
        prio = {"fr": 0, "en": 1, None: 2}
        logos_sorted = sorted(logos, key=lambda l: (prio.get(l.get("iso_639_1"), 3), -(l.get("vote_count") or 0)))
        data["logo_path"] = logos_sorted[0].get("file_path")
    return data

@api.get("/tmdb/tv/{tv_id}")
async def tmdb_tv(tv_id: int):
    data = await tmdb_get(
        f"/tv/{tv_id}",
        {"append_to_response": "credits,videos,images,similar", "include_image_language": "fr,en,null"}
    )
    logos = (data.get("images") or {}).get("logos") or []
    if logos:
        prio = {"fr": 0, "en": 1, None: 2}
        logos_sorted = sorted(logos, key=lambda l: (prio.get(l.get("iso_639_1"), 3), -(l.get("vote_count") or 0)))
        data["logo_path"] = logos_sorted[0].get("file_path")
    return data

@api.get("/tmdb/tv/{tv_id}/season/{season_number}")
async def tmdb_season(tv_id: int, season_number: int):
    return await tmdb_get(f"/tv/{tv_id}/season/{season_number}")

@api.get("/tmdb/trending")
async def tmdb_trending(window: str = "week"):
    return await tmdb_get(f"/trending/all/{window if window in ('day','week') else 'week'}")

@api.get("/tmdb/popular")
async def tmdb_popular(type: str = "movie", page: int = 1):
    type = type if type in ("movie", "tv") else "movie"
    return await tmdb_get(f"/{type}/popular", {"page": page})

@api.get("/tmdb/top_rated")
async def tmdb_top_rated(type: str = "movie", page: int = 1):
    type = type if type in ("movie", "tv") else "movie"
    return await tmdb_get(f"/{type}/top_rated", {"page": page})

@api.get("/tmdb/genre/list")
async def tmdb_genres(type: str = "movie"):
    type = type if type in ("movie", "tv") else "movie"
    return await tmdb_get(f"/genre/{type}/list")

@api.get("/tmdb/discover")
async def tmdb_discover(type: str = "movie", genre: Optional[str] = None, page: int = 1, sort: str = "popularity.desc"):
    type = type if type in ("movie", "tv") else "movie"
    params = {"page": page, "sort_by": sort, "include_adult": "false"}
    if genre:
        params["with_genres"] = genre
    return await tmdb_get(f"/discover/{type}", params)

@api.get("/tmdb/anime/list")
async def tmdb_anime_list(page: int = 1, sort: str = "popularity.desc"):
    """Animation genre + Japanese origin = anime."""
    return await tmdb_get("/discover/tv", {
        "with_genres": 16,
        "with_origin_country": "JP",
        "sort_by": sort,
        "page": page,
        "include_adult": "false",
    })

@api.get("/tmdb/now_playing")
async def tmdb_now_playing(type: str = "movie", page: int = 1):
    """now_playing for movies, on_the_air for tv."""
    if type == "tv":
        return await tmdb_get("/tv/on_the_air", {"page": page})
    return await tmdb_get("/movie/now_playing", {"page": page})

# ─────── LIVEWATCH PROXY (Live TV) ───────
LIVEWATCH_BASE = "https://livewatch.top/api/v1/public"
LIVEWATCH_ENDPOINTS = {
    "channels": "/all",
    "daddy":    "/daddy/channels",
    "sports":   "/sports",
    "football": "/football",
    "bosstv":   "/bosstv",
    "info":     "/sports/info",
}
_livewatch_cache = {}

async def livewatch_get(key: str) -> dict:
    path = LIVEWATCH_ENDPOINTS.get(key)
    if not path:
        raise HTTPException(status_code=404, detail="LiveWatch endpoint inconnu")
    # 60s cache
    cached = _livewatch_cache.get(key)
    now = datetime.now(timezone.utc).timestamp()
    if cached and (now - cached["at"]) < 60:
        return cached["data"]
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=8.0)) as c:
            r = await c.get(f"{LIVEWATCH_BASE}{path}", headers={"User-Agent": "Monflix/1.0"})
            r.raise_for_status()
            data = r.json()
        # Filter adult / 18+ content
        ADULT_KEYS = ("xxx", "adult", "18+", "18 +", "porn", "erotic", "sex")
        def is_adult(text: Optional[str]) -> bool:
            if not text: return False
            t = str(text).lower()
            return any(k in t for k in ADULT_KEYS)

        if isinstance(data, dict):
            if isinstance(data.get("channels"), list):
                data["channels"] = [
                    c for c in data["channels"]
                    if not is_adult(c.get("category"))
                    and not any(is_adult(x) for x in (c.get("categories") or []))
                    and not is_adult(c.get("name"))
                ]
                data["total"] = len(data["channels"])
            if isinstance(data.get("categories"), list):
                data["categories"] = [c for c in data["categories"] if not is_adult(c)]
            if isinstance(data.get("events"), list):
                data["events"] = [e for e in data["events"] if not is_adult(e.get("sport")) and not is_adult(e.get("title"))]
            if isinstance(data.get("matches"), list):
                data["matches"] = [m for m in data["matches"] if not is_adult(m.get("league")) and not is_adult(m.get("title"))]
        _livewatch_cache[key] = {"at": now, "data": data}
        return data
    except httpx.HTTPError as e:
        logger.error(f"LiveWatch {key} fetch error: {e}")
        raise HTTPException(status_code=502, detail=f"LiveWatch indisponible: {str(e)[:120]}")

@api.get("/live/{section}")
async def get_live(section: str):
    return await livewatch_get(section)

# ─────── RANDOM PICK (TMDB) ───────
import random as _random

@api.get("/random")
async def random_pick(type: Optional[str] = None):
    """Returns a random TMDB item from trending pool. type: 'movie' | 'tv' | None (any)."""
    pool_paths = []
    if type == "movie":
        pool_paths = ["/trending/movie/week", "/movie/popular"]
    elif type == "tv":
        pool_paths = ["/trending/tv/week", "/tv/popular"]
    else:
        pool_paths = ["/trending/all/week", "/movie/popular", "/tv/popular"]
    path = _random.choice(pool_paths)
    page = _random.randint(1, 5)
    data = await tmdb_get(path, {"page": page})
    results = data.get("results") or []
    if not results:
        raise HTTPException(status_code=404, detail="Aucun résultat")
    pick = _random.choice(results)
    mt = pick.get("media_type") or ("movie" if pick.get("title") else "tv")
    return {
        "id": pick.get("id"),
        "media_type": mt,
        "title": pick.get("title") or pick.get("name"),
        "overview": pick.get("overview"),
        "poster_path": pick.get("poster_path"),
        "backdrop_path": pick.get("backdrop_path"),
        "vote_average": pick.get("vote_average"),
        "release_date": pick.get("release_date") or pick.get("first_air_date"),
        "link": f"/tmdb/{mt}/{pick.get('id')}",
    }

# ─────── CHAT GLOBAL ROOM ───────
class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=500)

@api.get("/chat")
async def chat_history(limit: int = 50):
    cur = db.chat.find({}).sort("at", -1).limit(min(limit, 200))
    items = []
    async for m in cur:
        items.append({
            "id": str(m["_id"]),
            "user_id": str(m.get("user_id")) if m.get("user_id") else None,
            "username": m.get("username") or "Anonyme",
            "avatar": m.get("avatar"),
            "is_admin": bool(m.get("is_admin", False)),
            "message": m.get("message"),
            "at": m.get("at").isoformat() if m.get("at") else None,
        })
    return {"items": list(reversed(items))}

@api.post("/chat")
async def chat_post(payload: ChatIn, user: dict = Depends(get_current_user)):
    msg = payload.message.strip()
    if not msg:
        raise HTTPException(status_code=400, detail="Message vide")
    # Simple rate limit: max 1 msg / 2s per user
    last = await db.chat.find_one({"user_id": user["_id"]}, sort=[("at", -1)])
    if last and last.get("at"):
        last_at = last["at"]
        # Mongo strips tzinfo — normalise both sides to UTC-aware
        if last_at.tzinfo is None:
            last_at = last_at.replace(tzinfo=timezone.utc)
        if (datetime.now(timezone.utc) - last_at).total_seconds() < 2:
            raise HTTPException(status_code=429, detail="Veuillez patienter 2 secondes entre chaque message")
    doc = {
        "user_id": user["_id"],
        "username": user.get("username"),
        "avatar": user.get("avatar"),
        "is_admin": bool(user.get("is_admin")),
        "message": msg,
        "at": datetime.now(timezone.utc),
    }
    await db.chat.insert_one(doc)
    return {"ok": True}

@api.delete("/chat/{msg_id}", dependencies=[Depends(require_admin)])
async def chat_delete(msg_id: str):
    try:
        oid = ObjectId(msg_id)
    except Exception:
        raise HTTPException(status_code=400, detail="ID invalide")
    await db.chat.delete_one({"_id": oid})
    return {"ok": True}

# ─────── CATALOG (Monflix internal library) ───────
def media_to_dict(m: dict) -> dict:
    return {
        "id": str(m["_id"]),
        "tmdb_id": m.get("tmdb_id"),
        "media_type": m.get("media_type"),
        "title": m.get("title"),
        "original_title": m.get("original_title"),
        "overview": m.get("overview"),
        "poster_path": m.get("poster_path"),
        "backdrop_path": m.get("backdrop_path"),
        "logo_path": m.get("logo_path"),
        "release_date": m.get("release_date"),
        "vote_average": m.get("vote_average"),
        "genres": m.get("genres", []),
        "runtime": m.get("runtime"),
        "video_url": m.get("video_url"),
        "trailer_url": m.get("trailer_url"),
        "is_featured": bool(m.get("is_featured", False)),
        "created_at": m.get("created_at").isoformat() if m.get("created_at") else None,
        "views": m.get("views", 0),
    }

@api.get("/catalog")
async def list_catalog(
    type: Optional[str] = None,
    genre: Optional[str] = None,
    q: Optional[str] = None,
    featured: Optional[bool] = None,
    sort: str = "recent",
    limit: int = 60,
):
    query = {}
    if type and type in ("movie", "tv", "anime"):
        query["media_type"] = type
    if genre:
        query["genres"] = {"$in": [genre]}
    if q:
        query["title"] = {"$regex": q, "$options": "i"}
    if featured is True:
        query["is_featured"] = True

    sort_field = {"recent": "created_at", "popular": "views", "rating": "vote_average"}.get(sort, "created_at")
    cur = db.catalog.find(query).sort(sort_field, -1).limit(min(limit, 200))
    items = [media_to_dict(m) async for m in cur]
    return {"items": items, "count": len(items)}

@api.get("/catalog/featured")
async def get_featured():
    cur = db.catalog.find({"is_featured": True}).sort("created_at", -1).limit(8)
    return {"items": [media_to_dict(m) async for m in cur]}

@api.get("/catalog/sections")
async def catalog_sections():
    """Returns sections used on home page."""
    async def section(query, sort_field, limit=12):
        cur = db.catalog.find(query).sort(sort_field, -1).limit(limit)
        return [media_to_dict(m) async for m in cur]

    featured = await section({"is_featured": True}, "created_at", 8)

    # Enrich featured items with logo_path (lazy fetch + persist)
    to_fetch = [it for it in featured if it.get("tmdb_id") and not it.get("logo_path") and it.get("media_type") in ("movie", "tv")]
    if to_fetch:
        async def enrich(it):
            mt = it["media_type"] if it["media_type"] in ("movie", "tv") else "tv"
            try:
                logo = await tmdb_fetch_logo(mt, it["tmdb_id"])
                if logo:
                    it["logo_path"] = logo
                    # Persist back to mongo
                    await db.catalog.update_one({"_id": ObjectId(it["id"])}, {"$set": {"logo_path": logo}})
            except Exception:
                pass
        await asyncio.gather(*[enrich(it) for it in to_fetch])

    return {
        "featured":       featured,
        "trending":       await section({}, "views", 12),
        "movies_recent":  await section({"media_type": "movie"}, "created_at", 12),
        "tv_recent":      await section({"media_type": "tv"}, "created_at", 12),
        "anime_recent":   await section({"media_type": "anime"}, "created_at", 12),
        "top_rated":      await section({"vote_average": {"$gte": 7}}, "vote_average", 12),
    }

@api.get("/catalog/{media_id}")
async def get_media(media_id: str):
    try:
        m = await db.catalog.find_one({"_id": ObjectId(media_id)})
    except Exception:
        raise HTTPException(status_code=400, detail="ID invalide")
    if not m:
        raise HTTPException(status_code=404, detail="Média introuvable")
    # increment views
    await db.catalog.update_one({"_id": m["_id"]}, {"$inc": {"views": 1}})
    return media_to_dict(m)

@api.post("/catalog", dependencies=[Depends(require_admin)])
async def create_media(payload: MediaIn):
    if payload.media_type not in ("movie", "tv", "anime"):
        raise HTTPException(status_code=400, detail="Type média invalide")
    if payload.tmdb_id:
        existing = await db.catalog.find_one({"tmdb_id": payload.tmdb_id, "media_type": payload.media_type})
        if existing:
            raise HTTPException(status_code=400, detail="Ce contenu existe déjà dans le catalogue")
    doc = payload.model_dump()
    doc["created_at"] = datetime.now(timezone.utc)
    doc["views"] = 0
    res = await db.catalog.insert_one(doc)
    doc["_id"] = res.inserted_id
    return media_to_dict(doc)

@api.put("/catalog/{media_id}", dependencies=[Depends(require_admin)])
async def update_media(media_id: str, payload: MediaIn):
    try:
        oid = ObjectId(media_id)
    except Exception:
        raise HTTPException(status_code=400, detail="ID invalide")
    upd = payload.model_dump(exclude_none=True)
    r = await db.catalog.update_one({"_id": oid}, {"$set": upd})
    if r.matched_count == 0:
        raise HTTPException(status_code=404, detail="Média introuvable")
    m = await db.catalog.find_one({"_id": oid})
    return media_to_dict(m)

@api.delete("/catalog/{media_id}", dependencies=[Depends(require_admin)])
async def delete_media(media_id: str):
    try:
        oid = ObjectId(media_id)
    except Exception:
        raise HTTPException(status_code=400, detail="ID invalide")
    r = await db.catalog.delete_one({"_id": oid})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Média introuvable")
    return {"ok": True}

# ─────── WATCHLIST ───────
@api.get("/watchlist")
async def get_watchlist(user: dict = Depends(get_current_user)):
    cur = db.watchlist.find({"user_id": user["_id"]}).sort("added_at", -1)
    items = []
    async for w in cur:
        try:
            m = await db.catalog.find_one({"_id": ObjectId(w["media_id"])})
            if m:
                items.append(media_to_dict(m))
        except Exception:
            continue
    return {"items": items}

@api.post("/watchlist")
async def add_watchlist(payload: WatchlistIn, user: dict = Depends(get_current_user)):
    media_id = payload.media_id
    # If no media_id given but tmdb info, auto-create/find catalog entry
    if not media_id and payload.tmdb_id and payload.media_type and payload.title:
        if payload.media_type not in ("movie", "tv", "anime"):
            raise HTTPException(status_code=400, detail="media_type invalide")
        existing = await db.catalog.find_one({"tmdb_id": payload.tmdb_id, "media_type": payload.media_type})
        if existing:
            media_id = str(existing["_id"])
        else:
            doc = {
                "tmdb_id": payload.tmdb_id,
                "media_type": payload.media_type,
                "title": payload.title,
                "original_title": payload.original_title,
                "overview": payload.overview,
                "poster_path": payload.poster_path,
                "backdrop_path": payload.backdrop_path,
                "release_date": payload.release_date,
                "vote_average": payload.vote_average,
                "genres": payload.genres or [],
                "runtime": payload.runtime,
                "is_featured": False,
                "created_at": datetime.now(timezone.utc),
                "views": 0,
            }
            res = await db.catalog.insert_one(doc)
            media_id = str(res.inserted_id)

    if not media_id:
        raise HTTPException(status_code=400, detail="media_id ou tmdb_id requis")

    try:
        ObjectId(media_id)
    except Exception:
        raise HTTPException(status_code=400, detail="ID invalide")
    await db.watchlist.update_one(
        {"user_id": user["_id"], "media_id": media_id},
        {"$setOnInsert": {"user_id": user["_id"], "media_id": media_id, "added_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    return {"ok": True, "media_id": media_id}

@api.delete("/watchlist/{media_id}")
async def remove_watchlist(media_id: str, user: dict = Depends(get_current_user)):
    await db.watchlist.delete_one({"user_id": user["_id"], "media_id": media_id})
    return {"ok": True}

# ─────── REQUESTS (demandes d'ajout) ───────
@api.post("/requests")
async def create_request(payload: RequestIn, user: dict = Depends(get_current_user)):
    doc = payload.model_dump()
    doc["user_id"] = user["_id"]
    doc["username"] = user.get("username")
    doc["status"] = "pending"
    doc["created_at"] = datetime.now(timezone.utc)
    res = await db.requests.insert_one(doc)
    return {"id": str(res.inserted_id), "status": "pending"}

@api.get("/requests", dependencies=[Depends(require_admin)])
async def list_requests():
    cur = db.requests.find({}).sort("created_at", -1).limit(200)
    items = []
    async for r in cur:
        items.append({
            "id": str(r["_id"]),
            "title": r.get("title"),
            "media_type": r.get("media_type"),
            "year": r.get("year"),
            "note": r.get("note"),
            "username": r.get("username"),
            "status": r.get("status"),
            "created_at": r.get("created_at").isoformat() if r.get("created_at") else None,
        })
    return {"items": items}

# ─────── ADMIN STATS ───────
@api.get("/admin/stats", dependencies=[Depends(require_admin)])
async def admin_stats():
    return {
        "users": await db.users.count_documents({}),
        "catalog": await db.catalog.count_documents({}),
        "movies": await db.catalog.count_documents({"media_type": "movie"}),
        "tv": await db.catalog.count_documents({"media_type": "tv"}),
        "anime": await db.catalog.count_documents({"media_type": "anime"}),
        "requests": await db.requests.count_documents({}),
        "pending_requests": await db.requests.count_documents({"status": "pending"}),
    }

@api.get("/admin/users", dependencies=[Depends(require_admin)])
async def admin_users():
    cur = db.users.find({}).sort("created_at", -1).limit(500)
    return {"items": [user_to_dict(u) async for u in cur]}

# ─────── ACCOUNT (profile, password, prefs, delete) ───────
class ProfileUpdateIn(BaseModel):
    username: Optional[str] = Field(None, min_length=2, max_length=40)
    email: Optional[EmailStr] = None
    avatar: Optional[str] = None  # URL

class PasswordChangeIn(BaseModel):
    old_password: str
    new_password: str = Field(min_length=6, max_length=120)

class PrefsUpdateIn(BaseModel):
    notif_request_accepted: Optional[bool] = None
    notif_request_rejected: Optional[bool] = None
    notif_new_content: Optional[bool] = None
    notif_announcements: Optional[bool] = None
    disable_intro: Optional[bool] = None

async def log_activity(user_id, action: str, meta: dict | None = None):
    try:
        await db.activity.insert_one({
            "user_id": user_id,
            "action": action,
            "meta": meta or {},
            "at": datetime.now(timezone.utc),
        })
    except Exception as e:
        logger.warning(f"activity log fail: {e}")

@api.put("/account/profile")
async def update_profile(payload: ProfileUpdateIn, user: dict = Depends(get_current_user)):
    upd = {}
    if payload.username and payload.username.strip() != user.get("username"):
        uname = payload.username.strip()
        existing = await db.users.find_one({"username_lower": uname.lower(), "_id": {"$ne": user["_id"]}})
        if existing:
            raise HTTPException(status_code=400, detail="Ce pseudo est déjà pris")
        upd["username"] = uname
        upd["username_lower"] = uname.lower()
    if payload.email and payload.email.lower() != user.get("email"):
        email = payload.email.lower().strip()
        existing = await db.users.find_one({"email": email, "_id": {"$ne": user["_id"]}})
        if existing:
            raise HTTPException(status_code=400, detail="Email déjà utilisé")
        upd["email"] = email
    if payload.avatar is not None:
        upd["avatar"] = payload.avatar.strip() or None

    if upd:
        await db.users.update_one({"_id": user["_id"]}, {"$set": upd})
        await log_activity(user["_id"], "profile_updated", {"fields": list(upd.keys())})
    fresh = await db.users.find_one({"_id": user["_id"]})
    return user_to_dict(fresh)

@api.post("/account/password")
async def change_password(payload: PasswordChangeIn, user: dict = Depends(get_current_user)):
    if not verify_password(payload.old_password, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Mot de passe actuel incorrect")
    await db.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"password_hash": hash_password(payload.new_password)}}
    )
    await log_activity(user["_id"], "password_changed")
    return {"ok": True}

@api.get("/account/prefs")
async def get_prefs(user: dict = Depends(get_current_user)):
    p = await db.prefs.find_one({"user_id": user["_id"]}) or {}
    return {
        "notif_request_accepted": p.get("notif_request_accepted", True),
        "notif_request_rejected": p.get("notif_request_rejected", True),
        "notif_new_content":      p.get("notif_new_content", True),
        "notif_announcements":    p.get("notif_announcements", True),
        "disable_intro":          p.get("disable_intro", False),
    }

@api.put("/account/prefs")
async def update_prefs(payload: PrefsUpdateIn, user: dict = Depends(get_current_user)):
    upd = {k: v for k, v in payload.model_dump(exclude_none=True).items()}
    if not upd:
        return await get_prefs(user)
    await db.prefs.update_one(
        {"user_id": user["_id"]},
        {"$set": {"user_id": user["_id"], **upd}},
        upsert=True,
    )
    return await get_prefs(user)

@api.delete("/account")
async def delete_account(user: dict = Depends(get_current_user)):
    uid = user["_id"]
    await db.watchlist.delete_many({"user_id": uid})
    await db.notifications.delete_many({"user_id": uid})
    await db.activity.delete_many({"user_id": uid})
    await db.prefs.delete_many({"user_id": uid})
    await db.requests.update_many({"user_id": uid}, {"$set": {"user_id": None, "username": "[supprimé]"}})
    await db.users.delete_one({"_id": uid})
    return {"ok": True}

@api.get("/account/stats")
async def my_stats(user: dict = Depends(get_current_user)):
    req_total = await db.requests.count_documents({"user_id": user["_id"]})
    req_done = await db.requests.count_documents({"user_id": user["_id"], "status": "done"})
    req_pending = await db.requests.count_documents({"user_id": user["_id"], "status": "pending"})
    wl_count = await db.watchlist.count_documents({"user_id": user["_id"]})
    unread = await db.notifications.count_documents({"user_id": user["_id"], "read": False})
    return {
        "requests_total": req_total,
        "requests_done": req_done,
        "requests_pending": req_pending,
        "watchlist": wl_count,
        "unread_notifications": unread,
    }

@api.get("/account/requests")
async def my_requests(user: dict = Depends(get_current_user)):
    cur = db.requests.find({"user_id": user["_id"]}).sort("created_at", -1).limit(200)
    items = []
    async for r in cur:
        items.append({
            "id": str(r["_id"]),
            "title": r.get("title"),
            "media_type": r.get("media_type"),
            "year": r.get("year"),
            "note": r.get("note"),
            "status": r.get("status", "pending"),
            "admin_reply": r.get("admin_reply"),
            "created_at": r.get("created_at").isoformat() if r.get("created_at") else None,
        })
    return {"items": items}

# ─────── NOTIFICATIONS ───────
@api.get("/notifications")
async def list_notifications(user: dict = Depends(get_current_user)):
    cur = db.notifications.find({"user_id": user["_id"]}).sort("at", -1).limit(100)
    items = []
    async for n in cur:
        items.append({
            "id": str(n["_id"]),
            "type": n.get("type", "info"),
            "title": n.get("title"),
            "message": n.get("message"),
            "link": n.get("link"),
            "read": bool(n.get("read", False)),
            "at": n.get("at").isoformat() if n.get("at") else None,
        })
    return {"items": items, "unread": sum(1 for x in items if not x["read"])}

@api.post("/notifications/read-all")
async def mark_all_read(user: dict = Depends(get_current_user)):
    r = await db.notifications.update_many({"user_id": user["_id"], "read": False}, {"$set": {"read": True}})
    return {"updated": r.modified_count}

@api.post("/notifications/{notif_id}/read")
async def mark_one_read(notif_id: str, user: dict = Depends(get_current_user)):
    try:
        oid = ObjectId(notif_id)
    except Exception:
        raise HTTPException(status_code=400, detail="ID invalide")
    await db.notifications.update_one({"_id": oid, "user_id": user["_id"]}, {"$set": {"read": True}})
    return {"ok": True}

# ─────── ACTIVITY ───────
@api.get("/account/activity")
async def my_activity(user: dict = Depends(get_current_user)):
    cur = db.activity.find({"user_id": user["_id"]}).sort("at", -1).limit(50)
    items = []
    async for a in cur:
        items.append({
            "id": str(a["_id"]),
            "action": a.get("action"),
            "meta": a.get("meta", {}),
            "at": a.get("at").isoformat() if a.get("at") else None,
        })
    return {"items": items}

class TrackIn(BaseModel):
    action: str
    meta: dict | None = None

@api.post("/account/track")
async def track_activity(payload: TrackIn, user: dict = Depends(get_current_user)):
    await log_activity(user["_id"], payload.action, payload.meta)
    return {"ok": True}

# ─────── ADMIN: users/requests/notifications/activity ───────
class AdminRequestUpdate(BaseModel):
    status: str  # 'pending' | 'in_review' | 'done' | 'rejected'
    admin_reply: Optional[str] = None

class AdminNotificationIn(BaseModel):
    user_id: Optional[str] = None  # None => broadcast to all
    type: str = "info"
    title: str
    message: str
    link: Optional[str] = None

@api.put("/admin/users/{user_id}/role", dependencies=[Depends(require_admin)])
async def admin_set_role(user_id: str, is_admin: bool):
    try:
        oid = ObjectId(user_id)
    except Exception:
        raise HTTPException(status_code=400, detail="ID invalide")
    r = await db.users.update_one({"_id": oid}, {"$set": {"is_admin": is_admin}})
    if r.matched_count == 0:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable")
    return {"ok": True}

@api.delete("/admin/users/{user_id}", dependencies=[Depends(require_admin)])
async def admin_delete_user(user_id: str, current_admin: dict = Depends(require_admin)):
    try:
        oid = ObjectId(user_id)
    except Exception:
        raise HTTPException(status_code=400, detail="ID invalide")
    if oid == current_admin["_id"]:
        raise HTTPException(status_code=400, detail="Vous ne pouvez pas supprimer votre propre compte ici")
    await db.watchlist.delete_many({"user_id": oid})
    await db.notifications.delete_many({"user_id": oid})
    await db.activity.delete_many({"user_id": oid})
    await db.prefs.delete_many({"user_id": oid})
    await db.requests.update_many({"user_id": oid}, {"$set": {"user_id": None, "username": "[supprimé]"}})
    r = await db.users.delete_one({"_id": oid})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable")
    return {"ok": True}

@api.put("/admin/requests/{req_id}", dependencies=[Depends(require_admin)])
async def admin_update_request(req_id: str, payload: AdminRequestUpdate):
    try:
        oid = ObjectId(req_id)
    except Exception:
        raise HTTPException(status_code=400, detail="ID invalide")
    if payload.status not in ("pending", "in_review", "done", "rejected"):
        raise HTTPException(status_code=400, detail="Statut invalide")
    upd = {"status": payload.status}
    if payload.admin_reply is not None:
        upd["admin_reply"] = payload.admin_reply
    r = await db.requests.update_one({"_id": oid}, {"$set": upd})
    if r.matched_count == 0:
        raise HTTPException(status_code=404, detail="Demande introuvable")
    # Notify the user
    req = await db.requests.find_one({"_id": oid})
    if req and req.get("user_id"):
        notif_type = "request_accepted" if payload.status == "done" else "request_rejected" if payload.status == "rejected" else "info"
        title_map = {"done": "Demande acceptée", "rejected": "Demande refusée", "in_review": "Demande en cours d'examen", "pending": "Demande mise à jour"}
        await db.notifications.insert_one({
            "user_id": req["user_id"],
            "type": notif_type,
            "title": title_map.get(payload.status, "Mise à jour de demande"),
            "message": f"{req.get('title')} — {payload.admin_reply or 'Statut mis à jour'}",
            "link": "/account",
            "read": False,
            "at": datetime.now(timezone.utc),
        })
    return {"ok": True}

@api.post("/admin/notifications", dependencies=[Depends(require_admin)])
async def admin_send_notification(payload: AdminNotificationIn):
    if payload.user_id:
        try:
            uid = ObjectId(payload.user_id)
        except Exception:
            raise HTTPException(status_code=400, detail="user_id invalide")
        await db.notifications.insert_one({
            "user_id": uid,
            "type": payload.type,
            "title": payload.title,
            "message": payload.message,
            "link": payload.link,
            "read": False,
            "at": datetime.now(timezone.utc),
        })
        return {"ok": True, "broadcast": False}
    # Broadcast
    docs = []
    now = datetime.now(timezone.utc)
    async for u in db.users.find({}, {"_id": 1}):
        docs.append({
            "user_id": u["_id"],
            "type": payload.type,
            "title": payload.title,
            "message": payload.message,
            "link": payload.link,
            "read": False,
            "at": now,
        })
    if docs:
        await db.notifications.insert_many(docs)
    return {"ok": True, "broadcast": True, "sent": len(docs)}

@api.get("/admin/activity", dependencies=[Depends(require_admin)])
async def admin_activity(limit: int = 100):
    cur = db.activity.find({}).sort("at", -1).limit(min(limit, 500))
    items = []
    async for a in cur:
        u = None
        if a.get("user_id"):
            usr = await db.users.find_one({"_id": a["user_id"]}, {"username": 1, "email": 1})
            if usr:
                u = {"id": str(usr["_id"]), "username": usr.get("username"), "email": usr.get("email")}
        items.append({
            "id": str(a["_id"]),
            "user": u,
            "action": a.get("action"),
            "meta": a.get("meta", {}),
            "at": a.get("at").isoformat() if a.get("at") else None,
        })
    return {"items": items}



# ────────────────────────────────────────────────────────────────────
# Startup: indexes + seed admin + seed demo data
# ────────────────────────────────────────────────────────────────────
DEMO_SEED_KEY = "demo_v1_seeded"

async def seed_admin():
    existing = await db.users.find_one({"email": ADMIN_EMAIL.lower()})
    if not existing:
        await db.users.insert_one({
            "email": ADMIN_EMAIL.lower(),
            "username": "Admin",
            "username_lower": "admin",
            "password_hash": hash_password(ADMIN_PASSWORD),
            "is_admin": True,
            "avatar": None,
            "created_at": datetime.now(timezone.utc),
        })
        logger.info(f"Seeded admin user: {ADMIN_EMAIL}")
    elif not verify_password(ADMIN_PASSWORD, existing["password_hash"]):
        await db.users.update_one(
            {"_id": existing["_id"]},
            {"$set": {"password_hash": hash_password(ADMIN_PASSWORD), "is_admin": True}}
        )
        logger.info(f"Updated admin password for: {ADMIN_EMAIL}")

async def seed_demo_catalog():
    """Seed a small starter catalog by fetching trending from TMDB once."""
    flag = await db.meta.find_one({"_id": DEMO_SEED_KEY})
    if flag:
        return
    try:
        # Fetch trending movies & tv to seed
        async with httpx.AsyncClient(timeout=httpx.Timeout(15.0)) as c:
            r = await c.get(f"{TMDB_BASE}/trending/all/week",
                            params={"api_key": TMDB_API_KEY, "language": "fr-FR"})
            data = r.json()
            results = data.get("results", [])[:20]
            # Fetch popular tv
            r2 = await c.get(f"{TMDB_BASE}/tv/popular",
                             params={"api_key": TMDB_API_KEY, "language": "fr-FR"})
            tvs = r2.json().get("results", [])[:10]

        docs = []
        for i, m in enumerate(results):
            media_type = "tv" if m.get("media_type") == "tv" else "movie"
            docs.append({
                "tmdb_id": m.get("id"),
                "media_type": media_type,
                "title": m.get("title") or m.get("name") or "Sans titre",
                "original_title": m.get("original_title") or m.get("original_name"),
                "overview": m.get("overview"),
                "poster_path": m.get("poster_path"),
                "backdrop_path": m.get("backdrop_path"),
                "release_date": m.get("release_date") or m.get("first_air_date"),
                "vote_average": m.get("vote_average"),
                "genres": [],
                "video_url": None,
                "trailer_url": None,
                "is_featured": i < 5,
                "created_at": datetime.now(timezone.utc),
                "views": 0,
            })
        for m in tvs:
            docs.append({
                "tmdb_id": m.get("id"),
                "media_type": "tv",
                "title": m.get("name") or "Sans titre",
                "original_title": m.get("original_name"),
                "overview": m.get("overview"),
                "poster_path": m.get("poster_path"),
                "backdrop_path": m.get("backdrop_path"),
                "release_date": m.get("first_air_date"),
                "vote_average": m.get("vote_average"),
                "genres": [],
                "video_url": None,
                "trailer_url": None,
                "is_featured": False,
                "created_at": datetime.now(timezone.utc),
                "views": 0,
            })
        if docs:
            await db.catalog.insert_many(docs)
            logger.info(f"Seeded {len(docs)} catalog items from TMDB")
        await db.meta.insert_one({"_id": DEMO_SEED_KEY, "at": datetime.now(timezone.utc)})
    except Exception as e:
        logger.error(f"Seed demo failed: {e}")

@app.on_event("startup")
async def on_startup():
    try:
        await db.users.create_index("email", unique=True)
        await db.users.create_index("username_lower", unique=True)
        await db.catalog.create_index([("tmdb_id", 1), ("media_type", 1)])
        await db.catalog.create_index("media_type")
        await db.watchlist.create_index([("user_id", 1), ("media_id", 1)], unique=True)
    except Exception as e:
        logger.warning(f"Index creation: {e}")
    await seed_admin()
    # Seed demo data in background — don't block startup
    asyncio.create_task(seed_demo_catalog())

@app.on_event("shutdown")
async def on_shutdown():
    client.close()

# ────────────────────────────────────────────────────────────────────
# Mount + CORS
# ────────────────────────────────────────────────────────────────────
app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # cookies use SameSite=None+Secure; for prod replace with explicit origin
    allow_credentials=False,  # since we send Bearer token in localStorage too
    allow_methods=["*"],
    allow_headers=["*"],
)
