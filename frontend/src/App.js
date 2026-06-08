import React, { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import "./App.css";

import { AuthProvider, useAuth } from "./lib/auth";
import { ToastProvider } from "./lib/toast";

import Navbar from "./components/Navbar";

import HomePage from "./pages/HomePage";
import TmdbBrowsePage from "./pages/TmdbBrowsePage";
import TmdbDetailMoviePage from "./pages/TmdbDetailMoviePage";
import TmdbDetailTvPage from "./pages/TmdbDetailTvPage";
import TmdbDetailSeasonPage from "./pages/TmdbDetailSeasonPage";
import DetailPage from "./pages/DetailPage";
import WatchPage from "./pages/WatchPage";
import AccountPage from "./pages/AccountPage";
import AdminPage from "./pages/AdminPage";
import LivePage from "./pages/LivePage";
import ChatPage from "./pages/ChatPage";
import { LoginPage, RegisterPage } from "./pages/AuthPages";

function CinematicIntro() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 3300);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="intro-overlay" data-testid="cinematic-intro">
      <div className="intro-logo">MON<span>FLIX</span>
        <div className="intro-tagline">Votre univers cinéma</div>
      </div>
    </div>
  );
}

function ProtectedRoute({ children, adminOnly = false }) {
  const { user } = useAuth();
  const location = useLocation();
  if (user === null) return <div className="loading-screen"><div className="spinner" /></div>;
  if (user === false || !user.id) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (adminOnly && !user.is_admin) return <Navigate to="/" replace />;
  return children;
}

function Layout({ children }) {
  return (
    <>
      <Navbar />
      {children}
    </>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Layout><HomePage /></Layout>} />
      <Route path="/films" element={<Layout><TmdbBrowsePage type="movie" eyebrow="● Bibliothèque TMDB" title="Films" /></Layout>} />
      <Route path="/series" element={<Layout><TmdbBrowsePage type="tv" eyebrow="● Bibliothèque TMDB" title="Séries" /></Layout>} />
      <Route path="/animes" element={<Layout><TmdbBrowsePage type="anime" eyebrow="● Bibliothèque TMDB" title="Animés" /></Layout>} />
      <Route path="/live" element={<Layout><LivePage /></Layout>} />
      <Route path="/chat" element={<Layout><ChatPage /></Layout>} />
      <Route path="/tmdb/movie/:id" element={<Layout><TmdbDetailMoviePage /></Layout>} />
      <Route path="/tmdb/tv/:id" element={<Layout><TmdbDetailTvPage /></Layout>} />
      <Route path="/tmdb/tv/:id/season/:seasonNum" element={<Layout><TmdbDetailSeasonPage /></Layout>} />
      <Route path="/tmdb/anime/:id" element={<Layout><TmdbDetailTvPage asAnime /></Layout>} />
      <Route path="/title/:id" element={<Layout><DetailPage /></Layout>} />
      <Route path="/watch/:id" element={<WatchPage />} />
      <Route path="/login" element={<Layout><LoginPage /></Layout>} />
      <Route path="/register" element={<Layout><RegisterPage /></Layout>} />
      <Route path="/watchlist" element={
        <ProtectedRoute>
          <Layout><AccountPage /></Layout>
        </ProtectedRoute>
      } />
      <Route path="/account" element={
        <ProtectedRoute>
          <Layout><AccountPage /></Layout>
        </ProtectedRoute>
      } />
      <Route path="/admin" element={
        <ProtectedRoute adminOnly>
          <Layout><AdminPage /></Layout>
        </ProtectedRoute>
      } />
      <Route path="*" element={<Layout>
        <div className="empty-state" style={{ minHeight: "60vh", paddingTop: 120 }} data-testid="not-found">
          <h2>Page introuvable</h2>
          <p>La page que vous recherchez n&apos;existe pas.</p>
        </div>
      </Layout>} />
    </Routes>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <CinematicIntro />
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
