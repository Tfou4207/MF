import React, { useCallback, useEffect, useState } from "react";
import { Heart, ExternalLink, Lock, Check } from "lucide-react";
import api from "../lib/api";
import { useAuth } from "../lib/auth";

const AFFILIATE_URL = "https://www.effectivecpmnetwork.com/be5g01549?key=6e1af5602b6e696c58c911d1f5cbfcc6";
const UNLOCK_KEY = "monflix_support_unlock_until";
const UNLOCK_DURATION_MS = 6 * 60 * 60 * 1000; // 6 hours

export function isContentUnlocked() {
  const until = parseInt(localStorage.getItem(UNLOCK_KEY) || "0", 10);
  return Date.now() < until;
}

export function unlockContent() {
  const until = Date.now() + UNLOCK_DURATION_MS;
  localStorage.setItem(UNLOCK_KEY, String(until));
  return until;
}

export function getUnlockMinutesRemaining() {
  const until = parseInt(localStorage.getItem(UNLOCK_KEY) || "0", 10);
  return Math.max(0, Math.ceil((until - Date.now()) / 60000));
}

/**
 * SupportGate: child render-prop / wrapper.
 * Renders a "Soutenir & débloquer" gate UI when content is locked.
 * Once user clicks the support button, the affiliate link opens in new tab
 * and content unlocks for UNLOCK_DURATION_MS.
 *
 * Props:
 * - title?: string  (eg. "Pour regarder ce film")
 * - onUnlock?: () => void
 * - children: ReactNode to show when unlocked
 * - variant?: 'block' | 'inline'   block = full panel; inline = small button row
 */
export default function SupportGate({ title, onUnlock, children, variant = "block" }) {
  const [unlocked, setUnlocked] = useState(() => isContentUnlocked());
  const [remaining, setRemaining] = useState(getUnlockMinutesRemaining());
  const { user } = useAuth();

  useEffect(() => {
    if (!unlocked) return;
    const t = setInterval(() => {
      const m = getUnlockMinutesRemaining();
      setRemaining(m);
      if (m === 0) setUnlocked(false);
    }, 30000);
    return () => clearInterval(t);
  }, [unlocked]);

  const handleSupport = useCallback(() => {
    // Open affiliate link in new tab
    const win = window.open(AFFILIATE_URL, "_blank", "noopener,noreferrer");
    if (!win) {
      // Popup blocked — fallback to current tab via anchor — but we prefer new tab
      // Will still unlock so the user isn't blocked
    }
    unlockContent();
    setUnlocked(true);
    setRemaining(getUnlockMinutesRemaining());
    onUnlock?.();
    // Track activity (best-effort)
    if (user && user.id) {
      api.post("/account/track", { action: "support_clicked" }).catch(() => {});
    }
  }, [onUnlock, user]);

  if (unlocked) {
    return (
      <>
        {remaining > 0 && (
          <div className="support-unlocked-strip" data-testid="support-unlocked">
            <Check size={14} /> Contenu débloqué — Merci de soutenir MONFLIX 💛
            <span className="support-remaining">Encore {remaining < 60 ? `${remaining} min` : `${Math.floor(remaining / 60)}h${remaining % 60 ? ` ${remaining % 60}min` : ""}`}</span>
          </div>
        )}
        {children}
      </>
    );
  }

  if (variant === "inline") {
    return (
      <button
        type="button"
        className="btn-support btn-support-inline"
        onClick={handleSupport}
        data-testid="support-unlock-btn-inline"
      >
        <Heart size={14} fill="currentColor" /> Soutenir & débloquer <ExternalLink size={12} />
      </button>
    );
  }

  return (
    <div className="support-gate" data-testid="support-gate">
      <div className="support-gate-icon"><Lock size={32} /></div>
      <h2 className="support-gate-title">{title || "Contenu verrouillé"}</h2>
      <p className="support-gate-desc">
        Pour soutenir MONFLIX (entièrement gratuit), cliquez ci-dessous pour ouvrir notre partenaire publicitaire dans un nouvel onglet. Vous débloquerez ensuite l&apos;accès à tout le contenu pendant <strong>6 heures</strong>. Merci pour votre soutien !
      </p>
      <button
        type="button"
        className="btn-support"
        onClick={handleSupport}
        data-testid="support-unlock-btn"
      >
        <Heart size={16} fill="currentColor" /> Soutenir & débloquer le lecteur <ExternalLink size={14} />
      </button>
      <div className="support-gate-meta">
        Un seul clic ouvre une fenêtre publicitaire et débloque toutes les vidéos/téléchargements pendant 6 h.
      </div>
    </div>
  );
}
