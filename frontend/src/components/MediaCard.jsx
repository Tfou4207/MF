import React from "react";
import { Link } from "react-router-dom";
import { Play, Star, Plus } from "lucide-react";
import { tmdbImg } from "../lib/api";

export default function MediaCard({ item, onAdd }) {
  if (!item) return null;
  const poster = item.poster_path ? tmdbImg(item.poster_path, "w342") : null;
  const year = item.release_date ? new Date(item.release_date).getFullYear() : "";
  const typeLabel = item.media_type === "tv" ? "Série" : item.media_type === "anime" ? "Animé" : "Film";

  // If item has a TMDB id, link to the rich TMDB detail page;
  // otherwise fall back to the internal catalog detail page.
  const tmdbLink = item.tmdb_id
    ? (item.media_type === "tv" || item.media_type === "anime")
      ? `/tmdb/tv/${item.tmdb_id}`
      : `/tmdb/movie/${item.tmdb_id}`
    : `/title/${item.id}`;

  return (
    <Link to={tmdbLink} className="card" data-testid={`card-${item.id}`}>
      <div className="card-poster">
        {poster ? (
          <img src={poster} alt={item.title} loading="lazy" />
        ) : (
          <div className="card-poster-ph">{item.title}</div>
        )}
        {item.vote_average ? (
          <div className="card-badge">
            <Star size={11} fill="currentColor" /> {item.vote_average.toFixed(1)}
          </div>
        ) : null}
        <div className="card-type-badge">{typeLabel}</div>
        <div className="card-overlay">
          <button
            className="card-overlay-btn"
            onClick={(e) => {
              e.preventDefault();
              window.location.href = `/title/${item.id}`;
            }}
            aria-label="Voir"
            data-testid={`card-play-${item.id}`}
          >
            <Play size={18} fill="currentColor" />
          </button>
          {onAdd && (
            <button
              className="card-overlay-btn"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onAdd(item);
              }}
              aria-label="Ajouter à ma liste"
              data-testid={`card-add-${item.id}`}
            >
              <Plus size={20} />
            </button>
          )}
        </div>
      </div>
      <div className="card-info">
        <div className="card-title">{item.title}</div>
        <div className="card-meta">{year || ""}</div>
      </div>
    </Link>
  );
}
