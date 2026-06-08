import React, { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Play, Plus, Check, Star, ArrowLeft, Clock, Tv as TvIcon } from "lucide-react";
import api, { formatApiError, tmdbImg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import EpisodeSelector from "../components/EpisodeSelector";

export default function DetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const [item, setItem] = useState(null);
  const [err, setErr] = useState(null);
  const [inWatchlist, setInWatchlist] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setItem(null);
    api.get(`/catalog/${id}`).then((r) => setItem(r.data)).catch((e) => setErr(formatApiError(e)));
  }, [id]);

  useEffect(() => {
    if (!user || !user.id) return;
    api.get("/watchlist").then((r) => {
      setInWatchlist((r.data.items || []).some((x) => x.id === id));
    }).catch(() => {});
  }, [id, user]);

  const toggleWatchlist = async () => {
    if (!user || !user.id) {
      toast.error("Connectez-vous pour ajouter à votre liste");
      navigate("/login");
      return;
    }
    setBusy(true);
    try {
      if (inWatchlist) {
        await api.delete(`/watchlist/${id}`);
        setInWatchlist(false);
        toast.info("Retiré de votre liste");
      } else {
        await api.post("/watchlist", { media_id: id });
        setInWatchlist(true);
        toast.success("Ajouté à votre liste");
      }
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setBusy(false);
    }
  };

  if (err) return <div className="page"><div className="empty-state" data-testid="detail-error"><h2>Erreur</h2><p>{err}</p><Link to="/" className="btn-nav" style={{ marginTop: 16, display: "inline-flex" }}>Retour</Link></div></div>;
  if (!item) return <div className="page"><div className="loading-screen"><div className="spinner" /></div></div>;

  const bg = item.backdrop_path ? tmdbImg(item.backdrop_path, "original") : (item.poster_path ? tmdbImg(item.poster_path, "w1280") : null);
  const poster = item.poster_path ? tmdbImg(item.poster_path, "w500") : null;
  const year = item.release_date ? new Date(item.release_date).getFullYear() : "";
  const typeLabel = item.media_type === "tv" ? "Série" : item.media_type === "anime" ? "Animé" : "Film";
  const isTv = item.media_type === "tv" || item.media_type === "anime";

  return (
    <div className="page" data-testid="detail-page">
      <div className="detail-hero">
        <div className="detail-bg" style={{ backgroundImage: bg ? `url(${bg})` : "linear-gradient(135deg, #1a0f1a, #251828)" }} />
        <div className="detail-content">
          <div className="detail-poster">
            {poster ? <img src={poster} alt={item.title} /> : <div className="card-poster-ph" style={{ height: "100%" }}>{item.title}</div>}
          </div>
          <div>
            <button
              onClick={() => navigate(-1)}
              className="btn-ghost"
              style={{ marginBottom: 16, display: "inline-flex", alignItems: "center", gap: 6 }}
              data-testid="detail-back-btn"
            >
              <ArrowLeft size={14} /> Retour
            </button>
            <div className="hero-badge">{typeLabel}</div>
            <h1 className="detail-title">{item.title}</h1>
            <div className="detail-meta">
              {item.vote_average ? (
                <span style={{ color: "var(--gold)", fontWeight: 600 }}>
                  <Star size={14} fill="currentColor" style={{ verticalAlign: "middle", marginRight: 4 }} />
                  {item.vote_average.toFixed(1)}
                </span>
              ) : null}
              {year && <><span style={{ opacity: 0.4 }}>•</span><span>{year}</span></>}
              {item.runtime && <><span style={{ opacity: 0.4 }}>•</span><span><Clock size={12} style={{ verticalAlign: "middle" }} /> {item.runtime} min</span></>}
              {item.original_title && item.original_title !== item.title && <><span style={{ opacity: 0.4 }}>•</span><span style={{ fontStyle: "italic" }}>{item.original_title}</span></>}
            </div>
            {item.genres && item.genres.length > 0 && (
              <div className="detail-genres">
                {item.genres.map((g, i) => <span key={i} className="genre-chip">{g}</span>)}
              </div>
            )}
            <p className="detail-overview">{item.overview || "Aucune description disponible."}</p>
            <div className="detail-actions">
              {!isTv && (
                <button
                  className="btn-play"
                  onClick={() => navigate(`/watch/${item.id}`)}
                  data-testid="detail-play-btn"
                >
                  <Play size={16} fill="currentColor" /> Regarder
                </button>
              )}
              <button
                className="btn-info"
                onClick={toggleWatchlist}
                disabled={busy}
                data-testid="detail-watchlist-btn"
              >
                {inWatchlist ? <><Check size={16} /> Dans ma liste</> : <><Plus size={16} /> Ma liste</>}
              </button>
            </div>
          </div>
        </div>
      </div>

      {isTv && item.tmdb_id && (
        <section className="detail-tv-section" data-testid="detail-tv-section">
          <h2 className="detail-tv-title">
            <TvIcon size={20} style={{ verticalAlign: "middle", marginRight: 10, color: "var(--accent)" }} />
            Épisodes
          </h2>
          <EpisodeSelector
            tmdbId={item.tmdb_id}
            mediaId={item.id}
            mediaType={item.media_type}
          />
        </section>
      )}
    </div>
  );
}
