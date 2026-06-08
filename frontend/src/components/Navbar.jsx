import React, { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { Search, LogOut, Sparkles, Bell, User } from "lucide-react";
import { useAuth } from "../lib/auth";
import api from "../lib/api";

export default function Navbar() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    const close = () => setOpen(false);
    window.addEventListener("resize", close);
    return () => window.removeEventListener("resize", close);
  }, []);

  // Poll unread notifications
  useEffect(() => {
    if (!user || !user.id) {
      setUnread(0);
      return;
    }
    const load = () => api.get("/account/stats").then((r) => setUnread(r.data.unread_notifications || 0)).catch(() => {});
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [user]);

  return (
    <nav className="navbar" data-testid="navbar">
      <Link to="/" className="logo" data-testid="logo">MON<span>FLIX</span></Link>

      <ul className={`nav-links ${open ? "mobile-open" : ""}`}>
        <li><NavLink to="/" end onClick={() => setOpen(false)} data-testid="nav-home">Accueil</NavLink></li>
        <li><NavLink to="/films" onClick={() => setOpen(false)} data-testid="nav-films">Films</NavLink></li>
        <li><NavLink to="/series" onClick={() => setOpen(false)} data-testid="nav-series">Séries</NavLink></li>
        <li><NavLink to="/animes" onClick={() => setOpen(false)} data-testid="nav-animes">Animés</NavLink></li>
        <li><NavLink to="/live" onClick={() => setOpen(false)} data-testid="nav-live">TV en direct</NavLink></li>
        <li><NavLink to="/chat" onClick={() => setOpen(false)} data-testid="nav-chat">Chat</NavLink></li>
        {user && user.id && <li><NavLink to="/account?tab=watchlist" onClick={() => setOpen(false)} data-testid="nav-watchlist" className="ma-liste-link">Ma liste</NavLink></li>}
        {user && user.is_admin && <li><NavLink to="/admin" onClick={() => setOpen(false)} data-testid="nav-admin">Admin</NavLink></li>}
      </ul>

      <div className="nav-right">
        <button
          onClick={() => navigate("/films")}
          className="btn-ghost"
          aria-label="Recherche"
          data-testid="search-btn"
          style={{ padding: "8px 12px" }}
        >
          <Search size={16} />
        </button>

        {user && user.id ? (
          <>
            <button
              onClick={() => navigate("/account?tab=notifs")}
              className="notif-bell"
              aria-label="Notifications"
              data-testid="notif-bell"
            >
              <Bell size={16} />
              {unread > 0 && <span className="notif-bell-badge">{unread > 9 ? "9+" : unread}</span>}
            </button>
            <Link to="/account" className="user-chip" data-testid="user-chip">
              {user.avatar ? (
                <img src={user.avatar} alt="" className="user-chip-avatar" style={{ objectFit: "cover" }} />
              ) : (
                <div className="user-chip-avatar">{(user.username || "U").slice(0, 1).toUpperCase()}</div>
              )}
              <span style={{ maxWidth: 100, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.username}</span>
            </Link>
            <button onClick={logout} className="btn-ghost" data-testid="logout-btn" aria-label="Déconnexion">
              <LogOut size={16} />
            </button>
          </>
        ) : (
          <>
            <Link to="/login" className="btn-ghost" data-testid="login-link">Connexion</Link>
            <Link to="/register" className="btn-nav" data-testid="register-link">
              <Sparkles size={14} /> Inscription
            </Link>
          </>
        )}

        <button
          className="burger"
          onClick={() => setOpen(!open)}
          aria-label="Menu"
          data-testid="burger-btn"
        >
          <span /><span /><span />
        </button>
      </div>
    </nav>
  );
}
