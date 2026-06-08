import React, { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import api, { formatApiError, tmdbImg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { Search, Plus, Trash2, Edit3, Save, X, Film, Tv } from "lucide-react";

function TmdbSearch({ onSelect }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("multi");
  const tRef = useRef();

  useEffect(() => {
    clearTimeout(tRef.current);
    if (!q || q.trim().length < 2) {
      setResults([]);
      return;
    }
    tRef.current = setTimeout(async () => {
      try {
        const r = await api.get("/tmdb/search", { params: { q, type } });
        setResults((r.data.results || []).slice(0, 10));
        setOpen(true);
      } catch (e) {
        setResults([]);
      }
    }, 350);
    return () => clearTimeout(tRef.current);
  }, [q, type]);

  return (
    <div className="tmdb-search-wrap" data-testid="tmdb-search">
      <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
        <select className="field-input" style={{ maxWidth: 140 }} value={type} onChange={(e) => setType(e.target.value)} data-testid="tmdb-type-select">
          <option value="multi">Tous</option>
          <option value="movie">Films</option>
          <option value="tv">Séries</option>
        </select>
        <div style={{ flex: 1, position: "relative" }}>
          <input
            className="field-input"
            placeholder="Rechercher un titre TMDB..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => results.length > 0 && setOpen(true)}
            data-testid="tmdb-search-input"
          />
          <Search size={16} style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
        </div>
      </div>
      {open && results.length > 0 && (
        <div className="tmdb-dropdown" data-testid="tmdb-dropdown">
          {results.map((r) => {
            const mt = r.media_type || (r.title ? "movie" : "tv");
            const title = r.title || r.name;
            const year = (r.release_date || r.first_air_date || "").slice(0, 4);
            const poster = r.poster_path ? tmdbImg(r.poster_path, "w92") : null;
            return (
              <div
                key={`${mt}-${r.id}`}
                className="tmdb-result"
                onClick={() => {
                  onSelect({ ...r, media_type: mt });
                  setOpen(false);
                  setQ("");
                }}
                data-testid={`tmdb-result-${r.id}`}
              >
                {poster ? <img src={poster} alt="" /> : <div className="tmdb-result-ph" />}
                <div className="tmdb-result-info">
                  <div className="tmdb-result-title">{title}</div>
                  <div className="tmdb-result-meta">
                    <span className={`tmdb-badge ${mt === "tv" ? "tmdb-badge-tv" : "tmdb-badge-movie"}`}>{mt === "tv" ? "Série" : "Film"}</span>
                    {year && <span>{year}</span>}
                    {r.vote_average ? <span>★ {r.vote_average.toFixed(1)}</span> : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AddMediaForm({ onAdded }) {
  const toast = useToast();
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({
    media_type: "movie",
    video_url: "",
    trailer_url: "",
    is_featured: false,
    is_anime: false,
  });
  const [busy, setBusy] = useState(false);

  const handleSelect = (r) => {
    const mt = r.media_type === "tv" ? "tv" : "movie";
    setSelected(r);
    setForm({ ...form, media_type: mt });
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!selected) {
      toast.error("Sélectionnez un titre TMDB d'abord");
      return;
    }
    setBusy(true);
    try {
      // fetch full details to get runtime + genres
      const details = await api.get(`/tmdb/${selected.media_type === "tv" ? "tv" : "movie"}/${selected.id}`);
      const d = details.data;
      const finalType = form.is_anime ? "anime" : (d.title ? "movie" : "tv");
      const payload = {
        tmdb_id: d.id,
        media_type: finalType,
        title: d.title || d.name,
        original_title: d.original_title || d.original_name,
        overview: d.overview,
        poster_path: d.poster_path,
        backdrop_path: d.backdrop_path,
        release_date: d.release_date || d.first_air_date,
        vote_average: d.vote_average,
        genres: (d.genres || []).map((g) => g.name),
        runtime: d.runtime || (d.episode_run_time && d.episode_run_time[0]) || null,
        video_url: form.video_url || null,
        trailer_url: form.trailer_url || null,
        is_featured: form.is_featured,
      };
      const r = await api.post("/catalog", payload);
      toast.success(`Ajouté : ${r.data.title}`);
      setSelected(null);
      setForm({ media_type: "movie", video_url: "", trailer_url: "", is_featured: false, is_anime: false });
      onAdded?.();
    } catch (e) {
      toast.error(formatApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-section" data-testid="admin-add-section">
      <h2 className="admin-section-title">Ajouter un contenu</h2>
      <TmdbSearch onSelect={handleSelect} />
      {selected && (
        <form onSubmit={submit} data-testid="admin-add-form">
          <div style={{ display: "flex", gap: 18, alignItems: "flex-start", padding: "16px 0", borderBottom: "1px solid var(--border)" }}>
            {selected.poster_path && <img src={tmdbImg(selected.poster_path, "w185")} alt="" style={{ width: 80, borderRadius: 8 }} />}
            <div style={{ flex: 1 }}>
              <h3 style={{ fontFamily: "'Bebas Neue'", letterSpacing: 1, fontSize: "1.6rem" }}>{selected.title || selected.name}</h3>
              <div style={{ color: "var(--muted)", fontSize: ".85rem", marginTop: 4 }}>
                TMDB #{selected.id} · {(selected.release_date || selected.first_air_date || "").slice(0, 4)}
              </div>
              <p style={{ marginTop: 8, color: "var(--muted)", fontSize: ".88rem", lineHeight: 1.6 }}>{selected.overview?.slice(0, 220)}{selected.overview?.length > 220 ? "..." : ""}</p>
            </div>
            <button type="button" onClick={() => setSelected(null)} className="btn-ghost" aria-label="Annuler"><X size={14} /></button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 18 }}>
            <div>
              <label className="field-label">URL vidéo (mp4, m3u8, YouTube...)</label>
              <input className="field-input" placeholder="https://..." value={form.video_url} onChange={(e) => setForm({ ...form, video_url: e.target.value })} data-testid="admin-video-url" />
            </div>
            <div>
              <label className="field-label">URL bande-annonce YouTube (optionnel)</label>
              <input className="field-input" placeholder="https://youtu.be/..." value={form.trailer_url} onChange={(e) => setForm({ ...form, trailer_url: e.target.value })} data-testid="admin-trailer-url" />
            </div>
          </div>
          <div style={{ display: "flex", gap: 18, marginTop: 18, alignItems: "center", flexWrap: "wrap" }}>
            <label style={{ display: "flex", gap: 8, alignItems: "center", cursor: "pointer" }}>
              <input type="checkbox" checked={form.is_featured} onChange={(e) => setForm({ ...form, is_featured: e.target.checked })} data-testid="admin-featured-check" />
              <span style={{ fontSize: ".88rem" }}>Mettre en avant (hero)</span>
            </label>
            <label style={{ display: "flex", gap: 8, alignItems: "center", cursor: "pointer" }}>
              <input type="checkbox" checked={form.is_anime} onChange={(e) => setForm({ ...form, is_anime: e.target.checked })} data-testid="admin-anime-check" />
              <span style={{ fontSize: ".88rem" }}>Classer comme Animé</span>
            </label>
            <button type="submit" className="btn-submit" disabled={busy} style={{ marginLeft: "auto" }} data-testid="admin-add-submit">
              {busy ? "Ajout..." : <><Plus size={14} style={{ verticalAlign: "middle" }} /> Ajouter au catalogue</>}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function CatalogTable({ refreshKey, onChanged }) {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [editing, setEditing] = useState(null);

  const load = () => {
    api.get("/catalog", { params: { limit: 200, sort: "recent" } })
      .then((r) => setItems(r.data.items || []))
      .catch((e) => toast.error(formatApiError(e)));
  };
  useEffect(() => { load(); }, [refreshKey]);

  const remove = async (id) => {
    if (!window.confirm("Supprimer ce contenu ?")) return;
    try {
      await api.delete(`/catalog/${id}`);
      toast.success("Supprimé");
      load();
      onChanged?.();
    } catch (e) {
      toast.error(formatApiError(e));
    }
  };

  const saveEdit = async () => {
    try {
      await api.put(`/catalog/${editing.id}`, {
        media_type: editing.media_type,
        title: editing.title,
        overview: editing.overview,
        poster_path: editing.poster_path,
        backdrop_path: editing.backdrop_path,
        release_date: editing.release_date,
        vote_average: editing.vote_average,
        genres: editing.genres || [],
        runtime: editing.runtime,
        video_url: editing.video_url,
        trailer_url: editing.trailer_url,
        is_featured: editing.is_featured,
      });
      toast.success("Modifications enregistrées");
      setEditing(null);
      load();
      onChanged?.();
    } catch (e) {
      toast.error(formatApiError(e));
    }
  };

  return (
    <div className="admin-section" data-testid="admin-catalog-table">
      <h2 className="admin-section-title">Catalogue ({items.length})</h2>
      <div style={{ overflowX: "auto" }}>
        <table className="catalog-table">
          <thead>
            <tr>
              <th>Poster</th>
              <th>Titre</th>
              <th>Type</th>
              <th>Année</th>
              <th>Note</th>
              <th>Vidéo</th>
              <th>Hero</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id} data-testid={`catalog-row-${it.id}`}>
                <td>{it.poster_path ? <img className="row-poster" src={tmdbImg(it.poster_path, "w92")} alt="" /> : <div className="row-poster" style={{ background: "rgba(255,255,255,0.05)" }} />}</td>
                <td style={{ maxWidth: 280 }}>{it.title}</td>
                <td>{it.media_type === "tv" ? "Série" : it.media_type === "anime" ? "Animé" : "Film"}</td>
                <td>{it.release_date ? new Date(it.release_date).getFullYear() : "—"}</td>
                <td>{it.vote_average ? "★ " + it.vote_average.toFixed(1) : "—"}</td>
                <td>{it.video_url ? "✓" : "—"}</td>
                <td>{it.is_featured ? "★" : "—"}</td>
                <td>
                  <div className="row-actions">
                    <button className="row-btn" onClick={() => setEditing({ ...it })} data-testid={`edit-btn-${it.id}`}><Edit3 size={12} /></button>
                    <button className="row-btn danger" onClick={() => remove(it.id)} data-testid={`delete-btn-${it.id}`}><Trash2 size={12} /></button>
                  </div>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--muted)", padding: "40px" }}>Catalogue vide</td></tr>}
          </tbody>
        </table>
      </div>

      {editing && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(10px)", zIndex: 9000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={() => setEditing(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 28, maxWidth: 600, width: "100%", maxHeight: "90vh", overflow: "auto" }} data-testid="edit-modal">
            <h3 style={{ fontFamily: "'Bebas Neue'", fontSize: "1.8rem", letterSpacing: 2, marginBottom: 18 }}>Modifier</h3>
            <div style={{ display: "grid", gap: 12 }}>
              <div><label className="field-label">Titre</label><input className="field-input" value={editing.title || ""} onChange={(e) => setEditing({ ...editing, title: e.target.value })} /></div>
              <div><label className="field-label">URL vidéo</label><input className="field-input" value={editing.video_url || ""} onChange={(e) => setEditing({ ...editing, video_url: e.target.value })} data-testid="edit-video-url" /></div>
              <div><label className="field-label">URL bande-annonce</label><input className="field-input" value={editing.trailer_url || ""} onChange={(e) => setEditing({ ...editing, trailer_url: e.target.value })} /></div>
              <div><label className="field-label">Description</label><textarea className="field-input" rows={4} value={editing.overview || ""} onChange={(e) => setEditing({ ...editing, overview: e.target.value })} /></div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label className="field-label">Type</label>
                  <select className="field-input" value={editing.media_type} onChange={(e) => setEditing({ ...editing, media_type: e.target.value })}>
                    <option value="movie">Film</option>
                    <option value="tv">Série</option>
                    <option value="anime">Animé</option>
                  </select>
                </div>
                <label style={{ display: "flex", gap: 8, alignItems: "center", paddingTop: 28 }}>
                  <input type="checkbox" checked={!!editing.is_featured} onChange={(e) => setEditing({ ...editing, is_featured: e.target.checked })} />
                  <span style={{ fontSize: ".88rem" }}>Mettre en avant</span>
                </label>
              </div>
              <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
                <button className="btn-submit" onClick={saveEdit} style={{ flex: 1 }} data-testid="edit-save-btn"><Save size={14} /> Enregistrer</button>
                <button className="btn-ghost" onClick={() => setEditing(null)}>Annuler</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RequestsSection() {
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(null);
  const toast = useToast();
  const load = () => api.get("/requests").then((r) => setItems(r.data.items || [])).catch((e) => toast.error(formatApiError(e)));
  useEffect(() => { load(); }, []);

  const updateRequest = async (id, status, admin_reply) => {
    setBusy(id);
    try {
      await api.put(`/admin/requests/${id}`, { status, admin_reply });
      toast.success("Demande mise à jour, utilisateur notifié");
      load();
    } catch (e) { toast.error(formatApiError(e)); }
    finally { setBusy(null); }
  };

  const filtered = items.filter((r) => filter === "all" ? true : r.status === filter);

  return (
    <div className="admin-section" data-testid="admin-requests">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, flexWrap: "wrap", gap: 10 }}>
        <h2 className="admin-section-title" style={{ margin: 0 }}>Demandes utilisateurs ({items.length})</h2>
        <div style={{ display: "flex", gap: 6 }}>
          {[
            { v: "all", l: "Toutes" },
            { v: "pending", l: "En attente" },
            { v: "in_review", l: "En cours" },
            { v: "done", l: "Acceptées" },
            { v: "rejected", l: "Refusées" },
          ].map((f) => (
            <button key={f.v} className={`filter-chip ${filter === f.v ? "active" : ""}`} onClick={() => setFilter(f.v)} data-testid={`req-filter-${f.v}`}>{f.l}</button>
          ))}
        </div>
      </div>
      {filtered.length === 0 ? (
        <div style={{ color: "var(--muted)", padding: 24, textAlign: "center" }}>Aucune demande</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {filtered.map((r) => (
            <AdminRequestRow key={r.id} r={r} busy={busy === r.id} onUpdate={updateRequest} />
          ))}
        </div>
      )}
    </div>
  );
}

function AdminRequestRow({ r, busy, onUpdate }) {
  const [reply, setReply] = useState(r.admin_reply || "");
  const [open, setOpen] = useState(false);
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, padding: 14 }} data-testid={`request-row-${r.id}`}>
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <strong>{r.title}</strong>
            <span className={`status-pill status-${r.status || "pending"}`}>
              {r.status === "done" ? "Acceptée" : r.status === "rejected" ? "Refusée" : r.status === "in_review" ? "En cours" : "En attente"}
            </span>
            <span style={{ fontSize: ".75rem", color: "var(--muted)" }}>
              {r.media_type === "tv" ? "Série" : r.media_type === "anime" ? "Animé" : "Film"}{r.year ? ` · ${r.year}` : ""}
            </span>
          </div>
          {r.note && <div style={{ color: "var(--muted)", fontSize: ".82rem", marginTop: 6 }}>{r.note}</div>}
          <div style={{ fontSize: ".72rem", color: "var(--muted)", marginTop: 6 }}>
            Par {r.username || "—"} · {r.created_at ? new Date(r.created_at).toLocaleDateString("fr-FR") : ""}
          </div>
        </div>
        <button className="row-btn" onClick={() => setOpen(!open)} data-testid={`req-toggle-${r.id}`}>{open ? "Fermer" : "Gérer"}</button>
      </div>
      {open && (
        <div style={{ borderTop: "1px solid var(--border)", marginTop: 14, paddingTop: 14, display: "grid", gap: 10 }}>
          <textarea
            className="field-input"
            placeholder="Réponse à l'utilisateur (optionnel)"
            rows={2}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            data-testid={`req-reply-${r.id}`}
          />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn-submit" style={{ margin: 0, flex: 1, minWidth: 120 }} onClick={() => onUpdate(r.id, "done", reply)} disabled={busy} data-testid={`req-accept-${r.id}`}>Accepter</button>
            <button className="btn-ghost" onClick={() => onUpdate(r.id, "in_review", reply)} disabled={busy} data-testid={`req-review-${r.id}`}>En cours</button>
            <button className="btn-danger" onClick={() => onUpdate(r.id, "rejected", reply)} disabled={busy} data-testid={`req-reject-${r.id}`}>Refuser</button>
          </div>
        </div>
      )}
    </div>
  );
}

function UsersSection({ currentUser, onChanged }) {
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(null);
  const toast = useToast();
  const load = () => api.get("/admin/users").then((r) => setItems(r.data.items || [])).catch((e) => toast.error(formatApiError(e)));
  useEffect(() => { load(); }, []);

  const setRole = async (u, is_admin) => {
    setBusy(u.id);
    try {
      await api.put(`/admin/users/${u.id}/role?is_admin=${is_admin}`);
      toast.success(`${u.username} ${is_admin ? "promu admin" : "rétrogradé"}`);
      load();
      onChanged?.();
    } catch (e) { toast.error(formatApiError(e)); }
    finally { setBusy(null); }
  };

  const removeUser = async (u) => {
    if (!window.confirm(`Supprimer ${u.username} (${u.email}) ? Cette action est irréversible.`)) return;
    setBusy(u.id);
    try {
      await api.delete(`/admin/users/${u.id}`);
      toast.success("Utilisateur supprimé");
      load();
      onChanged?.();
    } catch (e) { toast.error(formatApiError(e)); }
    finally { setBusy(null); }
  };

  return (
    <div className="admin-section" data-testid="admin-users">
      <h2 className="admin-section-title">Utilisateurs ({items.length})</h2>
      <div style={{ overflowX: "auto" }}>
        <table className="catalog-table">
          <thead><tr><th>Pseudo</th><th>Email</th><th>Rôle</th><th>Créé le</th><th>Actions</th></tr></thead>
          <tbody>
            {items.map((u) => (
              <tr key={u.id} data-testid={`user-row-${u.id}`}>
                <td><strong>{u.username}</strong></td>
                <td style={{ color: "var(--muted)" }}>{u.email}</td>
                <td>
                  {u.is_admin ? <span className="status-pill status-done">Admin</span> : <span className="status-pill" style={{ background: "rgba(255,255,255,0.06)", color: "var(--muted)" }}>Membre</span>}
                </td>
                <td style={{ fontSize: ".78rem", color: "var(--muted)" }}>{u.created_at ? new Date(u.created_at).toLocaleDateString("fr-FR") : "—"}</td>
                <td>
                  <div className="row-actions">
                    {u.id !== currentUser.id && (
                      u.is_admin ?
                        <button className="row-btn" onClick={() => setRole(u, false)} disabled={busy === u.id} data-testid={`demote-${u.id}`}>Rétrograder</button>
                        : <button className="row-btn" onClick={() => setRole(u, true)} disabled={busy === u.id} data-testid={`promote-${u.id}`}>Promouvoir admin</button>
                    )}
                    {u.id !== currentUser.id && (
                      <button className="row-btn danger" onClick={() => removeUser(u)} disabled={busy === u.id} data-testid={`delete-user-${u.id}`}><Trash2 size={12} /></button>
                    )}
                    {u.id === currentUser.id && <span style={{ fontSize: ".72rem", color: "var(--muted)" }}>Vous</span>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BroadcastSection() {
  const [form, setForm] = useState({ title: "", message: "", link: "", type: "announcement" });
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.post("/admin/notifications", { ...form, user_id: null });
      toast.success(`Diffusion envoyée à ${r.data.sent} utilisateurs`);
      setForm({ title: "", message: "", link: "", type: "announcement" });
    } catch (e) { toast.error(formatApiError(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="admin-section" data-testid="admin-broadcast">
      <h2 className="admin-section-title">Diffuser une notification</h2>
      <form onSubmit={submit} style={{ display: "grid", gap: 12, maxWidth: 640 }}>
        <input className="field-input" placeholder="Titre" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid="bcast-title" />
        <textarea className="field-input" placeholder="Message" rows={3} required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} data-testid="bcast-message" />
        <input className="field-input" placeholder="Lien (optionnel) ex: /films" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} data-testid="bcast-link" />
        <button type="submit" className="btn-submit" disabled={busy} data-testid="bcast-submit">{busy ? "Envoi..." : "Envoyer à tous"}</button>
      </form>
    </div>
  );
}

function ActivityLogSection() {
  const [items, setItems] = useState([]);
  useEffect(() => { api.get("/admin/activity?limit=100").then((r) => setItems(r.data.items || [])).catch(() => {}); }, []);
  return (
    <div className="admin-section" data-testid="admin-activity">
      <h2 className="admin-section-title">Journal d&apos;activité ({items.length})</h2>
      {items.length === 0 ? (
        <div style={{ color: "var(--muted)", padding: 16 }}>Aucune activité enregistrée</div>
      ) : (
        <div style={{ maxHeight: 480, overflowY: "auto" }}>
          {items.map((a) => (
            <div key={a.id} style={{ display: "flex", gap: 12, padding: "10px 0", borderBottom: "1px solid var(--border)", fontSize: ".88rem" }}>
              <div style={{ width: 160, color: "var(--muted)", fontSize: ".78rem" }}>{a.at ? new Date(a.at).toLocaleString("fr-FR") : "—"}</div>
              <div style={{ minWidth: 140, color: "var(--text)" }}><strong>{a.user?.username || "—"}</strong></div>
              <div style={{ flex: 1, color: "var(--muted)" }}>
                <span style={{ color: "var(--accent)" }}>{a.action}</span>
                {a.meta && Object.keys(a.meta).length > 0 && (
                  <span style={{ fontSize: ".78rem", marginLeft: 8 }}>
                    {Object.entries(a.meta).slice(0, 3).map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · ")}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [tab, setTab] = useState("catalog");

  useEffect(() => {
    if (user === false || (user && !user.is_admin)) {
      navigate("/");
    }
  }, [user, navigate]);

  const loadStats = () => api.get("/admin/stats").then((r) => setStats(r.data)).catch(() => {});
  useEffect(() => { if (user && user.is_admin) loadStats(); }, [user, refreshKey]);

  if (!user || user === null) return <div className="loading-screen"><div className="spinner" /></div>;
  if (!user.is_admin) return null;

  const refresh = () => setRefreshKey((k) => k + 1);

  const TABS = [
    { key: "catalog", label: "Catalogue" },
    { key: "requests", label: "Demandes" },
    { key: "users", label: "Utilisateurs" },
    { key: "broadcast", label: "Diffusion" },
    { key: "activity", label: "Activité" },
  ];

  return (
    <div className="page" data-testid="admin-page">
      <div className="admin-wrap">
        <h1 className="admin-title">Administration</h1>

        {stats && (
          <div className="admin-stats" data-testid="admin-stats">
            <div className="stat-card"><div className="stat-label">Utilisateurs</div><div className="stat-value">{stats.users}</div></div>
            <div className="stat-card"><div className="stat-label">Catalogue</div><div className="stat-value">{stats.catalog}</div></div>
            <div className="stat-card"><div className="stat-label">Films</div><div className="stat-value">{stats.movies}</div></div>
            <div className="stat-card"><div className="stat-label">Séries</div><div className="stat-value">{stats.tv}</div></div>
            <div className="stat-card"><div className="stat-label">Animés</div><div className="stat-value">{stats.anime}</div></div>
            <div className="stat-card"><div className="stat-label">Demandes</div><div className="stat-value">{stats.pending_requests}/{stats.requests}</div></div>
          </div>
        )}

        <div className="account-tabs" style={{ marginBottom: 22 }}>
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`account-tab ${tab === t.key ? "active" : ""}`}
              onClick={() => setTab(t.key)}
              data-testid={`admin-tab-${t.key}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "catalog" && (
          <>
            <AddMediaForm onAdded={refresh} />
            <CatalogTable refreshKey={refreshKey} onChanged={loadStats} />
          </>
        )}
        {tab === "requests"  && <RequestsSection />}
        {tab === "users"     && <UsersSection currentUser={user} onChanged={loadStats} />}
        {tab === "broadcast" && <BroadcastSection />}
        {tab === "activity"  && <ActivityLogSection />}
      </div>
    </div>
  );
}
