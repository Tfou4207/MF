import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { tmdbImg } from "../lib/api";
import api, { formatApiError } from "../lib/api";

/**
 * EpisodeSelector — used inline on the SERIES / ANIME detail page
 *
 * Props:
 *  - tmdbId
 *  - mediaId (catalog id)
 *  - mediaType ('tv' | 'anime')
 */
export default function EpisodeSelector({ tmdbId, mediaId, mediaType }) {
  const [tv, setTv] = useState(null);
  const [season, setSeason] = useState(1);
  const [episodes, setEpisodes] = useState([]);
  const [err, setErr] = useState(null);
  const [loadingEps, setLoadingEps] = useState(false);

  useEffect(() => {
    if (!tmdbId) return;
    api.get(`/tmdb/tv/${tmdbId}`)
      .then((r) => {
        setTv(r.data);
        const valid = (r.data.seasons || []).filter((s) => s.season_number > 0);
        if (valid.length > 0) setSeason(valid[0].season_number);
      })
      .catch((e) => setErr(formatApiError(e)));
  }, [tmdbId]);

  useEffect(() => {
    if (!tmdbId || !season) return;
    setEpisodes([]);
    setLoadingEps(true);
    api.get(`/tmdb/tv/${tmdbId}/season/${season}`)
      .then((r) => setEpisodes(r.data.episodes || []))
      .catch(() => setEpisodes([]))
      .finally(() => setLoadingEps(false));
  }, [tmdbId, season]);

  if (err) return <div className="alert-error">{err}</div>;
  if (!tv) return <div className="loading-screen" style={{ minHeight: 120 }}><div className="spinner" /></div>;

  const seasons = (tv.seasons || []).filter((s) => s.season_number > 0);

  return (
    <div className="episode-selector" data-testid="detail-episode-selector">
      <div className="ep-row">
        <label className="field-label">Choisir une saison</label>
        <select
          className="field-input"
          value={season}
          onChange={(e) => setSeason(parseInt(e.target.value, 10))}
          data-testid="season-select"
        >
          {seasons.length === 0 && <option value={1}>Saison 1</option>}
          {seasons.map((s) => (
            <option key={s.id || s.season_number} value={s.season_number}>
              {s.name} — {s.episode_count} épisodes
            </option>
          ))}
        </select>
      </div>

      <div className="ep-list" data-testid="episode-list">
        {loadingEps ? (
          <div style={{ color: "var(--muted)", padding: 16 }}>Chargement des épisodes...</div>
        ) : episodes.length === 0 ? (
          <div style={{ color: "var(--muted)", padding: 16 }}>Aucun épisode disponible pour cette saison.</div>
        ) : (
          episodes.map((ep) => (
            <Link
              key={ep.id}
              to={`/watch/${mediaId}?s=${season}&e=${ep.episode_number}`}
              className="ep-card"
              data-testid={`ep-card-${season}-${ep.episode_number}`}
            >
              <div className="ep-card-thumb">
                {ep.still_path ? (
                  <img src={tmdbImg(ep.still_path, "w300")} alt="" loading="lazy" />
                ) : (
                  <div className="ep-card-thumb-ph">EP {ep.episode_number}</div>
                )}
                <div className="ep-num">E{ep.episode_number}</div>
              </div>
              <div className="ep-card-body">
                <div className="ep-card-title">{ep.name || `Épisode ${ep.episode_number}`}</div>
                {ep.overview && (
                  <div className="ep-card-overview">
                    {ep.overview.slice(0, 110)}{ep.overview.length > 110 ? "..." : ""}
                  </div>
                )}
                <div className="ep-card-meta">
                  {ep.air_date && <span>{ep.air_date}</span>}
                  {ep.vote_average ? <span>★ {ep.vote_average.toFixed(1)}</span> : null}
                  {ep.runtime ? <span>{ep.runtime} min</span> : null}
                </div>
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
