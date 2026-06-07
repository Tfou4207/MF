import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api, { formatApiError } from "../lib/api";
import MediaCard from "../components/MediaCard";

const FILTER_OPTS = [
  { v: "recent", label: "Récents" },
  { v: "popular", label: "Populaires" },
  { v: "rating", label: "Mieux notés" },
];

export default function CatalogPage({ type, eyebrow, title }) {
  const [params, setParams] = useSearchParams();
  const sort = params.get("sort") || "recent";
  const q = params.get("q") || "";
  const [items, setItems] = useState(null);
  const [err, setErr] = useState(null);
  const [search, setSearch] = useState(q);

  useEffect(() => {
    setItems(null);
    const query = { sort, limit: 80 };
    if (type) query.type = type;
    if (q) query.q = q;
    api.get("/catalog", { params: query })
      .then((r) => setItems(r.data.items))
      .catch((e) => setErr(formatApiError(e)));
  }, [type, sort, q]);

  const debouncedSearch = useMemo(() => {
    let timer;
    return (val) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const p = new URLSearchParams(params);
        if (val) p.set("q", val); else p.delete("q");
        setParams(p);
      }, 400);
    };
  }, [params, setParams]);

  const onSearch = (v) => {
    setSearch(v);
    debouncedSearch(v);
  };

  return (
    <div className="page" data-testid={`catalog-page-${type || "all"}`}>
      <section className="section">
        <div className="section-header">
          <div>
            <div className="section-eyebrow">{eyebrow}</div>
            <h1 className="section-title">{title}</h1>
          </div>
        </div>

        <div style={{ display: "flex", gap: 12, marginBottom: 24, flexWrap: "wrap", alignItems: "center" }}>
          <input
            className="field-input"
            style={{ maxWidth: 320 }}
            placeholder="Rechercher..."
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            data-testid="catalog-search-input"
          />
          <div style={{ display: "flex", gap: 8 }}>
            {FILTER_OPTS.map((opt) => (
              <button
                key={opt.v}
                className={`filter-chip ${sort === opt.v ? "active" : ""}`}
                onClick={() => {
                  const p = new URLSearchParams(params);
                  p.set("sort", opt.v);
                  setParams(p);
                }}
                data-testid={`filter-${opt.v}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {err && <div className="alert-error">{err}</div>}

        {!items ? (
          <div className="loading-screen"><div className="spinner" /></div>
        ) : items.length === 0 ? (
          <div className="empty-state" data-testid="catalog-empty">
            <h2>Aucun résultat</h2>
            <p>Aucun titre ne correspond à votre recherche. Essayez un autre terme ou consultez les catégories.</p>
          </div>
        ) : (
          <div className="cards-grid" data-testid="catalog-grid">
            {items.map((it) => <MediaCard key={it.id} item={it} />)}
          </div>
        )}
      </section>
    </div>
  );
}
