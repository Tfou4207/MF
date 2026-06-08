import React, { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Star, Calendar, Tv as TvIcon, Plus, Check, Play } from "lucide-react";
import api, { formatApiError, tmdbImg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import TmdbCard from "../components/TmdbCard";

/**
 * TV (and anime) detail page — shows all seasons.
 * Episodes are reached via /tmdb/tv/:id/season/:n
 */
export default function TmdbDetailTvPage({ asAnime = false }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [inWatchlist, setInWatchlist] = useState(false);

  const mediaType = asAnime ? "anime" : "tv";

  useEffect(() => {
    setData(null);
    window.scrollTo(0, 0);
    api.get(`/tmdb/tv/${id}`).then((r) => setData(r.data)).catch((e) => setErr(formatApiError(e)));
  }, [id]);

  useEffect(() => {
    if (!user?.id) return;
    api.get("/watchlist").then((r) => {
      setInWatchlist((r.data.items || []).some((x) => x.tmdb_id === parseInt(id, 10) && (x.media_type === "tv" || x.media_type === "anime")));
    }).catch(() => {});
  }, [id, user]);

  const toggleWatchlist = async () => {
    if (!user?.id) { navigate("/login"); return; }
    try {
      if (inWatchlist) {
        const r = await api.get("/watchlist");
        const it = (r.data.items || []).find((x) => x.tmdb_id === parseInt(id, 10) && (x.media_type === "tv" || x.media_type === "anime"));
        if (it) {
          await api.delete(`/watchlist/${it.id}`);
          setInWatchlist(false);
          toast.info("Retiré de votre liste");
        }
      } else {
        await api.post("/watchlist", {
          tmdb_id: data.id,
          media_type: mediaType,
          title: data.name,
          original_title: data.original_name,
          overview: data.overview,
          poster_path: data.poster_path,
          backdrop_path: data.backdrop_path,
          release_date: data.first_air_date,
          vote_average: data.vote_average,
          genres: (data.genres || []).map((g) => g.name),
        });
        setInWatchlist(true);
        toast.success("Ajouté à votre liste");
      }
    } catch (e) { toast.error(formatApiError(e)); }
  };

  if (err) return <div className="page"><div className="empty-state"><h2>Contenu introuvable</h2><p>Cette série/animé n&apos;est pas disponible sur TMDB.</p></div></div>;
  if (!data) return <div className="page"><div className="loading-screen"><div className="spinner" /></div></div>;

  const bg = data.backdrop_path ? tmdbImg(data.backdrop_path, "original") : (data.poster_path ? tmdbImg(data.poster_path, "w1280") : null);
  const poster = data.poster_path ? tmdbImg(data.poster_path, "w500") : null;
  const year = data.first_air_date ? new Date(data.first_air_date).getFullYear() : "";
  const lastYear = data.last_air_date ? new Date(data.last_air_date).getFullYear() : "";
  const seasons = (data.seasons || []).filter((s) => s.season_number > 0);
  const cast = (data.credits?.cast || []).slice(0, 8);
  const similar = (data.similar?.results || []).slice(0, 10);

  return (
    <div className="page" data-testid="tmdb-tv-detail">
      <div className="detail-hero">
        <div className="detail-bg" style={{ backgroundImage: bg ? `url(${bg})` : "linear-gradient(135deg, #1a0f1a, #251828)" }} />
        <div className="detail-content">
          <div className="detail-poster">
            {poster ? <img src={poster} alt={data.name} /> : <div className="card-poster-ph" style={{ height: "100%" }}>{data.name}</div>}
          </div>
          <div>
            <button onClick={() => navigate(-1)} className="btn-ghost" style={{ marginBottom: 16, display: "inline-flex", alignItems: "center", gap: 6 }} data-testid="back-btn">
              <ArrowLeft size={14} /> Retour
            </button>
            <div className="hero-badge">{asAnime ? "Animé" : "Série"}</div>
            {data.logo_path ? (
              <div className="detail-logo-wrap" data-testid="detail-logo">
                <img src={tmdbImg(data.logo_path, "w500")} alt={data.name} className="detail-logo" />
              </div>
            ) : (
              <h1 className="detail-title">{data.name}</h1>
            )}
            {data.tagline && <div style={{ fontStyle: "italic", color: "var(--muted)", marginBottom: 12 }}>« {data.tagline} »</div>}
            <div className="detail-meta">
              {data.vote_average ? <span style={{ color: "var(--gold)", fontWeight: 600 }}><Star size={14} fill="currentColor" style={{ verticalAlign: "middle", marginRight: 4 }} />{data.vote_average.toFixed(1)}</span> : null}
              {year && <><span style={{ opacity: 0.4 }}>•</span><span><Calendar size={12} style={{ verticalAlign: "middle" }} /> {year}{lastYear && lastYear !== year ? ` – ${lastYear}` : ""}</span></>}
              {data.number_of_seasons ? <><span style={{ opacity: 0.4 }}>•</span><span><TvIcon size={12} style={{ verticalAlign: "middle" }} /> {data.number_of_seasons} saison{data.number_of_seasons > 1 ? "s" : ""}</span></> : null}
              {data.number_of_episodes ? <><span style={{ opacity: 0.4 }}>•</span><span>{data.number_of_episodes} épisode{data.number_of_episodes > 1 ? "s" : ""}</span></> : null}
              {data.original_name && data.original_name !== data.name && <><span style={{ opacity: 0.4 }}>•</span><span style={{ fontStyle: "italic" }}>{data.original_name}</span></>}
            </div>
            {data.genres && data.genres.length > 0 && (
              <div className="detail-genres">
                {data.genres.map((g) => <span key={g.id} className="genre-chip">{g.name}</span>)}
              </div>
            )}
            <p className="detail-overview">{data.overview || "Aucune description disponible."}</p>
            <div className="detail-actions">
              {seasons.length > 0 && (
                <Link to={`/tmdb/tv/${data.id}/season/${seasons[0].season_number}`} className="btn-play" data-testid="detail-watch-first">
                  <Play size={16} fill="currentColor" /> Commencer la {seasons[0].season_number === 1 ? "S01E01" : `Saison ${seasons[0].season_number}`}
                </Link>
              )}
              <button className="btn-info" onClick={toggleWatchlist} data-testid="detail-watchlist-btn">
                {inWatchlist ? <><Check size={16} /> Dans ma liste</> : <><Plus size={16} /> Ma liste</>}
              </button>
            </div>
          </div>
        </div>
      </div>

      {seasons.length > 0 && (
        <section className="section" data-testid="tv-seasons-section">
          <div className="section-header"><div><div className="section-eyebrow">● Saisons</div><h2 className="section-title">{seasons.length} saison{seasons.length > 1 ? "s" : ""}</h2></div></div>
          <div className="seasons-grid" data-testid="seasons-grid">
            {seasons.map((s) => (
              <Link
                key={s.id || s.season_number}
                to={`/tmdb/tv/${data.id}/season/${s.season_number}`}
                className="season-card"
                data-testid={`season-card-${s.season_number}`}
              >
                <div className="season-poster">
                  {s.poster_path ? (
                    <img src={tmdbImg(s.poster_path, "w342")} alt={s.name} loading="lazy" />
                  ) : poster ? (
                    <img src={poster} alt={s.name} />
                  ) : (
                    <div className="card-poster-ph">S{s.season_number}</div>
                  )}
                  <div className="season-num">S{String(s.season_number).padStart(2, "0")}</div>
                </div>
                <div className="season-body">
                  <div className="season-name">{s.name}</div>
                  <div className="season-meta">
                    {s.episode_count} épisode{s.episode_count > 1 ? "s" : ""}
                    {s.air_date && <> · {new Date(s.air_date).getFullYear()}</>}
                  </div>
                  {s.overview && <div className="season-overview">{s.overview.slice(0, 120)}{s.overview.length > 120 ? "..." : ""}</div>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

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

      {similar.length > 0 && (
        <section className="section" data-testid="detail-similar">
          <div className="section-header"><div><div className="section-eyebrow">● Vous aimerez aussi</div><h2 className="section-title">{asAnime ? "Animés similaires" : "Séries similaires"}</h2></div></div>
          <div className="cards-row">
            {similar.map((s) => <TmdbCard key={s.id} item={s} mediaType={mediaType} />)}
          </div>
        </section>
      )}
    </div>
  );
}
