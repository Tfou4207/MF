import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import api, { formatApiError } from "./api";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  // state: null=checking, false=anonymous, object=logged
  const [user, setUser] = useState(null);

  const refresh = useCallback(async () => {
    const tk = localStorage.getItem("monflix_token");
    if (!tk) {
      setUser(false);
      return;
    }
    try {
      const { data } = await api.get("/auth/me");
      setUser(data);
    } catch {
      localStorage.removeItem("monflix_token");
      setUser(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("monflix_token", data.access_token);
    setUser(data.user);
    return data.user;
  };

  const register = async ({ username, email, password, turnstile_token }) => {
    const { data } = await api.post("/auth/register", {
      username,
      email,
      password,
      turnstile_token,
    });
    localStorage.setItem("monflix_token", data.access_token);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch (e) {
      /* noop */
    }
    localStorage.removeItem("monflix_token");
    setUser(false);
  };

  return (
    <AuthCtx.Provider value={{ user, setUser, login, register, logout, refresh, formatApiError }}>
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  return useContext(AuthCtx);
}
