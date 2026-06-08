import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Play, Download, Star } from "lucide-react";
import { tmdbImg } from "../lib/api";
import MediaActionModal from "./MediaActionModal";

/**
 * TmdbCard — shows a TMDB result (movie or tv) with Watch/Download quick buttons.
 *
 * Props:
 *   - item: TMDB raw object
 *   - mediaType: 'movie' | 'tv' | 'anime'  (overrides item.media_type)
 */
export default function TmdbCard({ item, mediaType }) {
  const [modal, setModal] = useState(null); // 'stream' | 'download' | null

  if (!item) return null;
  const mt = mediaType || (item.media_type === "tv" ? "tv" : item.title ? "movie" : "tv");
  const title = item.title || item.name;
  const year = (item.release_date || item.first_air_date || "").slice(0, 4);
  const poster = item.poster_path ? tmdbImg(item.poster_path, "w342") : null;
  const detailLink = mt === "movie" ? `/tmdb/movie/${item.id}` : `/tmdb/tv/${item.id}`;
  const typeLabel = mt === "tv" ? "Série" : mt === "anime" ? "Animé" : "Film";

  return (
    <>
      <div className="card tmdb-card" data-testid={`tmdb-card-${mt}-${item.id}`}>
        <Link to={detailLink} className="card-poster" style={{ display: "block" }}>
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
        </Link>
        <div className="card-info">
          <Link to={detailLink}><div className="card-title">{title}</div></Link>
          <div className="card-meta" style={{ marginBottom: 8 }}>{year}</div>
          {mt === "movie" && (
            <div className="card-quick-actions">
              <button
                type="button"
                className="card-quick-btn"
                onClick={(e) => { e.preventDefault(); setModal("stream"); }}
                data-testid={`tmdb-card-watch-${item.id}`}
                title="Regarder"
              >
                <Play size={13} fill="currentColor" /> Regarder
              </button>
              <button
                type="button"
                className="card-quick-btn card-quick-btn-alt"
                onClick={(e) => { e.preventDefault(); setModal("download"); }}
                data-testid={`tmdb-card-download-${item.id}`}
                title="Télécharger"
              >
                <Download size={13} /> Télécharger
              </button>
            </div>
          )}
          {mt !== "movie" && (
            <Link to={detailLink} className="card-quick-btn card-quick-btn-full" data-testid={`tmdb-card-seasons-${item.id}`}>
              <Play size={13} fill="currentColor" /> Voir les épisodes
            </Link>
          )}
        </div>
      </div>

      {mt === "movie" && (
        <MediaActionModal
          open={!!modal}
          onClose={() => setModal(null)}
          mode={modal || "stream"}
          title={title}
          subtitle={year ? `Film • ${year}` : "Film"}
          mediaType="movie"
          tmdbId={item.id}
        />
      )}
    </>
  );
}
