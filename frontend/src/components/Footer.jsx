import React from "react";
import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="footer" data-testid="footer">
      <div className="footer-inner">
        <div className="footer-logo">MON<span>FLIX</span></div>
        <div className="footer-tagline">Votre univers cinéma — Films, séries & animés</div>
        <div className="footer-links">
          <Link to="/">Accueil</Link>
          <Link to="/films">Films</Link>
          <Link to="/series">Séries</Link>
          <Link to="/animes">Animés</Link>
          <Link to="/live">TV en direct</Link>
        </div>
        <div className="footer-copy">
          © {new Date().getFullYear()} <span>MONFLIX</span> — Tous droits réservés
        </div>
      </div>
    </footer>
  );
}
