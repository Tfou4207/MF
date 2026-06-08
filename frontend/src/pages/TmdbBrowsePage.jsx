import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import api, { formatApiError } from "../lib/api";
import TmdbCard from "../components/TmdbCard";
import Pagination from "../components/Pagination";

const CATEGORIES = {
  movie: [
    { key: "popular",     label: "Populaires", endpoint: "/tmdb/popular?type=movie" },
    { key: "top_rated",   label: "Mieux notés", endpoint: "/tmdb/top_rated?type=movie" },
    { key: "now_playing", label: "À l'affiche",  endpoint: "/tmdb/now_playing?type=movie" },
    { key: "trending",    label: "Tendances",    endpoint: "/tmdb/trending" },
  ],
  tv: [
    { key: "popular",     label: "Populaires",   endpoint: "/tmdb/popular?type=tv" },
    { key: "top_rated",   label: "Mieux notés",  endpoint: "/tmdb/top_rated?type=tv" },
    { key: "now_playing", label: "En cours",     endpoint: "/tmdb/now_playing?type=tv" },
    { key: "trending",    label: "Tendances",    endpoint: "/tmdb/trending" },
  ],
  anime: [
    { key: "popular",     label: "Populaires",   endpoint: "/tmdb/anime/list?sort=popularity.desc" },
    { key: "top_rated",   label: "Mieux notés",  endpoint: "/tmdb/anime/list?sort=vote_average.desc" },
    { key: "recent",      label: "Récents",      endpoint: "/tmdb/anime/list?sort=first_air_date.desc" },
  ],
};

export default function TmdbBrowsePage({ type, eyebrow, title }) {
  const [params, setParams] = useSearchParams();
  const cat = params.get("cat") || "popular";
  const page = parseInt(params.get("page") || "1", 10) || 1;
  const q = params.get("q") || "";
  const [search, setSearch] = useState(q);
  const [data, setData] = useState(null);
  const [genres, setGenres] = useState([]);
  const genreId = params.get("genre") || "";
  const [err, setErr] = useState(null);

  const cats = CATEGORIES[type] || CATEGORIES.movie;
  const tmdbType = type === "anime" ? "tv" : type;

  useEffect(() => {
    if (type === "anime") return;
    api.get(`/tmdb/genre/list?type=${tmdbType}`).then((r) => setGenres(r.data.genres || [])).catch(() => {});
  }, [type, tmdbType]);

  useEffect(() => {
    setData(null);
    setErr(null);

    let promise;
    if (q) {
      const tParam = type === "anime" ? "tv" : type;
      promise = api.get("/tmdb/search", { params: { q, type: tParam, page } });
    } else if (genreId) {
      const tParam = type === "anime" ? "tv" : type;
      const extra = type === "anime" ? "&sort=popularity.desc" : "";
      promise = api.get(`/tmdb/discover?type=${tParam}&genre=${genreId}&page=${page}${extra}`);
    } else {
      const catDef = cats.find((c) => c.key === cat) || cats[0];
      const sep = catDef.endpoint.includes("?") ? "&" : "?";
      promise = api.get(`${catDef.endpoint}${sep}page=${page}`);
    }
    promise.then((r) => setData(r.data)).catch((e) => {
      const msg = formatApiError(e);
      // TMDB hard-caps at page 500. Friendly message.
      if (msg && (msg.includes("Invalid page") || msg.includes("max at 500") || msg.includes("max of 500"))) {
        setErr("Cette page n'est pas disponible sur TMDB (limite à 500 pages par catégorie). Essayez une autre catégorie ou affinez la recherche.");
      } else {
        setErr(msg);
      }
    });
  }, [type, cat, page, q, genreId, cats]);

  const items = useMemo(() => {
    const results = data?.results || [];
    if (q) {
      // when search type=multi, items have media_type; only keep movie/tv as relevant
      return results.filter((r) => !r.media_type || r.media_type === "movie" || r.media_type === "tv");
    }
    return results;
  }, [data, q]);

  const totalPages = data?.total_pages || 1;
  const totalResults = data?.total_results || 0;

  const setQuery = (next) => {
    const p = new URLSearchParams(params);
    Object.entries(next).forEach(([k, v]) => {
      if (v === null || v === undefined || v === "") p.delete(k);
      else p.set(k, String(v));
    });
    setParams(p);
  };

  const debouncedSearch = useMemo(() => {
    let t;
    return (val) => {
      clearTimeout(t);
      t = setTimeout(() => setQuery({ q: val, page: 1 }), 400);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="page" data-testid={`tmdb-browse-${type}`}>
      <section className="section">
        <div className="section-header">
          <div>
            <div className="section-eyebrow">{eyebrow}</div>
            <h1 className="section-title">{title}</h1>
          </div>
          {totalResults > 0 && (
            <div style={{ color: "var(--muted)", fontSize: ".8rem" }}>
              {totalResults.toLocaleString("fr-FR")} résultats
            </div>
          )}
        </div>

        <div className="browse-filters">
          <div style={{ position: "relative", flex: "1 1 300px", minWidth: 220 }}>
            <Search size={14} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
            <input
              className="field-input"
              style={{ paddingLeft: 36 }}
              placeholder="Rechercher dans TMDB..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); debouncedSearch(e.target.value); }}
              data-testid="browse-search"
            />
          </div>
          {!q && genres.length > 0 && (
            <select
              className="field-input"
              style={{ maxWidth: 220 }}
              value={genreId}
              onChange={(e) => setQuery({ genre: e.target.value || null, page: 1, cat: null })}
              data-testid="browse-genre-select"
            >
              <option value="">Tous les genres</option>
              {genres.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          )}
        </div>

        {!q && !genreId && (
          <div className="filters-bar" style={{ padding: 0, marginBottom: 24 }}>
            {cats.map((c) => (
              <button
                key={c.key}
                className={`filter-chip ${cat === c.key ? "active" : ""}`}
                onClick={() => setQuery({ cat: c.key, page: 1 })}
                data-testid={`browse-cat-${c.key}`}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}

        {err && <div className="alert-error">{err}</div>}

        {!data && !err && <div className="loading-screen"><div className="spinner" /></div>}

        {data && items.length === 0 && (
          <div className="empty-state" data-testid="browse-empty">
            <h2>Aucun résultat</h2>
            <p>Modifiez votre recherche ou essayez une autre catégorie.</p>
          </div>
        )}

        {data && items.length > 0 && (
          <>
            <div className="cards-grid" data-testid="browse-grid">
              {items.map((it) => (
                <TmdbCard key={`${it.id}-${it.media_type || tmdbType}`} item={it} mediaType={type === "anime" ? "anime" : (it.media_type || tmdbType)} />
              ))}
            </div>
            <Pagination
              page={page}
              totalPages={totalPages}
              onChange={(p) => setQuery({ page: p })}
            />
          </>
        )}
      </section>
    </div>
  );
}
