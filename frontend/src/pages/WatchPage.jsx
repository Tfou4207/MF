import React, { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate, useSearchParams, Link } from "react-router-dom";
import { ArrowLeft, Download, Play, ExternalLink, Send } from "lucide-react";
import api, { formatApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import SupportGate from "../components/SupportGate";

const WW_BASE = "https://wwembed.wavewatch.top/api/v1";

function buildWavewatchUrls({ media_type, tmdb_id, season, episode }) {
  if (!tmdb_id) return null;
  if (media_type === "movie") {
    return {
      stream: `${WW_BASE}/streaming/ww-movie-${tmdb_id}`,
      download: `${WW_BASE}/download/ww-movie-${tmdb_id}`,
    };
  }
  if (!season || !episode) return null;
  return {
    stream: `${WW_BASE}/streaming/ww-tv-${tmdb_id}-s${season}-e${episode}`,
    download: `${WW_BASE}/download/ww-tv-${tmdb_id}-s${season}-e${episode}`,
  };
}

export default function WatchPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const [item, setItem] = useState(null);
  const [err, setErr] = useState(null);
  const [mode, setMode] = useState("stream");
  const [reqOpen, setReqOpen] = useState(false);
  const [note, setNote] = useState("");

  const urlSeason = parseInt(params.get("s") || "", 10) || null;
  const urlEpisode = parseInt(params.get("e") || "", 10) || null;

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
      season: urlSeason || 1,
      episode: urlEpisode || 1,
    });
  }, [item, urlSeason, urlEpisode]);

  // Track watch start
  useEffect(() => {
    if (item && user?.id) {
      api.post("/account/track", {
        action: "watch_started",
        meta: {
          media_id: item.id, title: item.title, media_type: item.media_type,
          season: urlSeason, episode: urlEpisode,
        },
      }).catch(() => {});
    }
  }, [item, user, urlSeason, urlEpisode]);

  const sendIssueReport = async () => {
    if (!user || !user.id) {
      toast.error("Connectez-vous pour signaler un problème");
      return;
    }
    try {
      await api.post("/requests", {
        title: `[Problème lecture] ${item.title}${isTv && urlSeason ? ` S${urlSeason}E${urlEpisode}` : ""}`,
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

  // For TV, require season+episode in URL — redirect to detail if missing
  if (isTv && (!urlSeason || !urlEpisode)) {
    return (
      <div className="watch-wrap" data-testid="watch-page">
        <div style={{ padding: "16px 48px 0", maxWidth: 1400, margin: "0 auto" }}>
          <button onClick={() => navigate(`/title/${item.id}`)} className="btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: 6 }} data-testid="watch-back-btn">
            <ArrowLeft size={14} /> Retour aux épisodes
          </button>
        </div>
        <div className="no-video-banner" data-testid="no-episode-selected">
          <h2>Choisissez un épisode</h2>
          <p>Sélectionnez un épisode depuis la page de la série pour lancer la lecture.</p>
          <Link to={`/title/${item.id}`} className="btn-nav" style={{ marginTop: 18, display: "inline-flex" }}>
            Voir les épisodes
          </Link>
        </div>
      </div>
    );
  }

  const hasTmdb = !!item.tmdb_id;
  const canStream = hasTmdb && urls;

  return (
    <div className="watch-wrap" data-testid="watch-page">
      <div style={{ padding: "16px 48px 0", maxWidth: 1400, margin: "0 auto" }}>
        <button
          onClick={() => navigate(isTv ? `/title/${item.id}` : -1)}
          className="btn-ghost"
          style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          data-testid="watch-back-btn"
        >
          <ArrowLeft size={14} /> {isTv ? "Retour aux épisodes" : "Retour"}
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
        </div>
      </div>

      <div style={{ maxWidth: 1400, margin: "0 auto", padding: "0 48px" }}>
        <SupportGate
          title={mode === "stream" ? "Pour lancer la lecture" : "Pour télécharger"}
        >
          <div className="watch-player" data-testid="watch-player" style={{ marginTop: 12 }}>
            {canStream ? (
              <iframe
                key={`${mode}-${urls.stream}`}
                title={item.title}
                src={mode === "stream" ? urls.stream : urls.download}
                allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                referrerPolicy="origin"
                frameBorder="0"
              />
            ) : (
              <div className="no-video-banner" data-testid="no-video-banner">
                <h2>Source non disponible</h2>
                <p>
                  {!hasTmdb
                    ? "Ce contenu n'a pas d'identifiant TMDB lié — la source de streaming ne peut pas être générée."
                    : "Source introuvable pour cet épisode."}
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
          {canStream && (
            <div style={{ display: "flex", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
              <a
                href={mode === "stream" ? urls.stream : urls.download}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost"
                data-testid="watch-external-link"
              >
                <ExternalLink size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
                Ouvrir dans un nouvel onglet
              </a>
              <a
                href={urls.download}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost"
                data-testid="watch-download-link"
              >
                <Download size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
                Télécharger
              </a>
            </div>
          )}
        </SupportGate>
      </div>

      <div className="watch-info">
        <h1 data-testid="watch-title">
          {item.title}
          {isTv && (
            <span style={{ color: "var(--accent)", marginLeft: 14, fontSize: "1.2rem", letterSpacing: 1 }}>
              · S{urlSeason}E{urlEpisode}
            </span>
          )}
        </h1>
        <div className="meta">
          {item.release_date && <span>{new Date(item.release_date).getFullYear()}</span>}
          {item.vote_average ? <span> · ★ {item.vote_average.toFixed(1)}</span> : null}
          {isTv ? <> · {item.media_type === "anime" ? "Animé" : "Série"}</> : " · Film"}
        </div>
        <p style={{ marginTop: 18, color: "rgba(240,236,228,0.75)", lineHeight: 1.7 }}>{item.overview}</p>
        <div style={{ marginTop: 22, display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link to={`/title/${item.id}`} className="btn-ghost" data-testid="watch-details-link">Voir les détails</Link>
        </div>
      </div>
    </div>
  );
}
