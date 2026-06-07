import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { formatApiError } from "../lib/api";
import MediaCard from "../components/MediaCard";

export default function WatchlistPage() {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    api.get("/watchlist").then((r) => setItems(r.data.items)).catch((e) => setErr(formatApiError(e)));
  }, []);

  return (
    <div className="page" data-testid="watchlist-page">
      <section className="section">
        <div className="section-header">
          <div>
            <div className="section-eyebrow">● Votre bibliothèque</div>
            <h1 className="section-title">Ma liste</h1>
          </div>
        </div>

        {err && <div className="alert-error">{err}</div>}
        {!items && !err && <div className="loading-screen"><div className="spinner" /></div>}
        {items && items.length === 0 && (
          <div className="empty-state" data-testid="watchlist-empty">
            <h2>Votre liste est vide</h2>
            <p>Ajoutez des films, séries ou animés à votre liste pour les retrouver ici.</p>
            <Link to="/" className="btn-nav" style={{ marginTop: 18, display: "inline-flex" }}>Explorer le catalogue</Link>
          </div>
        )}
        {items && items.length > 0 && (
          <div className="cards-grid" data-testid="watchlist-grid">
            {items.map((it) => <MediaCard key={it.id} item={it} />)}
          </div>
        )}
      </section>
    </div>
  );
}
