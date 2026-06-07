import React, { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Download, Play, Film, Tv as TvIcon, ExternalLink, Send } from "lucide-react";
import api, { formatApiError, tmdbImg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";

const WW_BASE = "https://wwembed.wavewatch.top/api/v1";

function buildWavewatchUrls({ media_type, tmdb_id, season, episode }) {
  if (!tmdb_id) return null;
  if (media_type === "movie") {
    return {
      stream: `${WW_BASE}/streaming/ww-movie-${tmdb_id}`,
      download: `${WW_BASE}/download/ww-movie-${tmdb_id}`,
    };
  }
  // tv / anime → require season + episode
  if (!season || !episode) return null;
  return {
    stream: `${WW_BASE}/streaming/ww-tv-${tmdb_id}-s${season}-e${episode}`,
    download: `${WW_BASE}/download/ww-tv-${tmdb_id}-s${season}-e${episode}`,
  };
}

function EpisodeSelector({ tmdbId, value, onChange }) {
  const [tv, setTv] = useState(null);
  const [season, setSeason] = useState(value?.season || 1);
  const [episode, setEpisode] = useState(value?.episode || 1);
  const [episodes, setEpisodes] = useState([]);
  const [err, setErr] = useState(null);

  useEffect(() => {
    if (!tmdbId) return;
    api.get(`/tmdb/tv/${tmdbId}`).then((r) => setTv(r.data)).catch((e) => setErr(formatApiError(e)));
  }, [tmdbId]);

  useEffect(() => {
    if (!tmdbId || !season) return;
    setEpisodes([]);
    api.get(`/tmdb/tv/${tmdbId}/season/${season}`)
      .then((r) => setEpisodes(r.data.episodes || []))
      .catch(() => setEpisodes([]));
  }, [tmdbId, season]);

  useEffect(() => {
    onChange?.({ season, episode });
  }, [season, episode]); // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return <div className="alert-error">{err}</div>;
  if (!tv) return <div className="loading-screen" style={{ minHeight: 100 }}><div className="spinner" /></div>;

  const seasons = (tv.seasons || []).filter((s) => s.season_number > 0);

  return (
    <div className="episode-selector" data-testid="episode-selector">
      <div className="ep-row">
        <label className="field-label">Saison</label>
        <select
          className="field-input"
          value={season}
          onChange={(e) => { setSeason(parseInt(e.target.value, 10)); setEpisode(1); }}
          data-testid="season-select"
        >
          {seasons.length === 0 && <option value={1}>Saison 1</option>}
          {seasons.map((s) => (
            <option key={s.id || s.season_number} value={s.season_number}>
              {s.name} ({s.episode_count} ép.)
            </option>
          ))}
        </select>
      </div>

      <div className="ep-list" data-testid="episode-list">
        {episodes.length === 0 ? (
          <div style={{ color: "var(--muted)", padding: 12, fontSize: ".88rem" }}>Chargement des épisodes...</div>
        ) : (
          episodes.map((ep) => (
            <button
              key={ep.id}
              type="button"
              className={`ep-card ${ep.episode_number === episode ? "active" : ""}`}
              onClick={() => setEpisode(ep.episode_number)}
              data-testid={`ep-card-${ep.episode_number}`}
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
                {ep.overview && <div className="ep-card-overview">{ep.overview.slice(0, 110)}{ep.overview.length > 110 ? "..." : ""}</div>}
                <div className="ep-card-meta">
                  {ep.air_date && <span>{ep.air_date}</span>}
                  {ep.vote_average ? <span>★ {ep.vote_average.toFixed(1)}</span> : null}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

export default function WatchPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const [item, setItem] = useState(null);
  const [err, setErr] = useState(null);
  const [epState, setEpState] = useState({ season: 1, episode: 1 });
  const [mode, setMode] = useState("stream"); // 'stream' | 'download'
  const [reqOpen, setReqOpen] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    setItem(null);
    api.get(`/catalog/${id}`).then((r) => setItem(r.data)).catch((e) => setErr(formatApiError(e)));
  }, [id]);

  const isTv = item && (item.media_type === "tv" || item.media_type === "anime");

  const urls = useMemo(() => {
    if (!item) return null;
    return buildWavewatchUrls({
      media_type: item.media_type === "anime" ? "tv" : item.media_type,
      tmdb_id: item.tmdb_id,
      season: epState.season,
      episode: epState.episode,
    });
  }, [item, epState]);

  const sendIssueReport = async () => {
    if (!user || !user.id) {
      toast.error("Connectez-vous pour signaler un problème");
      return;
    }
    try {
      await api.post("/requests", {
        title: `[Problème lecture] ${item.title}${isTv ? ` S${epState.season}E${epState.episode}` : ""}`,
        media_type: item.media_type,
        year: item.release_date ? parseInt(item.release_date.slice(0, 4), 10) : null,
        note: note || "Problème de lecture signalé par l'utilisateur",
      });
      toast.success("Signalement envoyé, merci !");
      setReqOpen(false);
      setNote("");
    } catch (e) {
      toast.error(formatApiError(e));
    }
  };

  if (err) return <div className="page"><div className="empty-state"><h2>Erreur</h2><p>{err}</p></div></div>;
  if (!item) return <div className="watch-wrap"><div className="loading-screen"><div className="spinner" /></div></div>;

  const hasTmdb = !!item.tmdb_id;
  const canStream = hasTmdb && urls;

  return (
    <div className="watch-wrap" data-testid="watch-page">
      <div style={{ padding: "16px 48px 0", maxWidth: 1400, margin: "0 auto" }}>
        <button onClick={() => navigate(-1)} className="btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: 6 }} data-testid="watch-back-btn">
          <ArrowLeft size={14} /> Retour
        </button>
      </div>

      <div style={{ padding: "12px 48px", maxWidth: 1400, margin: "0 auto" }}>
        <div className="watch-tabs">
          <button
            className={`watch-tab ${mode === "stream" ? "active" : ""}`}
            onClick={() => setMode("stream")}
            data-testid="watch-mode-stream"
          >
            <Play size={14} fill="currentColor" /> Streaming
          </button>
          <button
            className={`watch-tab ${mode === "download" ? "active" : ""}`}
            onClick={() => setMode("download")}
            data-testid="watch-mode-download"
          >
            <Download size={14} /> Téléchargement
          </button>
          {canStream && (
            <a
              href={mode === "stream" ? urls.stream : urls.download}
              target="_blank"
              rel="noopener noreferrer"
              className="watch-tab"
              style={{ marginLeft: "auto" }}
              data-testid="watch-external-link"
            >
              <ExternalLink size={14} /> Ouvrir dans un nouvel onglet
            </a>
          )}
        </div>
      </div>

      <div className="watch-player" data-testid="watch-player">
        {canStream ? (
          <iframe
            key={`${mode}-${urls.stream}`}
            title={item.title}
            src={mode === "stream" ? urls.stream : urls.download}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="origin"
            frameBorder="0"
          />
        ) : (
          <div className="no-video-banner" data-testid="no-video-banner">
            <h2>Source non disponible</h2>
            <p>
              {!hasTmdb
                ? "Ce contenu n'a pas d'identifiant TMDB lié — la source de streaming ne peut pas être générée. L'administrateur peut le ré-ajouter via la recherche TMDB."
                : "Sélectionnez une saison et un épisode pour lancer la lecture."}
            </p>
            {user && user.id && (
              <div style={{ marginTop: 20 }}>
                {!reqOpen ? (
                  <button className="btn-nav" onClick={() => setReqOpen(true)} data-testid="report-issue-btn">
                    <Send size={14} /> Signaler / demander
                  </button>
                ) : (
                  <div style={{ maxWidth: 480, margin: "0 auto", textAlign: "left" }}>
                    <textarea className="field-input" placeholder="Décrivez le problème (optionnel)" rows={3} value={note} onChange={(e) => setNote(e.target.value)} style={{ marginBottom: 10 }} data-testid="report-issue-textarea" />
                    <div style={{ display: "flex", gap: 10 }}>
                      <button className="btn-submit" style={{ flex: 1 }} onClick={sendIssueReport} data-testid="report-issue-submit">Envoyer</button>
                      <button className="btn-ghost" onClick={() => setReqOpen(false)}>Annuler</button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="watch-info">
        <h1 data-testid="watch-title">
          {item.title}
          {isTv && <span style={{ color: "var(--accent)", marginLeft: 14, fontSize: "1.2rem", letterSpacing: 1 }}>· S{epState.season}E{epState.episode}</span>}
        </h1>
        <div className="meta">
          {item.release_date && <span>{new Date(item.release_date).getFullYear()}</span>}
          {item.vote_average ? <span> · ★ {item.vote_average.toFixed(1)}</span> : null}
          {isTv ? <> · {item.media_type === "anime" ? "Animé" : "Série"}</> : " · Film"}
        </div>

        {isTv && hasTmdb && (
          <EpisodeSelector
            tmdbId={item.tmdb_id}
            value={epState}
            onChange={setEpState}
          />
        )}

        <p style={{ marginTop: 18, color: "rgba(240,236,228,0.75)", lineHeight: 1.7 }}>{item.overview}</p>
        <div style={{ marginTop: 22, display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link to={`/title/${item.id}`} className="btn-ghost" data-testid="watch-details-link">Voir les détails</Link>
          {canStream && (
            <a href={urls.download} target="_blank" rel="noopener noreferrer" className="btn-ghost" data-testid="watch-download-link">
              <Download size={14} /> Télécharger
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
