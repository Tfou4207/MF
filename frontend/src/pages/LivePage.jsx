import React, { useEffect, useMemo, useState } from "react";
import { Search, X, Play, Radio, Trophy, Globe2, Calendar, Activity } from "lucide-react";
import api, { formatApiError } from "../lib/api";
import SupportGate from "../components/SupportGate";
import Pagination from "../components/Pagination";

const PAGE_SIZE = 48;

const TABS = [
  { key: "channels", label: "Chaînes TV", icon: Radio },
  { key: "daddy",    label: "DaddyTV",    icon: Globe2 },
  { key: "sports",   label: "Sports",     icon: Activity },
  { key: "football", label: "Football",   icon: Trophy },
  { key: "bosstv",   label: "BossTV",     icon: Trophy },
  { key: "info",     label: "Programme",  icon: Calendar },
];

function PlayerModal({ embed, title, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div className="live-modal-overlay" onClick={onClose} data-testid="live-player-modal">
      <div className="live-modal" onClick={(e) => e.stopPropagation()}>
        <div className="live-modal-header">
          <div className="live-modal-title">{title}</div>
          <button className="live-modal-close" onClick={onClose} aria-label="Fermer" data-testid="live-modal-close">
            <X size={18} />
          </button>
        </div>
        <div style={{ padding: 20 }}>
          <SupportGate title="Pour regarder cette chaîne">
            <div className="live-modal-player" style={{ borderRadius: 12, overflow: "hidden" }}>
              <iframe
                src={embed}
                title={title}
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                allowFullScreen
                frameBorder="0"
                referrerPolicy="origin"
              />
            </div>
          </SupportGate>
        </div>
      </div>
    </div>
  );
}

function ChannelCard({ ch, onPlay, source }) {
  const cats = ch.categories || (ch.category ? [ch.category] : []);
  return (
    <button className="live-card" onClick={onPlay} data-testid={`live-card-${source}-${ch.id}`}>
      <div className="live-card-thumb">
        <div className="live-card-thumb-inner">
          <Play size={28} fill="currentColor" />
        </div>
        <div className="live-card-country">{ch.country || "—"}</div>
      </div>
      <div className="live-card-body">
        <div className="live-card-name">{ch.name}</div>
        <div className="live-card-cats">
          {cats.slice(0, 2).map((c, i) => <span key={i} className="live-chip">{c}</span>)}
        </div>
      </div>
    </button>
  );
}

function MatchCard({ m, onPlay, type }) {
  const isLive = !!m.is_live;
  return (
    <button className="live-match-card" onClick={onPlay} data-testid={`live-match-${type}-${m.id}`}>
      <div className="live-match-head">
        {isLive && <span className="live-pulse">● LIVE</span>}
        <span className="live-match-league">{m.league || m.sport || "—"}</span>
        {m.time_label && <span className="live-match-time">{m.time_label}</span>}
        {m.time && !m.time_label && <span className="live-match-time">{m.time}</span>}
      </div>
      <div className="live-match-body">
        <div className="live-match-team">
          {m.home_logo || m.home_badge ? <img src={m.home_logo || m.home_badge} alt="" loading="lazy" /> : <div className="live-match-team-ph" />}
          <span>{m.home}</span>
        </div>
        <div className="live-match-score">
          {(m.home_score != null && m.away_score != null) ? (
            <div className="live-score">{m.home_score} <span>—</span> {m.away_score}</div>
          ) : (
            <div className="live-vs">VS</div>
          )}
        </div>
        <div className="live-match-team away">
          {m.away_logo || m.away_badge ? <img src={m.away_logo || m.away_badge} alt="" loading="lazy" /> : <div className="live-match-team-ph" />}
          <span>{m.away}</span>
        </div>
      </div>
      <div className="live-match-foot">
        <span className="live-chip live-chip-accent">{(m.embeds || []).length} flux</span>
        <Play size={14} fill="currentColor" />
      </div>
    </button>
  );
}

function ProgrammeView({ data }) {
  const days = data?.days || [];
  if (days.length === 0) return <div className="empty-state"><h2>Pas de programme</h2><p>Aucun événement disponible.</p></div>;
  return (
    <div className="programme-wrap" data-testid="programme-view">
      {days.map((d) => (
        <div key={d.day} className="programme-day">
          <h3 className="programme-day-title">{d.day}</h3>
          <div className="programme-events">
            {(d.events || []).map((ev, i) => (
              <div key={i} className="programme-event">
                <div className="programme-event-time">{ev.time}</div>
                <div className="programme-event-info">
                  <div className="programme-event-title">{ev.event}</div>
                  <div className="programme-event-channels">
                    {(ev.channels || []).map((c) => (
                      <span key={c.channel_id} className="live-chip">{c.channel_name}</span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function StreamPicker({ embeds, title, onPick, onClose }) {
  return (
    <div className="live-modal-overlay" onClick={onClose} data-testid="stream-picker">
      <div className="live-modal" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="live-modal-header">
          <div className="live-modal-title">{title} — choisir un flux</div>
          <button className="live-modal-close" onClick={onClose}><X size={18} /></button>
        </div>
        <div style={{ padding: 22, display: "grid", gap: 10 }}>
          {(embeds || []).map((e, i) => (
            <button key={i} className="btn-submit" style={{ margin: 0 }} onClick={() => onPick(e)} data-testid={`stream-pick-${i}`}>
              <Play size={14} fill="currentColor" style={{ verticalAlign: "middle", marginRight: 8 }} />
              {e.label || `Flux ${i + 1}`}
            </button>
          ))}
          {(!embeds || embeds.length === 0) && (
            <div style={{ color: "var(--muted)", textAlign: "center", padding: 12 }}>Aucun flux disponible.</div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LivePage() {
  const [tab, setTab] = useState("channels");
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState(null);
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [playing, setPlaying] = useState(null);
  const [picker, setPicker] = useState(null);

  // Reset filters and page on tab change
  useEffect(() => { setQ(""); setCountry(""); setCategory(""); setPage(1); }, [tab]);
  // Reset page on filter change
  useEffect(() => { setPage(1); }, [q, country, category]);

  useEffect(() => {
    if (data[tab]) return; // already loaded
    setLoading(true);
    setErr(null);
    api.get(`/live/${tab}`, { timeout: 25000 })
      .then((r) => setData((d) => ({ ...d, [tab]: r.data })))
      .catch((e) => setErr(formatApiError(e)))
      .finally(() => setLoading(false));
  }, [tab, data]);

  const current = data[tab];

  const items = useMemo(() => {
    if (!current) return [];
    const ql = q.trim().toLowerCase();
    if (tab === "channels" || tab === "daddy") {
      let list = current.channels || [];
      if (country) list = list.filter((c) => c.country === country);
      if (category) list = list.filter((c) => {
        const cats = c.categories || (c.category ? [c.category] : []);
        return cats.includes(category);
      });
      if (ql) list = list.filter((c) => c.name.toLowerCase().includes(ql));
      return list;
    }
    if (tab === "sports") {
      let list = current.events || [];
      if (category) list = list.filter((e) => e.sport === category);
      if (ql) list = list.filter((e) => e.title.toLowerCase().includes(ql));
      return list;
    }
    if (tab === "football" || tab === "bosstv") {
      let list = current.matches || [];
      if (category) list = list.filter((m) => m.league === category);
      if (ql) list = list.filter((m) => (m.title || `${m.home} ${m.away}`).toLowerCase().includes(ql));
      return list;
    }
    return [];
  }, [current, tab, q, country, category]);

  const countries = current?.countries || [];
  const categories = current?.categories || current?.sports || current?.leagues || [];

  // Client-side pagination of filtered items
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const pagedItems = useMemo(
    () => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [items, page]
  );

  const playEmbeds = (embeds, title) => {
    if (!embeds || embeds.length === 0) return;
    if (embeds.length === 1) {
      setPlaying({ embed: embeds[0].embed_url, title });
    } else {
      setPicker({ embeds, title });
    }
  };

  return (
    <div className="page" data-testid="live-page">
      <section className="section">
        <div className="section-header">
          <div>
            <div className="section-eyebrow">● Direct & Live</div>
            <h1 className="section-title">TV en direct</h1>
          </div>
        </div>

        <div className="live-tabs">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                className={`live-tab ${tab === t.key ? "active" : ""}`}
                onClick={() => setTab(t.key)}
                data-testid={`live-tab-${t.key}`}
              >
                <Icon size={14} /> {t.label}
              </button>
            );
          })}
        </div>

        {tab !== "info" && (
          <div className="live-filters">
            <div style={{ position: "relative", flex: "1 1 240px", minWidth: 200 }}>
              <Search size={14} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
              <input
                className="field-input"
                style={{ paddingLeft: 36 }}
                placeholder="Rechercher..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                data-testid="live-search"
              />
            </div>
            {countries.length > 0 && (tab === "channels" || tab === "daddy") && (
              <select className="field-input" style={{ maxWidth: 200 }} value={country} onChange={(e) => setCountry(e.target.value)} data-testid="live-country-select">
                <option value="">Tous les pays</option>
                {countries.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            {categories.length > 0 && (
              <select className="field-input" style={{ maxWidth: 220 }} value={category} onChange={(e) => setCategory(e.target.value)} data-testid="live-category-select">
                <option value="">
                  {tab === "sports" ? "Tous les sports" : tab === "football" || tab === "bosstv" ? "Toutes les ligues" : "Toutes les catégories"}
                </option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            {current && (
              <span style={{ color: "var(--muted)", fontSize: ".82rem", marginLeft: "auto" }}>
                {items.length}/{current.total || items.length} {tab === "channels" || tab === "daddy" ? "chaînes" : "événements"}
              </span>
            )}
          </div>
        )}

        {loading && <div className="loading-screen"><div className="spinner" /></div>}
        {err && <div className="alert-error" data-testid="live-error">{err}</div>}

        {!loading && !err && current && (
          <>
            {tab === "info" ? (
              <ProgrammeView data={current} />
            ) : (tab === "channels" || tab === "daddy") ? (
              <>
                <div className="live-grid" data-testid="live-grid-channels">
                  {pagedItems.map((c) => (
                    <ChannelCard key={c.id} ch={c} source={tab} onPlay={() => setPlaying({ embed: c.embed_url, title: c.name })} />
                  ))}
                  {items.length === 0 && <div className="empty-state"><h2>Aucun résultat</h2><p>Essayez un autre filtre.</p></div>}
                </div>
                <Pagination page={page} totalPages={totalPages} onChange={(p) => { setPage(p); window.scrollTo({ top: 200, behavior: "smooth" }); }} />
              </>
            ) : (
              <>
                <div className="live-match-grid" data-testid="live-grid-matches">
                  {pagedItems.map((m) => (
                    <MatchCard key={m.id} m={m} type={tab} onPlay={() => playEmbeds(m.embeds, m.title || `${m.home} vs ${m.away}`)} />
                  ))}
                  {items.length === 0 && <div className="empty-state"><h2>Aucun match</h2><p>Aucun événement ne correspond.</p></div>}
                </div>
                <Pagination page={page} totalPages={totalPages} onChange={(p) => { setPage(p); window.scrollTo({ top: 200, behavior: "smooth" }); }} />
              </>
            )}
          </>
        )}
      </section>

      {playing && <PlayerModal embed={playing.embed} title={playing.title} onClose={() => setPlaying(null)} />}
      {picker && (
        <StreamPicker
          embeds={picker.embeds}
          title={picker.title}
          onClose={() => setPicker(null)}
          onPick={(e) => { setPicker(null); setPlaying({ embed: e.embed_url, title: `${picker.title} — ${e.label || ""}` }); }}
        />
      )}
    </div>
  );
}
