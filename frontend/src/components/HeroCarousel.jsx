import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Play, Info, Star, Calendar } from "lucide-react";
import { tmdbImg } from "../lib/api";

export default function HeroCarousel({ items }) {
  const [idx, setIdx] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    if (!items || items.length <= 1) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % items.length), 7500);
    return () => clearInterval(t);
  }, [items]);

  if (!items || items.length === 0) {
    return (
      <div className="hero" data-testid="hero-empty">
        <div className="hero-empty-inner">
          <div className="logo" style={{ fontSize: "3rem" }}>MON<span>FLIX</span></div>
          <div style={{ color: "var(--muted)", letterSpacing: 3, fontSize: ".9rem" }}>VOTRE UNIVERS CINÉMA</div>
        </div>
      </div>
    );
  }

  return (
    <div className="hero" data-testid="hero-carousel">
      {items.map((it, i) => {
        const bg = it.backdrop_path ? tmdbImg(it.backdrop_path, "original") : (it.poster_path ? tmdbImg(it.poster_path, "w1280") : null);
        const logo = it.logo_path ? tmdbImg(it.logo_path, "w500") : null;
        const year = (it.release_date || "").slice(0, 4);
        const isTv = it.media_type === "tv" || it.media_type === "anime";
        const detailLink = it.tmdb_id
          ? (isTv ? `/tmdb/tv/${it.tmdb_id}` : `/tmdb/movie/${it.tmdb_id}`)
          : `/title/${it.id}`;
        const typeLabel = it.media_type === "tv" ? "Série" : it.media_type === "anime" ? "Animé" : "Film";

        return (
          <div key={it.id} className={`hero-slide ${i === idx ? "active" : ""}`}>
            <div className="hero-bg" style={{ backgroundImage: bg ? `url(${bg})` : "linear-gradient(135deg, #1a0f1a, #251828)" }} />
            <div className="hero-overlay" />
            <div className="hero-noise" />
            <div className="hero-content">
              <div className="hero-badge">
                <span className="hero-badge-pulse" /> {typeLabel} en avant
              </div>
              {logo ? (
                <div className="hero-logo-wrap" data-testid={`hero-logo-${it.id}`}>
                  <img src={logo} alt={it.title} className="hero-logo" />
                </div>
              ) : (
                <h1 className="hero-title">{it.title}</h1>
              )}
              <div className="hero-meta">
                {it.vote_average ? (
                  <span className="rating">
                    <Star size={14} fill="currentColor" style={{ verticalAlign: "middle", marginRight: 4 }} />
                    {it.vote_average.toFixed(1)}
                  </span>
                ) : null}
                {year && (<>
                  <span className="dot" />
                  <span><Calendar size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />{year}</span>
                </>)}
                {it.genres && it.genres.length > 0 && (<>
                  <span className="dot" />
                  <span>{it.genres.slice(0, 2).join(" · ")}</span>
                </>)}
              </div>
              {it.overview && <p className="hero-desc">{it.overview}</p>}
              <div className="hero-actions">
                <button className="btn-play" onClick={() => navigate(detailLink)} data-testid={`hero-play-${it.id}`}>
                  <Play size={16} fill="currentColor" /> Voir la fiche
                </button>
                <button className="btn-info" onClick={() => navigate(detailLink)} data-testid={`hero-info-${it.id}`}>
                  <Info size={16} /> Plus d&apos;infos
                </button>
              </div>
            </div>
          </div>
        );
      })}

      <div className="hero-dots">
        {items.map((_, i) => (
          <button
            key={i}
            className={`hero-dot ${i === idx ? "active" : ""}`}
            onClick={() => setIdx(i)}
            aria-label={`Slide ${i + 1}`}
            data-testid={`hero-dot-${i}`}
          />
        ))}
      </div>
    </div>
  );
}
