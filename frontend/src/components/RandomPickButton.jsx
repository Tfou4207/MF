import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, RefreshCw } from "lucide-react";
import api, { formatApiError } from "../lib/api";

export default function RandomPickButton({ type = null, variant = "block" }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const pick = async () => {
    setBusy(true);
    setErr(null);
    try {
      const params = type ? { type } : {};
      const r = await api.get("/random", { params });
      navigate(r.data.link);
    } catch (e) {
      setErr(formatApiError(e));
    } finally {
      setBusy(false);
    }
  };

  if (variant === "inline") {
    return (
      <button type="button" className="btn-info" onClick={pick} disabled={busy} data-testid="random-pick-btn-inline" title="Découverte aléatoire">
        {busy ? <RefreshCw size={16} className="spin" /> : <Sparkles size={16} />}
        {busy ? "Tirage..." : "Surprise"}
      </button>
    );
  }

  return (
    <button
      type="button"
      className="btn-random"
      onClick={pick}
      disabled={busy}
      data-testid="random-pick-btn"
      aria-label="Découverte aléatoire"
    >
      <span className="btn-random-inner">
        {busy ? <RefreshCw size={18} className="spin" /> : <Sparkles size={18} fill="currentColor" />}
        {busy ? "Tirage..." : "Surprise — Tirage au sort"}
      </span>
      <span className="btn-random-glow" />
      {err && <span style={{ display: "block", marginTop: 6, fontSize: ".75rem", color: "var(--accent)" }}>{err}</span>}
    </button>
  );
}
