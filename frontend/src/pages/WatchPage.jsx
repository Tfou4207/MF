import React, { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Send } from "lucide-react";
import api, { formatApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";

function getYouTubeId(url) {
  if (!url) return null;
  const m = url.match(/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/);
  return m ? m[1] : null;
}

export default function WatchPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const [item, setItem] = useState(null);
  const [err, setErr] = useState(null);
  const [reqOpen, setReqOpen] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    api.get(`/catalog/${id}`).then((r) => setItem(r.data)).catch((e) => setErr(formatApiError(e)));
  }, [id]);

  const sendIssueReport = async () => {
    if (!user || !user.id) {
      toast.error("Connectez-vous pour signaler un problème");
      return;
    }
    try {
      await api.post("/requests", {
        title: `[Problème lecture] ${item.title}`,
        media_type: item.media_type,
        year: item.release_date ? parseInt(item.release_date.slice(0, 4), 10) : null,
        note: note || "Problème de lecture signalé par l'utilisateur",
      });
      toast.success("Signalement envoyé, merci !");
      setReqOpen(false);
      setNote("");
    } catch (e) {
      toast.error(formatApiError(e));
    }
  };

  if (err) return <div className="page"><div className="empty-state"><h2>Erreur</h2><p>{err}</p></div></div>;
  if (!item) return <div className="watch-wrap"><div className="loading-screen"><div className="spinner" /></div></div>;

  const ytId = getYouTubeId(item.video_url || item.trailer_url);
  const directVideo = item.video_url && !ytId && /\.(mp4|webm|ogg|m3u8|mkv)(\?|$)/i.test(item.video_url);

  return (
    <div className="watch-wrap" data-testid="watch-page">
      <div style={{ padding: "16px 48px", maxWidth: 1400, margin: "0 auto" }}>
        <button
          onClick={() => navigate(-1)}
          className="btn-ghost"
          style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          data-testid="watch-back-btn"
        >
          <ArrowLeft size={14} /> Retour
        </button>
      </div>

      <div className="watch-player" data-testid="watch-player">
        {ytId ? (
          <iframe
            title={item.title}
            src={`https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0`}
            allow="autoplay; encrypted-media; fullscreen"
            allowFullScreen
            frameBorder="0"
          />
        ) : directVideo ? (
          <video src={item.video_url} controls autoPlay />
        ) : (
          <div className="no-video-banner" data-testid="no-video-banner">
            <h2>Aucune source vidéo disponible</h2>
            <p>
              Ce titre n'a pas encore de fichier vidéo ou de lien YouTube associé.
              L'administrateur peut en ajouter via l'espace admin.
            </p>
            {user && user.id && (
              <div style={{ marginTop: 20 }}>
                {!reqOpen ? (
                  <button className="btn-nav" onClick={() => setReqOpen(true)} data-testid="report-issue-btn">
                    <Send size={14} /> Signaler / demander l'ajout
                  </button>
                ) : (
                  <div style={{ maxWidth: 480, margin: "0 auto", textAlign: "left" }}>
                    <textarea
                      className="field-input"
                      placeholder="Décrivez le problème (optionnel)"
                      rows={3}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      style={{ marginBottom: 10 }}
                      data-testid="report-issue-textarea"
                    />
                    <div style={{ display: "flex", gap: 10 }}>
                      <button className="btn-submit" style={{ flex: 1 }} onClick={sendIssueReport} data-testid="report-issue-submit">
                        Envoyer
                      </button>
                      <button className="btn-ghost" onClick={() => setReqOpen(false)}>Annuler</button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="watch-info">
        <h1>{item.title}</h1>
        <div className="meta">
          {item.release_date && <span>{new Date(item.release_date).getFullYear()}</span>}
          {item.vote_average ? <span> · ★ {item.vote_average.toFixed(1)}</span> : null}
          {item.media_type === "tv" ? " · Série" : item.media_type === "anime" ? " · Animé" : " · Film"}
        </div>
        <p style={{ marginTop: 16, color: "rgba(240,236,228,0.75)", lineHeight: 1.7 }}>
          {item.overview}
        </p>
        <div style={{ marginTop: 24 }}>
          <Link to={`/title/${item.id}`} className="btn-ghost" data-testid="watch-details-link">Voir les détails</Link>
        </div>
      </div>
    </div>
  );
}
