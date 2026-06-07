import React, { createContext, useCallback, useContext, useState } from "react";

const ToastCtx = createContext(null);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);

  const push = useCallback((msg, type = "info", ms = 3500) => {
    const id = Math.random().toString(36).slice(2);
    setItems((arr) => [...arr, { id, msg, type }]);
    setTimeout(() => setItems((arr) => arr.filter((t) => t.id !== id)), ms);
  }, []);

  const value = {
    show: push,
    success: (m) => push(m, "success"),
    error: (m) => push(m, "error"),
    info: (m) => push(m, "info"),
  };

  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="toaster" data-testid="toaster">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.type}`} data-testid={`toast-${t.type}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}
