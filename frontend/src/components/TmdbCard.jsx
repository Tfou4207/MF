import React from "react";
import { Link } from "react-router-dom";
import { Star } from "lucide-react";
import { tmdbImg } from "../lib/api";

/**
 * TmdbCard — clean poster card. NO inline Watch/Download buttons here.
 * Watch & Download are reachable only from the detail page (per request).
 */
export default function TmdbCard({ item, mediaType }) {
  if (!item) return null;
  const mt = mediaType || (item.media_type === "tv" ? "tv" : item.title ? "movie" : "tv");
  const title = item.title || item.name;
  const year = (item.release_date || item.first_air_date || "").slice(0, 4);
  const poster = item.poster_path ? tmdbImg(item.poster_path, "w342") : null;
  const detailLink = mt === "movie" ? `/tmdb/movie/${item.id}` : `/tmdb/tv/${item.id}`;
  const typeLabel = mt === "tv" ? "Série" : mt === "anime" ? "Animé" : "Film";

  return (
    <Link to={detailLink} className="card tmdb-card" data-testid={`tmdb-card-${mt}-${item.id}`}>
      <div className="card-poster">
        {poster ? (
          <img src={poster} alt={title} loading="lazy" />
        ) : (
          <div className="card-poster-ph">{title}</div>
        )}
        {item.vote_average ? (
          <div className="card-badge">
            <Star size={11} fill="currentColor" /> {item.vote_average.toFixed(1)}
          </div>
        ) : null}
        <div className="card-type-badge">{typeLabel}</div>
      </div>
      <div className="card-info">
        <div className="card-title">{title}</div>
        <div className="card-meta">{year}</div>
      </div>
    </Link>
  );
}
