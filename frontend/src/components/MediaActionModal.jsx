import React, { useEffect } from "react";
import { X, Play, Download, ExternalLink } from "lucide-react";
import SupportGate from "./SupportGate";

const WW_BASE = "https://wwembed.wavewatch.top/api/v1";

export function buildWavewatchUrls({ media_type, tmdb_id, season, episode }) {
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

/**
 * MediaActionModal
 *
 * Props:
 *   - open: boolean
 *   - onClose: () => void
 *   - mode: 'stream' | 'download'
 *   - title: string
 *   - subtitle?: string (e.g. "Saison 1 — Épisode 3")
 *   - mediaType: 'movie' | 'tv'
 *   - tmdbId: number
 *   - season?: number
 *   - episode?: number
 */
export default function MediaActionModal({ open, onClose, mode, title, subtitle, mediaType, tmdbId, season, episode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  const urls = buildWavewatchUrls({
    media_type: mediaType === "anime" ? "tv" : mediaType,
    tmdb_id: tmdbId,
    season,
    episode,
  });

  const src = urls ? (mode === "stream" ? urls.stream : urls.download) : null;
  const downloadHref = urls?.download;

  return (
    <div className="live-modal-overlay" onClick={onClose} data-testid="media-action-modal">
      <div className="live-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 1100 }}>
        <div className="live-modal-header">
          <div>
            <div className="live-modal-title">
              {mode === "stream" ? <Play size={14} style={{ verticalAlign: "middle", marginRight: 8 }} /> : <Download size={14} style={{ verticalAlign: "middle", marginRight: 8 }} />}
              {mode === "stream" ? "Regarder" : "Télécharger"} — {title}
            </div>
            {subtitle && <div style={{ fontSize: ".78rem", color: "var(--muted)", marginTop: 4 }}>{subtitle}</div>}
          </div>
          <button className="live-modal-close" onClick={onClose} aria-label="Fermer" data-testid="media-modal-close">
            <X size={18} />
          </button>
        </div>
        <div style={{ padding: "20px" }}>
          {!src ? (
            <div className="no-video-banner" style={{ margin: 0 }}>
              <h2>Source non disponible</h2>
              <p>Ce contenu n&apos;a pas pu être lié à une source de streaming.</p>
            </div>
          ) : (
            <SupportGate
              title={mode === "stream" ? "Pour lancer la lecture" : "Pour accéder au téléchargement"}
            >
              <div className="live-modal-player" style={{ borderRadius: 12, overflow: "hidden", marginBottom: 14 }} data-testid="media-modal-player">
                <iframe
                  key={src}
                  title={title}
                  src={src}
                  allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                  referrerPolicy="origin"
                  frameBorder="0"
                />
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <a
                  href={src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-ghost"
                  data-testid="media-modal-external"
                >
                  <ExternalLink size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
                  Ouvrir dans un nouvel onglet
                </a>
                {downloadHref && mode === "stream" && (
                  <a href={downloadHref} target="_blank" rel="noopener noreferrer" className="btn-ghost" data-testid="media-modal-download-link">
                    <Download size={14} style={{ verticalAlign: "middle", marginRight: 6 }} /> Télécharger
                  </a>
                )}
              </div>
            </SupportGate>
          )}
        </div>
      </div>
    </div>
  );
}
