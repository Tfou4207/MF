import axios from "axios";

const BASE = process.env.REACT_APP_BACKEND_URL;
export const API = `${BASE}/api`;

const client = axios.create({
  baseURL: API,
  withCredentials: false,
  timeout: 15000,
});

// Attach token from localStorage if present
client.interceptors.request.use((config) => {
  const tk = localStorage.getItem("monflix_token");
  if (tk) config.headers.Authorization = `Bearer ${tk}`;
  return config;
});

export function formatApiError(err) {
  const d = err?.response?.data?.detail;
  if (!d) return err?.message || "Une erreur est survenue";
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((e) => e?.msg || JSON.stringify(e)).join(", ");
  if (d?.msg) return d.msg;
  return String(d);
}

export function tmdbImg(path, size = "w500") {
  if (!path) return null;
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export default client;
