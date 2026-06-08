# MONFLIX — Product Requirements Document

## Original Problem Statement
> "Fait fonctionner mon site"

User uploaded `monflix.zip` — an existing PHP + MySQL streaming platform.
After clarification:
- ✅ Wants the site rebuilt in **React + FastAPI + MongoDB** (Emergent stack)
- ✅ Fresh database (no data migration from PHP version)
- ✅ TMDB API key provided: `c04dc2527d0065d04f351a5e2c53c405`
- ✅ Cloudflare Turnstile captcha on registration (site key + secret provided)
- ✅ No SMTP / no email verification on signup
- ✅ Test admin account requested

## Architecture
- **Frontend**: React (CRA), React Router, axios, @marsidev/react-turnstile, lucide-react
- **Backend**: FastAPI, motor (async MongoDB), bcrypt, PyJWT, httpx
- **Database**: MongoDB (`monflix_db`)
- **External APIs**: TMDB v3 (proxied), Cloudflare Turnstile siteverify

## User Personas
1. **Visitor** — browse home/catalog without login
2. **Member** — registered user; watchlist, content requests, watch
3. **Admin** — full catalog CRUD, view requests, statistics

## Core Features Implemented (Session 1 — Jan 2026)
- ✅ **Auth** : JWT-based register/login/logout/me; bcrypt; Cloudflare Turnstile gating registration; access_token stored in localStorage (`monflix_token`); seed admin idempotent
- ✅ **Catalog** : MongoDB-backed library; movies / tv / anime; featured flag; views counter; filtering by type/genre/q/sort; sections endpoint for home
- ✅ **TMDB Proxy** : search, movie/tv details (with credits/videos/images/similar), trending, popular, top_rated, genre list, discover
- ✅ **Home Page** : cinematic intro overlay, hero auto-carousel (6.5s), 5 sections (Tendances / Films récents / Séries récentes / Animés récents / Mieux notés), Request form
- ✅ **Catalog Pages** : `/films`, `/series`, `/animes` with search + sort filters
- ✅ **Detail Page** : poster + backdrop hero, metadata, genres, watchlist toggle, play
- ✅ **Watch Page** : YouTube embed / direct video / m3u8 / no-video banner with issue report
- ✅ **Watchlist** : add/remove/list; auth required
- ✅ **Content Requests** : users can request missing titles; admin views them
- ✅ **Admin Panel** : stats dashboard, TMDB autocomplete search (multi/movie/tv), one-click add to catalog, edit modal (title/video_url/trailer/overview/type/featured), delete, requests review
- ✅ **Cinematic Design** : Bebas Neue + DM Sans, dark theme with red/orange accents, glass-morphism nav, intro animation, hover micro-animations on cards
- ✅ **Seed** : on first start, fetches 30 trending+popular items from TMDB (idempotent via `meta.demo_v1_seeded` flag)

## Test Results (iteration_1)
- Backend: **100% (27/27 pytest)**
- Frontend: **~95%** (all flows OK except external Turnstile widget error 110200)

## Known Environmental Issue (NOT a code bug)
- ⚠️ **Cloudflare Turnstile widget error 110200** — the user's site key `0x4AAAAAADgaIG1ep-q7ej6q` was created without whitelisting the preview hostname.
- **Action required by user**: In Cloudflare dashboard → Turnstile → the site for this key, add `site-operationnel-2.preview.emergentagent.com` (or `*.preview.emergentagent.com`) to allowed hostnames. The backend secret verification is fully functional.

## Backlog / Future
### P1
- [ ] Whitelist preview domain in Cloudflare Turnstile (USER ACTION)
- [ ] Profile / Account page (avatar, change password)
- [ ] Continue watching (progress tracking)

### P2
- [ ] Watch parties (websockets) — was in PHP version
- [ ] Live chat room — was in PHP version
- [ ] Seasons/episodes for TV shows (currently single-watch URL)
- [ ] Comments / reviews per title
- [ ] Recommendations engine

### P3
- [ ] CSV import of legacy data (if user later exports MySQL)
- [ ] Better SEO meta per title page
- [ ] PWA install

## Iteration 2 — Jan 2026
### Added
- ✅ **Wavewatch iframe streaming** — Each movie/episode page embeds `https://wwembed.wavewatch.top/api/v1/streaming/ww-movie-{tmdb_id}` (or `ww-tv-{tmdb_id}-s{n}-e{n}`). Download tab switches to `/download/...` URL.
- ✅ **Episode selector** — For TV/anime, page loads TMDB seasons + episodes via new `/api/tmdb/tv/{id}/season/{n}` endpoint, with thumbnail cards and S/E switcher.
- ✅ **Live TV page (`/live`)** — Full integration of livewatch.top API with 6 sections via backend proxy `/api/live/{section}`:
  - Chaînes TV (9700+ channels)
  - DaddyTV
  - Sports
  - Football
  - BossTV
  - Programme (TV guide)
  Each section has search, country/category filters, click-to-play modal with iframe, multi-stream picker for matches.
- ✅ **Cinematic intro on every reload** — removed sessionStorage gate.

### Test Results (iteration_2.json)
- Backend: **37/37 cumulative (10 new + 27 carry-over) ✅**
- Frontend: **~95%** — all new flows verified

### Known minor items (non-blocking)
- 9700+ channels rendered without virtualization → could optimize with react-window for low-end devices
- LiveWatch in-memory cache is 60s, single-worker only

## Iteration 3 — Jan 2026
### Added
- ✅ **Episode selector moved to series detail page** (`/title/:id`). Each episode card is a `Link` to `/watch/:id?s=X&e=Y`. The WatchPage no longer has the selector — clean focused player.
- ✅ **Full user dashboard `/account`** restored matching original PHP design:
  - Hero with avatar/username/email/badges (Membre, Administrateur)
  - 4 stat cards: Demandes, Acceptées, Watchlist, Non lues (polled every 30s)
  - 5 tabs: **Notifications**, **Mes demandes**, **Watchlist**, **Activité**, **Paramètres**
  - Settings sub-sections: Mon compte, Préférences notifications (4 toggles), Sécurité (change password), Zone dangereuse (delete account)
- ✅ **Admin dashboard enhanced** — 5 tabs:
  - **Catalogue** (TMDB autocomplete + CRUD)
  - **Demandes** (status filters, accept/reject/in_review + reply text → notifies user automatically)
  - **Utilisateurs** (list, promote/demote admin, delete)
  - **Diffusion** (broadcast notification to all users)
  - **Activité** (journal of all user activity)
- ✅ **SupportGate** — Required affiliate-click gate before ANY streaming or download iframe loads:
  - Locked: shows "Pour lancer la lecture" panel with `Lock` icon + explanation + "Soutenir & débloquer le lecteur" button
  - On click: opens affiliate URL `https://www.effectivecpmnetwork.com/be5g01549?key=6e1af5602b6e696c58c911d1f5cbfcc6` in new tab, sets `monflix_support_unlock_until` in localStorage for 6h, unlocks iframe
  - Green strip shown when unlocked with remaining time countdown
  - Persists across reloads (until 6h expires)
- ✅ **Notif bell** in navbar with unread badge (polled)
- ✅ **Backend endpoints added**: /account/profile, /password, /prefs, /stats, /requests, /activity, /track, DELETE /account, /notifications + /read-all + /:id/read, /admin/users/:id/role, DELETE /admin/users/:id, /admin/requests/:id, /admin/notifications (broadcast), /admin/activity

### Test Results (iteration_3.json)
- Backend: **58/58 cumulative (21 new + 37 carry-over) ✅**
- Frontend: **~95%** — all functional flows pass

## Iteration 4 — Jan 2026 (TMDB Browse + MediaActionModal)
### Added
- ✅ **Full TMDB catalog browse** — `/films` (1.14M+ films), `/series`, `/animes` (270+ pages) all driven directly from TMDB
  - Pagination with first/prev/next/last + page jump (cap 500 = TMDB limit)
  - Categories: Populaires / Mieux notés / À l'affiche / Tendances (movies+tv) — Populaires/Mieux notés/Récents (anime)
  - Genre filter, debounced search across TMDB
  - 1,145,729 movies + 273,886 series + 6,725 anime accessible
- ✅ **TMDB detail pages** (no Mongo dependency required):
  - `/tmdb/movie/:id` — backdrop hero, poster, cast (8), trailers (YouTube embeds), similar
  - `/tmdb/tv/:id` — same + seasons grid
  - `/tmdb/tv/:id/season/:n` — episode list with thumbnails + Watch/Download per episode
  - `/tmdb/anime/:id` — uses TV layout with "Animé" branding
- ✅ **MediaActionModal** — single source for Regarder/Télécharger:
  - Modal overlay with title + subtitle
  - Wraps **SupportGate** (affiliate gate)
  - On unlock: wwembed iframe + "Ouvrir nouvel onglet" + "Télécharger" links
  - Reused on TmdbCard (movie), TmdbDetailMoviePage, TmdbDetailSeasonPage
- ✅ **Watchlist auto-create from TMDB** — `POST /api/watchlist {tmdb_id, media_type, title, ...}` now auto-creates the catalog row and adds to watchlist in one shot (idempotent)
- ✅ Backend endpoints: `/api/tmdb/anime/list`, `/api/tmdb/now_playing`, extended `/api/watchlist` POST

### Test Results (iteration_4.json)
- Backend: **69/69 cumulative (11 new + 58 carry-over) ✅**
- Frontend: **~95%** — all functional flows pass

## Iteration 5 — Jan 2026 (Polish: pub partout / pas de timer / responsive)
### Changes
- ✅ **SupportGate sans persistance** — chaque clic sur Regarder/Télécharger redéclenche la pub. Plus de localStorage `monflix_support_unlock_until` (clé jamais écrite). Per-instance state uniquement.
- ✅ **SupportGate sur Live TV** — chaque clic sur une chaîne (TV/DaddyTV/BossTV/Sports/Football) ouvre le PlayerModal avec la SupportGate avant l'iframe livewatch
- ✅ **Boutons Regarder/Télécharger retirés des cartes TMDB** sur /films /series /animes — uniquement visibles sur les pages de détail. Carte = simple Link
- ✅ **Limite 500 pages retirée** de la pagination — TMDB total réel affiché (57287 pour Films Populaires). Message d'erreur gracieux si TMDB rejette une page hors-limite
- ✅ **Footer supprimé** entièrement (Layout sans <Footer />)
- ✅ **Responsive 100%** — overhaul des media queries (<=900px et <=700px) :
  - Navbar mobile : burger, user-chip compact, notif-bell réduite
  - Hero mobile : mask vertical, contenu centré, actions stack column
  - Cards-grid : 2-3 colonnes à 390px
  - Detail page : poster centré 180px, actions full-width
  - Modals : max-height 96vh + scroll vertical, max-width 100% sur mobile
  - Support gate mobile : padding réduit, btn full-width
  - Pagination : labels masqués, info wrap
  - Live grid : 2 colonnes mobile
  - Episode rows : stack vertical
  - Iframes : aspect-ratio 16/9 maintenu sur tout viewport

### Test Results (iteration_5.json)
- Backend : **69/69 ✅** (régression sans changement)
- Frontend : **100% des 9 items spec validés** sur desktop 1920px, tablette 768px, mobile 390px — zéro overflow horizontal, iframes responsive

## Iteration 6 — Jan 2026 (Performance + Branding)
### Changes
- ✅ **Live TV pagination** : 48 chaînes par page côté client (réduction de **9720 → 48 DOM nodes**, chargement **2.97s** au lieu de plusieurs secondes de freeze). Filtres et changement d'onglet réinitialisent à page 1.
- ✅ **Hero redesigné** : backdrop full-width, gradient vertical + radial accent, badge avec point pulsant, contenu en bas-gauche. Plus jamais "vide".
- ✅ **Logo TMDB du titre** : nouveau champ `logo_path` dans `/api/tmdb/movie/:id` et `/tmdb/tv/:id` (priorité fr → en → null), affiché dans le hero + dans les fiches détail (film et série). Fallback au texte si pas de logo. Catalog featured items enrichis lazy + persistés en MongoDB.
- ✅ Messages d'erreur en français pour les fiches TMDB introuvables

### Test Results (iteration_6.json)
- Backend : **74/74 ✅** (5 nouveaux + 69 carry-over)
- Frontend : **100% des 11 items spec validés**

## Iteration 7 — Jan 2026 (Adult filter, Random, Chat)
### Added
- ✅ **Filtre adulte/18+** sur tous les endpoints LiveWatch (`/api/live/{channels,daddy,sports,football,bosstv}`) — supprime catégories et chaînes contenant `xxx`, `adult`, `18+`, `porn`, `erotic`, `sex` (case-insensitive). Aucune source 18+ visible côté utilisateur.
- ✅ **Mode aléatoire** :
  - Backend : `GET /api/random?type=movie|tv|null` retourne un titre TMDB random depuis le pool trending+popular avec lien direct vers la fiche
  - Frontend : composant `<RandomPickButton>` (variants block + inline) avec bouton gradient animé "🎲 Surprise — Tirage au sort"
  - Bannière dédiée sur l'accueil entre Films et Séries
- ✅ **Chat en direct global** :
  - Backend : `GET /api/chat`, `POST /api/chat` (rate-limit 2s/user), `DELETE /api/chat/{id}` admin
  - Frontend : page `/chat` avec polling 4s, avatar utilisateur, badge admin, suppression admin, prompt connexion si anonyme. Lien "CHAT" dans la navbar
- ✅ Bug timezone Motor/Mongo corrigé (testing agent) — chat rate-limit retourne désormais 429 au lieu de 500

### Test Results (iteration_7.json)
- Backend : **87/88 ✅** (1 skipped — non-admin DELETE 403 path bloqué par Turnstile)
- Frontend : **100% des items spec validés**

### Différé pour sessions futures (trop volumineux pour une session)
- ⏳ Watch parties (sync vidéo multi-utilisateurs via WebSocket)
- ⏳ Upload vidéo admin chunked
- ⏳ Multi-profils par compte (style Netflix)
- ⏳ Reset password (nécessite SMTP — choisi NON par l'utilisateur initialement)
