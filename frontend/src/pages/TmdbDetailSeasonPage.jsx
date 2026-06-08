import React, { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Play, Download, Star, Calendar, Tv as TvIcon } from "lucide-react";
import api, { formatApiError, tmdbImg } from "../lib/api";
import MediaActionModal from "../components/MediaActionModal";

/**
 * Season detail page — lists all episodes with Watch/Download per episode.
 */
export default function TmdbDetailSeasonPage() {
  const { id, seasonNum } = useParams();
  const navigate = useNavigate();
  const [tv, setTv] = useState(null);
  const [season, setSeason] = useState(null);
  const [err, setErr] = useState(null);
  const [modal, setModal] = useState(null); // {mode, episode}

  useEffect(() => {
    window.scrollTo(0, 0);
    setSeason(null);
    api.get(`/tmdb/tv/${id}`).then((r) => setTv(r.data)).catch((e) => setErr(formatApiError(e)));
    api.get(`/tmdb/tv/${id}/season/${seasonNum}`).then((r) => setSeason(r.data)).catch((e) => setErr(formatApiError(e)));
  }, [id, seasonNum]);

  if (err) return <div className="page"><div className="empty-state"><h2>Erreur</h2><p>{err}</p></div></div>;
  if (!tv || !season) return <div className="page"><div className="loading-screen"><div className="spinner" /></div></div>;

  const bg = season.poster_path ? tmdbImg(season.poster_path, "w1280") : tv.backdrop_path ? tmdbImg(tv.backdrop_path, "original") : null;
  const poster = season.poster_path ? tmdbImg(season.poster_path, "w500") : tv.poster_path ? tmdbImg(tv.poster_path, "w500") : null;
  const seasons = (tv.seasons || []).filter((s) => s.season_number > 0);
  const episodes = season.episodes || [];

  return (
    <div className="page" data-testid="tmdb-season-detail">
      <div className="detail-hero" style={{ minHeight: "60vh" }}>
        <div className="detail-bg" style={{ backgroundImage: bg ? `url(${bg})` : "linear-gradient(135deg, #1a0f1a, #251828)" }} />
        <div className="detail-content">
          <div className="detail-poster">
            {poster ? <img src={poster} alt={season.name} /> : <div className="card-poster-ph" style={{ height: "100%" }}>{season.name}</div>}
          </div>
          <div>
            <button onClick={() => navigate(`/tmdb/tv/${id}`)} className="btn-ghost" style={{ marginBottom: 16, display: "inline-flex", alignItems: "center", gap: 6 }} data-testid="back-btn">
              <ArrowLeft size={14} /> Retour à la série
            </button>
            <div className="hero-badge"><TvIcon size={12} style={{ verticalAlign: "middle", marginRight: 4 }} /> {tv.name}</div>
            <h1 className="detail-title">{season.name}</h1>
            <div className="detail-meta">
              {season.air_date && <span><Calendar size={12} style={{ verticalAlign: "middle" }} /> {new Date(season.air_date).getFullYear()}</span>}
              <span style={{ opacity: 0.4 }}>•</span>
              <span>{episodes.length} épisode{episodes.length > 1 ? "s" : ""}</span>
              {season.vote_average ? <><span style={{ opacity: 0.4 }}>•</span><span style={{ color: "var(--gold)", fontWeight: 600 }}><Star size={12} fill="currentColor" style={{ verticalAlign: "middle" }} /> {season.vote_average.toFixed(1)}</span></> : null}
            </div>
            {season.overview && <p className="detail-overview" style={{ maxWidth: 720 }}>{season.overview}</p>}

            {seasons.length > 1 && (
              <div style={{ marginTop: 18 }}>
                <label className="field-label">Naviguer entre les saisons</label>
                <select
                  className="field-input"
                  style={{ maxWidth: 320 }}
                  value={seasonNum}
                  onChange={(e) => navigate(`/tmdb/tv/${id}/season/${e.target.value}`)}
                  data-testid="season-switcher"
                >
                  {seasons.map((s) => (
                    <option key={s.season_number} value={s.season_number}>
                      {s.name} ({s.episode_count} ép.)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </div>

      <section className="section" data-testid="episodes-section">
        <div className="section-header"><div><div className="section-eyebrow">● Épisodes</div><h2 className="section-title">{episodes.length} épisode{episodes.length > 1 ? "s" : ""}</h2></div></div>

        <div className="episodes-list" data-testid="episodes-list">
          {episodes.map((ep) => (
            <div key={ep.id} className="episode-row" data-testid={`episode-row-${ep.episode_number}`}>
              <div className="episode-thumb">
                {ep.still_path ? (
                  <img src={tmdbImg(ep.still_path, "w300")} alt="" loading="lazy" />
                ) : (
                  <div className="card-poster-ph" style={{ width: "100%", height: "100%" }}>E{ep.episode_number}</div>
                )}
                <div className="episode-num-overlay">E{String(ep.episode_number).padStart(2, "0")}</div>
              </div>
              <div className="episode-body">
                <div className="episode-head">
                  <h3 className="episode-title">{ep.name || `Épisode ${ep.episode_number}`}</h3>
                  <div className="episode-meta">
                    {ep.air_date && <span><Calendar size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />{ep.air_date}</span>}
                    {ep.vote_average ? <span style={{ color: "var(--gold)" }}><Star size={12} fill="currentColor" style={{ verticalAlign: "middle", marginRight: 3 }} />{ep.vote_average.toFixed(1)}</span> : null}
                    {ep.runtime ? <span>{ep.runtime} min</span> : null}
                  </div>
                </div>
                {ep.overview && (
                  <p className="episode-overview">{ep.overview}</p>
                )}
                <div className="episode-actions">
                  <button
                    type="button"
                    className="btn-play"
                    style={{ padding: "10px 20px", fontSize: ".8rem" }}
                    onClick={() => setModal({ mode: "stream", episode: ep })}
                    data-testid={`ep-watch-${ep.episode_number}`}
                  >
                    <Play size={14} fill="currentColor" /> Regarder
                  </button>
                  <button
                    type="button"
                    className="btn-info"
                    style={{ padding: "10px 20px", fontSize: ".8rem" }}
                    onClick={() => setModal({ mode: "download", episode: ep })}
                    data-testid={`ep-download-${ep.episode_number}`}
                  >
                    <Download size={14} /> Télécharger
                  </button>
                </div>
              </div>
            </div>
          ))}
          {episodes.length === 0 && (
            <div className="empty-state"><h2>Aucun épisode</h2><p>Cette saison n&apos;a pas d&apos;épisodes listés sur TMDB.</p></div>
          )}
        </div>
      </section>

      <MediaActionModal
        open={!!modal}
        onClose={() => setModal(null)}
        mode={modal?.mode || "stream"}
        title={`${tv.name} — ${modal?.episode?.name || ""}`}
        subtitle={modal?.episode ? `${season.name} • Épisode ${modal.episode.episode_number}` : ""}
        mediaType="tv"
        tmdbId={tv.id}
        season={parseInt(seasonNum, 10)}
        episode={modal?.episode?.episode_number}
      />
    </div>
  );
}
