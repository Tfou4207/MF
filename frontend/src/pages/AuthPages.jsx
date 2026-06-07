import React, { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Turnstile } from "@marsidev/react-turnstile";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { formatApiError } from "../lib/api";

const TURNSTILE_SITE_KEY = process.env.REACT_APP_TURNSTILE_SITE_KEY;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      await login(email, password);
      toast.success("Bienvenue !");
      const from = location.state?.from || "/";
      navigate(from);
    } catch (e2) {
      setErr(formatApiError(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page auth-wrap" data-testid="login-page">
      <div className="auth-card">
        <h1 className="auth-title">Connexion</h1>
        <p className="auth-subtitle">Heureux de vous revoir sur MONFLIX</p>

        <form className="auth-form" onSubmit={submit}>
          {err && <div className="alert-error" data-testid="login-error">{err}</div>}
          <div>
            <label className="field-label">Email</label>
            <input
              className="field-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              data-testid="login-email-input"
            />
          </div>
          <div>
            <label className="field-label">Mot de passe</label>
            <input
              className="field-input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              data-testid="login-password-input"
            />
          </div>
          <button className="btn-submit" disabled={busy} type="submit" data-testid="login-submit-btn">
            {busy ? "Connexion..." : "Se connecter"}
          </button>
        </form>

        <div className="auth-switch">
          Pas encore de compte ? <Link to="/register" data-testid="goto-register-link">Créer un compte</Link>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [token, setToken] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (!token) {
      setErr("Veuillez compléter le captcha");
      return;
    }
    if (form.password.length < 6) {
      setErr("Le mot de passe doit contenir au moins 6 caractères");
      return;
    }
    setBusy(true);
    try {
      await register({ ...form, turnstile_token: token });
      toast.success("Compte créé ! Bienvenue sur MONFLIX");
      navigate("/");
    } catch (e2) {
      setErr(formatApiError(e2));
      // Force captcha reset by resetting token; widget will re-render
      setToken("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page auth-wrap" data-testid="register-page">
      <div className="auth-card">
        <h1 className="auth-title">Créer un compte</h1>
        <p className="auth-subtitle">Rejoignez la communauté MONFLIX</p>

        <form className="auth-form" onSubmit={submit}>
          {err && <div className="alert-error" data-testid="register-error">{err}</div>}

          <div>
            <label className="field-label">Pseudo</label>
            <input
              className="field-input"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              minLength={2}
              maxLength={40}
              required
              data-testid="register-username-input"
            />
          </div>
          <div>
            <label className="field-label">Email</label>
            <input
              className="field-input"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
              data-testid="register-email-input"
            />
          </div>
          <div>
            <label className="field-label">Mot de passe (6+ caractères)</label>
            <input
              className="field-input"
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              minLength={6}
              required
              data-testid="register-password-input"
            />
          </div>

          <div className="turnstile-wrap" data-testid="turnstile-container">
            {TURNSTILE_SITE_KEY ? (
              <Turnstile
                siteKey={TURNSTILE_SITE_KEY}
                onSuccess={(t) => setToken(t)}
                onExpire={() => setToken("")}
                onError={() => setToken("")}
                options={{ theme: "dark" }}
              />
            ) : (
              <div className="alert-error">Clé Turnstile manquante</div>
            )}
          </div>

          <button className="btn-submit" disabled={busy || !token} type="submit" data-testid="register-submit-btn">
            {busy ? "Création..." : "Créer mon compte"}
          </button>
        </form>

        <div className="auth-switch">
          Déjà un compte ? <Link to="/login" data-testid="goto-login-link">Se connecter</Link>
        </div>
      </div>
    </div>
  );
}
