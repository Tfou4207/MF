import React, { useCallback, useState } from "react";
import { Heart, ExternalLink, Lock } from "lucide-react";
import api from "../lib/api";
import { useAuth } from "../lib/auth";

const AFFILIATE_URL = "https://www.effectivecpmnetwork.com/be5g01549?key=6e1af5602b6e696c58c911d1f5cbfcc6";

/**
 * SupportGate
 * - Each instance starts LOCKED.
 * - Clicking the support button opens the affiliate URL in a new tab and unlocks THIS instance only.
 * - No persistence — every new render (e.g. each click on Regarder/Télécharger) requires a fresh ad click.
 */
export default function SupportGate({ title, onUnlock, children, variant = "block" }) {
  const [unlocked, setUnlocked] = useState(false);
  const { user } = useAuth();

  const handleSupport = useCallback(() => {
    // Open the affiliate URL in a new tab
    window.open(AFFILIATE_URL, "_blank", "noopener,noreferrer");
    setUnlocked(true);
    onUnlock?.();
    if (user && user.id) {
      api.post("/account/track", { action: "support_clicked" }).catch(() => {});
    }
  }, [onUnlock, user]);

  if (unlocked) return <>{children}</>;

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
        Pour soutenir MONFLIX (entièrement gratuit), cliquez ci-dessous pour ouvrir notre partenaire publicitaire dans un nouvel onglet. Le lecteur s&apos;ouvrira immédiatement après. Merci pour votre soutien !
      </p>
      <button
        type="button"
        className="btn-support"
        onClick={handleSupport}
        data-testid="support-unlock-btn"
      >
        <Heart size={16} fill="currentColor" /> Soutenir & débloquer <ExternalLink size={14} />
      </button>
    </div>
  );
}
