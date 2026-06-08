import React, { useEffect, useRef, useState, useCallback } from "react";
import { Send, MessageCircle, Trash2, Shield } from "lucide-react";
import api, { formatApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { Link } from "react-router-dom";

function timeShort(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export default function ChatPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  const load = useCallback(() => {
    api.get("/chat?limit=80").then((r) => setItems(r.data.items || [])).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [items]);

  const send = async (e) => {
    e.preventDefault();
    const msg = input.trim();
    if (!msg || !user?.id) return;
    setBusy(true);
    try {
      await api.post("/chat", { message: msg });
      setInput("");
      load();
    } catch (err) {
      toast.error(formatApiError(err));
    } finally { setBusy(false); }
  };

  const remove = async (id) => {
    if (!user?.is_admin) return;
    try {
      await api.delete(`/chat/${id}`);
      load();
    } catch (e) { toast.error(formatApiError(e)); }
  };

  return (
    <div className="page chat-page" data-testid="chat-page">
      <section className="section" style={{ paddingBottom: 0 }}>
        <div className="section-header">
          <div>
            <div className="section-eyebrow">● Communauté</div>
            <h1 className="section-title"><MessageCircle size={28} style={{ verticalAlign: "middle", marginRight: 10, color: "var(--accent)" }} />Chat en direct</h1>
          </div>
          <div style={{ color: "var(--muted)", fontSize: ".82rem" }}>{items.length} messages</div>
        </div>
      </section>

      <div className="chat-wrap">
        <div className="chat-list" data-testid="chat-list">
          {items.length === 0 ? (
            <div className="empty-state" style={{ minHeight: 200, padding: 40 }}>
              <h2 style={{ fontSize: "1.3rem" }}>Aucun message pour le moment</h2>
              <p>Soyez le premier à écrire dans le chat !</p>
            </div>
          ) : (
            items.map((m) => (
              <div key={m.id} className="chat-msg" data-testid={`chat-msg-${m.id}`}>
                <div className="chat-avatar">
                  {m.avatar ? <img src={m.avatar} alt="" /> : (m.username || "?").slice(0, 1).toUpperCase()}
                </div>
                <div className="chat-body">
                  <div className="chat-head">
                    <span className="chat-username">{m.username}</span>
                    {m.is_admin && <span className="chat-badge"><Shield size={10} /> Admin</span>}
                    <span className="chat-time">{timeShort(m.at)}</span>
                    {user?.is_admin && (
                      <button onClick={() => remove(m.id)} className="chat-del" aria-label="Supprimer" data-testid={`chat-del-${m.id}`}>
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                  <div className="chat-text">{m.message}</div>
                </div>
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>

        {user?.id ? (
          <form className="chat-input-row" onSubmit={send} data-testid="chat-input-row">
            <input
              className="field-input"
              placeholder="Écrivez un message..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={500}
              data-testid="chat-input"
            />
            <button type="submit" className="btn-play" disabled={busy || !input.trim()} data-testid="chat-send">
              <Send size={14} fill="currentColor" /> Envoyer
            </button>
          </form>
        ) : (
          <div className="chat-login-prompt" data-testid="chat-login-prompt">
            <Link to="/login" className="btn-nav">Se connecter pour discuter</Link>
          </div>
        )}
      </div>
    </div>
  );
}
