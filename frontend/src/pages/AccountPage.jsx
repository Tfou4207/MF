import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Bell, Send, Bookmark, Activity, Settings, Mail, User, Lock, Save, Trash2,
  Check, X, Film, Tv, Sparkles, AlertCircle, Edit3, Clock, Calendar
} from "lucide-react";
import api, { formatApiError, tmdbImg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";

const TABS = [
  { key: "notifs",   label: "Notifications", icon: Bell },
  { key: "requests", label: "Mes demandes",  icon: Send },
  { key: "watchlist",label: "Watchlist",     icon: Bookmark },
  { key: "activity", label: "Activité",      icon: Activity },
  { key: "settings", label: "Paramètres",    icon: Settings },
];

function timeAgo(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "à l'instant";
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)} h`;
  if (diff < 604800) return `il y a ${Math.floor(diff / 86400)} j`;
  return d.toLocaleDateString("fr-FR");
}

function actionLabel(action, meta) {
  const labels = {
    profile_updated: "Profil mis à jour",
    password_changed: "Mot de passe changé",
    watch_started: meta?.title ? `A lancé « ${meta.title} »${meta.season ? ` S${meta.season}E${meta.episode}` : ""}` : "Lecture lancée",
    support_clicked: "A soutenu le site",
    watchlist_add: "Ajout à la watchlist",
    watchlist_remove: "Retrait de la watchlist",
    request_created: "Demande envoyée",
  };
  return labels[action] || action;
}

function NotifsTab({ refresh }) {
  const [items, setItems] = useState(null);
  const toast = useToast();
  const load = () => api.get("/notifications").then((r) => setItems(r.data.items)).catch(() => setItems([]));
  useEffect(() => { load(); }, []);

  const markAllRead = async () => {
    try {
      await api.post("/notifications/read-all");
      toast.success("Toutes les notifications marquées comme lues");
      load();
      refresh?.();
    } catch (e) { toast.error(formatApiError(e)); }
  };

  const markOne = async (id) => {
    try {
      await api.post(`/notifications/${id}/read`);
      load();
      refresh?.();
    } catch (e) { /* silent */ }
  };

  if (!items) return <div className="loading-screen" style={{ minHeight: 200 }}><div className="spinner" /></div>;
  return (
    <div className="account-section" data-testid="account-notifs">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <h2 className="account-section-title" style={{ margin: 0 }}>Notifications</h2>
        {items.some((n) => !n.read) && (
          <button className="btn-ghost" onClick={markAllRead} data-testid="mark-all-read-btn">
            <Check size={14} /> Tout marquer comme lu
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <div className="empty-state" style={{ padding: 32 }}>
          <Bell size={32} color="var(--muted)" style={{ marginBottom: 12 }} />
          <h2 style={{ fontSize: "1.2rem" }}>Aucune notification</h2>
          <p>Vous recevrez ici les mises à jour de vos demandes et les annonces.</p>
        </div>
      ) : (
        <div>
          {items.map((n) => (
            <div
              key={n.id}
              className={`notif-item ${!n.read ? "unread" : ""}`}
              onClick={() => !n.read && markOne(n.id)}
              style={{ cursor: !n.read ? "pointer" : "default" }}
              data-testid={`notif-item-${n.id}`}
            >
              <div className="notif-icon">
                {n.type === "request_accepted" ? <Check size={16} /> :
                 n.type === "request_rejected" ? <X size={16} /> :
                 <Bell size={16} />}
              </div>
              <div className="notif-body">
                <div className="notif-title">{n.title}</div>
                <div className="notif-msg">{n.message}</div>
                <div className="notif-time">{timeAgo(n.at)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function RequestsTab() {
  const [items, setItems] = useState(null);
  const toast = useToast();
  const [form, setForm] = useState({ title: "", media_type: "movie", year: "", note: "" });
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = () => api.get("/account/requests").then((r) => setItems(r.data.items)).catch(() => setItems([]));
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/requests", {
        title: form.title,
        media_type: form.media_type,
        year: form.year ? parseInt(form.year, 10) : null,
        note: form.note || null,
      });
      toast.success("Demande envoyée");
      setForm({ title: "", media_type: "movie", year: "", note: "" });
      setShowForm(false);
      load();
    } catch (e) { toast.error(formatApiError(e)); }
    finally { setBusy(false); }
  };

  if (!items) return <div className="loading-screen" style={{ minHeight: 200 }}><div className="spinner" /></div>;
  return (
    <div className="account-section" data-testid="account-requests">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
        <h2 className="account-section-title" style={{ margin: 0 }}>Mes demandes ({items.length})</h2>
        <button className="btn-nav" onClick={() => setShowForm(!showForm)} data-testid="new-request-btn">
          {showForm ? <><X size={14} /> Annuler</> : <><Send size={14} /> Nouvelle demande</>}
        </button>
      </div>

      {showForm && (
        <form onSubmit={submit} style={{ background: "var(--card)", padding: 20, borderRadius: 12, marginBottom: 24, display: "grid", gap: 12, border: "1px solid var(--border)" }} data-testid="new-request-form">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 200px", gap: 12 }}>
            <input className="field-input" placeholder="Titre" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid="req-title" />
            <select className="field-input" value={form.media_type} onChange={(e) => setForm({ ...form, media_type: e.target.value })}>
              <option value="movie">Film</option>
              <option value="tv">Série</option>
              <option value="anime">Animé</option>
            </select>
          </div>
          <input className="field-input" type="number" placeholder="Année (optionnel)" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
          <textarea className="field-input" rows={2} placeholder="Note (optionnel)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          <button type="submit" className="btn-submit" disabled={busy} data-testid="req-submit">{busy ? "Envoi..." : "Envoyer la demande"}</button>
        </form>
      )}

      {items.length === 0 ? (
        <div className="empty-state" style={{ padding: 32 }}>
          <Send size={32} color="var(--muted)" style={{ marginBottom: 12 }} />
          <h2 style={{ fontSize: "1.2rem" }}>Aucune demande</h2>
          <p>Demandez l&apos;ajout de films, séries ou animés à MONFLIX.</p>
        </div>
      ) : (
        <div>
          {items.map((r) => (
            <div key={r.id} className="request-item" data-testid={`req-row-${r.id}`}>
              <div className="request-icon">
                {r.media_type === "tv" ? <Tv size={16} /> : <Film size={16} />}
              </div>
              <div className="request-body">
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 4 }}>
                  <div className="notif-title" style={{ margin: 0 }}>{r.title} {r.year ? `(${r.year})` : ""}</div>
                  <span className={`status-pill status-${r.status || "pending"}`}>
                    {r.status === "done" ? "Acceptée" : r.status === "rejected" ? "Refusée" : r.status === "in_review" ? "En cours" : "En attente"}
                  </span>
                </div>
                {r.note && <div className="notif-msg">{r.note}</div>}
                {r.admin_reply && (
                  <div className="notif-msg" style={{ marginTop: 6, color: "var(--text)" }}>
                    <strong style={{ color: "var(--accent)" }}>Réponse admin :</strong> {r.admin_reply}
                  </div>
                )}
                <div className="request-time">{timeAgo(r.created_at)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function WatchlistTab() {
  const [items, setItems] = useState(null);
  const toast = useToast();
  const load = () => api.get("/watchlist").then((r) => setItems(r.data.items)).catch(() => setItems([]));
  useEffect(() => { load(); }, []);

  const remove = async (id) => {
    try {
      await api.delete(`/watchlist/${id}`);
      toast.info("Retiré de la watchlist");
      load();
    } catch (e) { toast.error(formatApiError(e)); }
  };

  if (!items) return <div className="loading-screen" style={{ minHeight: 200 }}><div className="spinner" /></div>;
  return (
    <div className="account-section" data-testid="account-watchlist">
      <h2 className="account-section-title">Ma Watchlist ({items.length})</h2>
      {items.length === 0 ? (
        <div className="empty-state" style={{ padding: 32 }}>
          <Bookmark size={32} color="var(--muted)" style={{ marginBottom: 12 }} />
          <h2 style={{ fontSize: "1.2rem" }}>Watchlist vide</h2>
          <p>Ajoutez des films, séries et animés à votre liste pour les retrouver ici.</p>
          <Link to="/" className="btn-nav" style={{ marginTop: 14, display: "inline-flex" }}>Explorer</Link>
        </div>
      ) : (
        <div className="cards-grid">
          {items.map((it) => (
            <div key={it.id} style={{ position: "relative" }}>
              <Link to={`/title/${it.id}`} className="card" data-testid={`wl-card-${it.id}`}>
                <div className="card-poster">
                  {it.poster_path ? <img src={tmdbImg(it.poster_path, "w342")} alt={it.title} /> : <div className="card-poster-ph">{it.title}</div>}
                  <div className="card-type-badge">{it.media_type === "tv" ? "Série" : it.media_type === "anime" ? "Animé" : "Film"}</div>
                </div>
                <div className="card-info">
                  <div className="card-title">{it.title}</div>
                  <div className="card-meta">{it.release_date ? new Date(it.release_date).getFullYear() : ""}</div>
                </div>
              </Link>
              <button
                onClick={() => remove(it.id)}
                style={{ position: "absolute", top: 8, right: 8, background: "rgba(0,0,0,0.75)", border: "1px solid rgba(255,255,255,0.15)", color: "white", width: 28, height: 28, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", zIndex: 5 }}
                aria-label="Retirer"
                data-testid={`wl-remove-${it.id}`}
              ><X size={14} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ActivityTab() {
  const [items, setItems] = useState(null);
  useEffect(() => { api.get("/account/activity").then((r) => setItems(r.data.items)).catch(() => setItems([])); }, []);
  if (!items) return <div className="loading-screen" style={{ minHeight: 200 }}><div className="spinner" /></div>;
  return (
    <div className="account-section" data-testid="account-activity">
      <h2 className="account-section-title">Mon activité</h2>
      {items.length === 0 ? (
        <div className="empty-state" style={{ padding: 32 }}>
          <Activity size={32} color="var(--muted)" style={{ marginBottom: 12 }} />
          <h2 style={{ fontSize: "1.2rem" }}>Aucune activité enregistrée</h2>
        </div>
      ) : (
        <div>
          {items.map((a) => (
            <div key={a.id} className="activity-item" data-testid={`activity-row-${a.id}`}>
              <div className="activity-icon"><Activity size={16} /></div>
              <div className="activity-body">
                <div className="activity-text">{actionLabel(a.action, a.meta)}</div>
                <div className="activity-time">{timeAgo(a.at)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SettingsTab() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ username: user.username || "", email: user.email || "", avatar: user.avatar || "" });
  const [pwd, setPwd] = useState({ old: "", new: "", confirm: "" });
  const [prefs, setPrefs] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [changingPwd, setChangingPwd] = useState(false);
  const navigate = useNavigate();

  useEffect(() => { api.get("/account/prefs").then((r) => setPrefs(r.data)).catch(() => {}); }, []);

  const saveProfile = async (e) => {
    e?.preventDefault();
    setSavingProfile(true);
    try {
      const r = await api.put("/account/profile", form);
      setUser(r.data);
      toast.success("Profil mis à jour");
    } catch (e) { toast.error(formatApiError(e)); }
    finally { setSavingProfile(false); }
  };

  const changePwd = async (e) => {
    e?.preventDefault();
    if (pwd.new !== pwd.confirm) {
      toast.error("Les nouveaux mots de passe ne correspondent pas");
      return;
    }
    if (pwd.new.length < 6) {
      toast.error("6 caractères minimum");
      return;
    }
    setChangingPwd(true);
    try {
      await api.post("/account/password", { old_password: pwd.old, new_password: pwd.new });
      toast.success("Mot de passe changé");
      setPwd({ old: "", new: "", confirm: "" });
    } catch (e) { toast.error(formatApiError(e)); }
    finally { setChangingPwd(false); }
  };

  const togglePref = async (key) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    try {
      await api.put("/account/prefs", { [key]: next[key] });
    } catch (e) {
      setPrefs(prefs); // rollback
      toast.error(formatApiError(e));
    }
  };

  const deleteAccount = async () => {
    if (!window.confirm("Êtes-vous SÛR de vouloir supprimer définitivement votre compte ? Cette action est irréversible.")) return;
    const confirm = window.prompt('Tapez "SUPPRIMER" pour confirmer définitivement');
    if (confirm !== "SUPPRIMER") return;
    try {
      await api.delete("/account");
      localStorage.removeItem("monflix_token");
      toast.success("Compte supprimé");
      window.location.href = "/";
    } catch (e) { toast.error(formatApiError(e)); }
  };

  return (
    <>
      <div className="account-section" data-testid="settings-profile">
        <h2 className="account-section-title">Mon compte</h2>
        <form onSubmit={saveProfile} style={{ display: "grid", gap: 14 }}>
          <div>
            <label className="field-label">Pseudo</label>
            <input className="field-input" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} data-testid="settings-username" />
          </div>
          <div>
            <label className="field-label">Email</label>
            <input className="field-input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="settings-email" />
          </div>
          <div>
            <label className="field-label">URL avatar (optionnel)</label>
            <input className="field-input" type="url" placeholder="https://..." value={form.avatar} onChange={(e) => setForm({ ...form, avatar: e.target.value })} data-testid="settings-avatar" />
          </div>
          <button type="submit" className="btn-submit" disabled={savingProfile} data-testid="settings-save-btn">
            <Save size={14} style={{ verticalAlign: "middle", marginRight: 8 }} />
            {savingProfile ? "Enregistrement..." : "Enregistrer"}
          </button>
        </form>
      </div>

      <div className="account-section" data-testid="settings-notifs-prefs">
        <h2 className="account-section-title">Préférences de notifications</h2>
        {!prefs ? <div className="loading-screen" style={{ minHeight: 80 }}><div className="spinner" /></div> : (
          <>
            {[
              { k: "notif_request_accepted", label: "Demande acceptée", desc: "Recevoir une notif quand une demande est acceptée" },
              { k: "notif_request_rejected", label: "Demande refusée", desc: "Recevoir une notif quand une demande est refusée" },
              { k: "notif_new_content", label: "Nouveau contenu", desc: "Être averti des nouveaux films / séries ajoutés" },
              { k: "notif_announcements", label: "Annonces", desc: "Recevoir les annonces et infos importantes" },
            ].map((p) => (
              <div key={p.k} className="account-row">
                <div>
                  <div className="account-row-label">{p.label}</div>
                  <div className="account-row-desc">{p.desc}</div>
                </div>
                <button className={`toggle ${prefs[p.k] ? "on" : ""}`} onClick={() => togglePref(p.k)} aria-label={p.label} data-testid={`pref-${p.k}`} />
              </div>
            ))}
          </>
        )}
      </div>

      <div className="account-section" data-testid="settings-security">
        <h2 className="account-section-title">Sécurité</h2>
        <form onSubmit={changePwd} style={{ display: "grid", gap: 14 }}>
          <div>
            <label className="field-label">Mot de passe actuel</label>
            <input className="field-input" type="password" value={pwd.old} onChange={(e) => setPwd({ ...pwd, old: e.target.value })} required autoComplete="current-password" data-testid="pwd-old" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <div>
              <label className="field-label">Nouveau mot de passe</label>
              <input className="field-input" type="password" value={pwd.new} onChange={(e) => setPwd({ ...pwd, new: e.target.value })} required minLength={6} autoComplete="new-password" data-testid="pwd-new" />
            </div>
            <div>
              <label className="field-label">Confirmer</label>
              <input className="field-input" type="password" value={pwd.confirm} onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })} required minLength={6} autoComplete="new-password" data-testid="pwd-confirm" />
            </div>
          </div>
          <button type="submit" className="btn-submit" disabled={changingPwd} data-testid="change-pwd-btn">
            <Lock size={14} style={{ verticalAlign: "middle", marginRight: 8 }} />
            {changingPwd ? "Changement..." : "Changer le mot de passe"}
          </button>
        </form>
      </div>

      <div className="account-section danger-zone" data-testid="settings-danger">
        <h2 className="account-section-title">Zone dangereuse</h2>
        <div className="account-row">
          <div>
            <div className="account-row-label">Supprimer mon compte</div>
            <div className="account-row-desc">Cette action est irréversible — toutes vos données seront effacées.</div>
          </div>
          <button className="btn-danger" onClick={deleteAccount} data-testid="delete-account-btn">
            <Trash2 size={14} style={{ verticalAlign: "middle", marginRight: 6 }} /> Supprimer mon compte
          </button>
        </div>
      </div>
    </>
  );
}

export default function AccountPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") || "notifs";
  const [tab, setTab] = useState(TABS.find((t) => t.key === initialTab) ? initialTab : "notifs");
  const [stats, setStats] = useState(null);

  const loadStats = () => api.get("/account/stats").then((r) => setStats(r.data)).catch(() => {});
  useEffect(() => { if (user?.id) loadStats(); }, [user]);

  // Poll for stats every 30s
  useEffect(() => {
    if (!user?.id) return;
    const t = setInterval(loadStats, 30000);
    return () => clearInterval(t);
  }, [user]);

  const onTabChange = (k) => {
    setTab(k);
    const p = new URLSearchParams(searchParams);
    p.set("tab", k);
    setSearchParams(p, { replace: true });
  };

  if (!user || !user.id) return <div className="loading-screen"><div className="spinner" /></div>;

  const initials = (user.username || "U").slice(0, 2).toUpperCase();

  return (
    <div className="page" data-testid="account-page">
      <div className="account-wrap">
        <div className="account-hero" data-testid="account-hero">
          <div className="avatar-big">
            {user.avatar ? <img src={user.avatar} alt={user.username} /> : initials}
          </div>
          <div className="account-profile-info">
            <div className="account-username">{user.username}</div>
            <div className="account-email"><Mail size={12} style={{ verticalAlign: "middle", marginRight: 6 }} />{user.email}</div>
            <div className="account-badges">
              <span className="account-badge"><Sparkles size={11} style={{ verticalAlign: "middle", marginRight: 4 }} />Membre</span>
              {user.is_admin && <span className="account-badge admin">Administrateur</span>}
            </div>
          </div>
        </div>

        <div className="account-stats">
          <div className="account-stat" data-testid="stat-requests">
            <div className="account-stat-label">Demandes</div>
            <div className="account-stat-value">{stats?.requests_total ?? "—"}</div>
          </div>
          <div className="account-stat" data-testid="stat-done">
            <div className="account-stat-label">Acceptées</div>
            <div className="account-stat-value">{stats?.requests_done ?? "—"}</div>
          </div>
          <div className="account-stat" data-testid="stat-watchlist">
            <div className="account-stat-label">Watchlist</div>
            <div className="account-stat-value">{stats?.watchlist ?? "—"}</div>
          </div>
          <div className="account-stat" data-testid="stat-unread">
            <div className="account-stat-label">Non lues</div>
            <div className="account-stat-value">{stats?.unread_notifications ?? "—"}</div>
          </div>
        </div>

        <div className="account-tabs">
          {TABS.map((t) => {
            const Icon = t.icon;
            const badge = t.key === "notifs" ? stats?.unread_notifications : (t.key === "requests" ? stats?.requests_pending : null);
            return (
              <button
                key={t.key}
                className={`account-tab ${tab === t.key ? "active" : ""}`}
                onClick={() => onTabChange(t.key)}
                data-testid={`account-tab-${t.key}`}
              >
                <Icon size={14} /> {t.label}
                {badge ? <span className="account-tab-badge">{badge}</span> : null}
              </button>
            );
          })}
        </div>

        {tab === "notifs"   && <NotifsTab refresh={loadStats} />}
        {tab === "requests" && <RequestsTab />}
        {tab === "watchlist"&& <WatchlistTab />}
        {tab === "activity" && <ActivityTab />}
        {tab === "settings" && (
          <div data-testid="account-settings">
            <SettingsTab />
          </div>
        )}
      </div>
    </div>
  );
}
