import React, { useEffect, useState } from "react";
import { useParams, useNavigate, Link, useLocation } from "react-router-dom";
import { Play, Download, ArrowLeft, Star, Clock, Calendar, Plus, Check } from "lucide-react";
import api, { formatApiError, tmdbImg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import MediaActionModal from "../components/MediaActionModal";
import TmdbCard from "../components/TmdbCard";

export default function TmdbDetailMoviePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [modal, setModal] = useState(null);
  const [inWatchlist, setInWatchlist] = useState(false);

  useEffect(() => {
    setData(null);
    window.scrollTo(0, 0);
    api.get(`/tmdb/movie/${id}`).then((r) => setData(r.data)).catch((e) => setErr(formatApiError(e)));
  }, [id]);

  // Check watchlist via tmdb_id by searching catalog
  useEffect(() => {
    if (!user?.id) return;
    api.get("/watchlist").then((r) => {
      setInWatchlist((r.data.items || []).some((x) => x.tmdb_id === parseInt(id, 10) && x.media_type === "movie"));
    }).catch(() => {});
  }, [id, user]);

  const ensureCatalogItem = async () => null; // no longer needed, watchlist auto-creates

  const toggleWatchlist = async () => {
    if (!user?.id) { navigate("/login", { state: { from: location.pathname } }); return; }
    try {
      if (inWatchlist) {
        const r = await api.get("/watchlist");
        const it = (r.data.items || []).find((x) => x.tmdb_id === parseInt(id, 10) && x.media_type === "movie");
        if (it) {
          await api.delete(`/watchlist/${it.id}`);
          setInWatchlist(false);
          toast.info("Retiré de votre liste");
        }
      } else {
        await api.post("/watchlist", {
          tmdb_id: data.id,
          media_type: "movie",
          title: data.title,
          original_title: data.original_title,
          overview: data.overview,
          poster_path: data.poster_path,
          backdrop_path: data.backdrop_path,
          release_date: data.release_date,
          vote_average: data.vote_average,
          genres: (data.genres || []).map((g) => g.name),
          runtime: data.runtime,
        });
        setInWatchlist(true);
        toast.success("Ajouté à votre liste");
      }
    } catch (e) { toast.error(formatApiError(e)); }
  };

  if (err) return <div className="page"><div className="empty-state"><h2>Film introuvable</h2><p>Ce contenu n&apos;est pas disponible sur TMDB ou a été supprimé.</p></div></div>;
  if (!data) return <div className="page"><div className="loading-screen"><div className="spinner" /></div></div>;

  const bg = data.backdrop_path ? tmdbImg(data.backdrop_path, "original") : (data.poster_path ? tmdbImg(data.poster_path, "w1280") : null);
  const poster = data.poster_path ? tmdbImg(data.poster_path, "w500") : null;
  const year = data.release_date ? new Date(data.release_date).getFullYear() : "";
  const trailers = (data.videos?.results || []).filter((v) => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser"));
  const cast = (data.credits?.cast || []).slice(0, 8);
  const similar = (data.similar?.results || []).slice(0, 10);

  return (
    <div className="page" data-testid="tmdb-movie-detail">
      <div className="detail-hero">
        <div className="detail-bg" style={{ backgroundImage: bg ? `url(${bg})` : "linear-gradient(135deg, #1a0f1a, #251828)" }} />
        <div className="detail-content">
          <div className="detail-poster">
            {poster ? <img src={poster} alt={data.title} /> : <div className="card-poster-ph" style={{ height: "100%" }}>{data.title}</div>}
          </div>
          <div>
            <button onClick={() => navigate(-1)} className="btn-ghost" style={{ marginBottom: 16, display: "inline-flex", alignItems: "center", gap: 6 }} data-testid="back-btn">
              <ArrowLeft size={14} /> Retour
            </button>
            <div className="hero-badge">Film</div>
            {data.logo_path ? (
              <div className="detail-logo-wrap" data-testid="detail-logo">
                <img src={tmdbImg(data.logo_path, "w500")} alt={data.title} className="detail-logo" />
              </div>
            ) : (
              <h1 className="detail-title">{data.title}</h1>
            )}
            {data.tagline && <div style={{ fontStyle: "italic", color: "var(--muted)", marginBottom: 12 }}>« {data.tagline} »</div>}
            <div className="detail-meta">
              {data.vote_average ? <span style={{ color: "var(--gold)", fontWeight: 600 }}><Star size={14} fill="currentColor" style={{ verticalAlign: "middle", marginRight: 4 }} />{data.vote_average.toFixed(1)}</span> : null}
              {year && <><span style={{ opacity: 0.4 }}>•</span><span><Calendar size={12} style={{ verticalAlign: "middle" }} /> {year}</span></>}
              {data.runtime && <><span style={{ opacity: 0.4 }}>•</span><span><Clock size={12} style={{ verticalAlign: "middle" }} /> {data.runtime} min</span></>}
              {data.original_title && data.original_title !== data.title && <><span style={{ opacity: 0.4 }}>•</span><span style={{ fontStyle: "italic" }}>{data.original_title}</span></>}
            </div>
            {data.genres && data.genres.length > 0 && (
              <div className="detail-genres">
                {data.genres.map((g) => <span key={g.id} className="genre-chip">{g.name}</span>)}
              </div>
            )}
            <p className="detail-overview">{data.overview || "Aucune description disponible."}</p>
            <div className="detail-actions">
              <button className="btn-play" onClick={() => setModal("stream")} data-testid="detail-watch-btn">
                <Play size={16} fill="currentColor" /> Regarder
              </button>
              <button className="btn-info" onClick={() => setModal("download")} data-testid="detail-download-btn">
                <Download size={16} /> Télécharger
              </button>
              <button className="btn-info" onClick={toggleWatchlist} data-testid="detail-watchlist-btn">
                {inWatchlist ? <><Check size={16} /> Dans ma liste</> : <><Plus size={16} /> Ma liste</>}
              </button>
            </div>
          </div>
        </div>
      </div>

      {cast.length > 0 && (
        <section className="section" data-testid="detail-cast">
          <div className="section-header"><div><div className="section-eyebrow">● Distribution</div><h2 className="section-title">Casting principal</h2></div></div>
          <div className="cast-row">
            {cast.map((c) => (
              <div key={c.id} className="cast-card">
                <div className="cast-avatar">
                  {c.profile_path ? <img src={tmdbImg(c.profile_path, "w185")} alt="" loading="lazy" /> : <div className="card-poster-ph" style={{ width: "100%", height: "100%", borderRadius: "50%" }}>{c.name?.slice(0,2)}</div>}
                </div>
                <div className="cast-name">{c.name}</div>
                <div className="cast-role">{c.character}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {trailers.length > 0 && (
        <section className="section" data-testid="detail-trailers">
          <div className="section-header"><div><div className="section-eyebrow">● Bandes-annonces</div><h2 className="section-title">Vidéos</h2></div></div>
          <div className="trailers-grid">
            {trailers.slice(0, 3).map((v) => (
              <div key={v.id} className="trailer-card">
                <iframe
                  title={v.name}
                  src={`https://www.youtube.com/embed/${v.key}?rel=0`}
                  allow="encrypted-media; picture-in-picture"
                  allowFullScreen
                  frameBorder="0"
                />
                <div className="trailer-name">{v.name}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {similar.length > 0 && (
        <section className="section" data-testid="detail-similar">
          <div className="section-header"><div><div className="section-eyebrow">● Vous aimerez aussi</div><h2 className="section-title">Films similaires</h2></div></div>
          <div className="cards-row">
            {similar.map((s) => <TmdbCard key={s.id} item={s} mediaType="movie" />)}
          </div>
        </section>
      )}

      <MediaActionModal
        open={!!modal}
        onClose={() => setModal(null)}
        mode={modal || "stream"}
        title={data.title}
        subtitle={year ? `Film • ${year}` : "Film"}
        mediaType="movie"
        tmdbId={data.id}
      />
    </div>
  );
}
