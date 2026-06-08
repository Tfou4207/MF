import React, { useEffect, useState } from "react";
import api, { formatApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import HeroCarousel from "../components/HeroCarousel";
import MediaCard from "../components/MediaCard";
import RandomPickButton from "../components/RandomPickButton";
import { Link } from "react-router-dom";
import { ArrowRight, Send } from "lucide-react";

function Section({ title, eyebrow, items, link }) {
  if (!items || items.length === 0) return null;
  return (
    <section className="section" data-testid={`section-${eyebrow.toLowerCase().replace(/\s/g, '-')}`}>
      <div className="section-header">
        <div>
          <div className="section-eyebrow">{eyebrow}</div>
          <h2 className="section-title">{title}</h2>
        </div>
        {link && <Link to={link} className="see-all">Voir tout <ArrowRight size={14} /></Link>}
      </div>
      <div className="cards-row">
        {items.map((it) => <MediaCard key={it.id} item={it} />)}
      </div>
    </section>
  );
}

function RequestSection() {
  const { user } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ title: "", media_type: "movie", year: "", note: "" });
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!user || !user.id) {
      toast.error("Connectez-vous pour envoyer une demande");
      return;
    }
    setBusy(true);
    try {
      await api.post("/requests", {
        title: form.title,
        media_type: form.media_type,
        year: form.year ? parseInt(form.year, 10) : null,
        note: form.note || null,
      });
      setSent(true);
      toast.success("Demande envoyée !");
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="request-section" data-testid="request-section">
      <div className="request-inner">
        <div className="request-eyebrow">● Demande d'ajout</div>
        <h2 className="request-title">Un contenu <span>manque</span> ?</h2>
        <p className="request-subtitle">
          Demandez un film, une série ou un animé que vous aimeriez voir sur MONFLIX. Nous l'ajouterons dès que possible.
        </p>

        {sent ? (
          <div className="alert-success" data-testid="request-success">
            ✔ Votre demande a été envoyée. Merci !
          </div>
        ) : !user || !user.id ? (
          <div className="empty-state" style={{ padding: 32 }}>
            <p>Connectez-vous pour envoyer une demande.</p>
            <Link to="/login" className="btn-nav" style={{ marginTop: 16, display: "inline-flex" }}>
              Se connecter
            </Link>
          </div>
        ) : (
          <form className="auth-form" onSubmit={submit} data-testid="request-form">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              <div>
                <input
                  className="field-input"
                  placeholder="Titre du contenu"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                  data-testid="request-title-input"
                />
              </div>
              <div>
                <select
                  className="field-input"
                  value={form.media_type}
                  onChange={(e) => setForm({ ...form, media_type: e.target.value })}
                  data-testid="request-type-select"
                >
                  <option value="movie">Film</option>
                  <option value="tv">Série</option>
                  <option value="anime">Animé</option>
                </select>
              </div>
            </div>
            <input
              className="field-input"
              placeholder="Année (optionnel)"
              type="number"
              value={form.year}
              onChange={(e) => setForm({ ...form, year: e.target.value })}
              data-testid="request-year-input"
            />
            <textarea
              className="field-input"
              placeholder="Note ou précisions (optionnel)"
              rows={3}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              data-testid="request-note-input"
            />
            <button className="btn-submit" type="submit" disabled={busy} data-testid="request-submit-btn">
              {busy ? "Envoi..." : <><Send size={14} style={{ marginRight: 6, verticalAlign: "middle" }} /> Envoyer la demande</>}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

export default function HomePage() {
  const [sections, setSections] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    api.get("/catalog/sections")
      .then((r) => setSections(r.data))
      .catch((e) => setErr(formatApiError(e)));
  }, []);

  if (err) return <div className="empty-state" data-testid="home-error"><h2>Erreur</h2><p>{err}</p></div>;
  if (!sections) return <div className="loading-screen"><div className="spinner" /><div>Chargement...</div></div>;

  const featured = (sections.featured && sections.featured.length > 0)
    ? sections.featured
    : (sections.trending || []).slice(0, 5);

  return (
    <div data-testid="home-page">
      <HeroCarousel items={featured} />
      <Section title="Tendances" eyebrow="01 — Top semaine" items={sections.trending} />
      <Section title="Films récents" eyebrow="02 — Films" items={sections.movies_recent} link="/films" />

      <div className="random-banner" data-testid="random-banner">
        <h2>Vous ne savez pas <span>quoi regarder</span> ?</h2>
        <p>Laissez le hasard décider — un film ou une série au hasard parmi des milliers.</p>
        <RandomPickButton />
      </div>

      <Section title="Séries récentes" eyebrow="03 — Séries" items={sections.tv_recent} link="/series" />
      <Section title="Animés récents" eyebrow="04 — Animation" items={sections.anime_recent} link="/animes" />
      <Section title="Mieux notés" eyebrow="05 — Top notes" items={sections.top_rated} />
      <RequestSection />
    </div>
  );
}
