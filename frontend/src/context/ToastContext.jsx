/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import ToastContainer from "../components/ToastContainer";

const ToastContext = createContext(null);

let nextId = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
  }, []);

  const show = useCallback((message, type = "info", duration = 4000) => {
    const id = ++nextId;
    const toast = { id, message, type };

    setToasts((current) => {
      const updated = [...current, toast];
      while (updated.length > 4) {
        const removed = updated.shift();
        const timer = timers.current.get(removed.id);
        if (timer) clearTimeout(timer);
        timers.current.delete(removed.id);
      }
      return updated;
    });

    setNotifications((current) => [
      { id, message, type, time: Date.now(), read: false },
      ...current,
    ].slice(0, 20));

    if (duration > 0) {
      timers.current.set(id, setTimeout(() => dismiss(id), duration));
    }

    return id;
  }, [dismiss]);

  const markRead = useCallback((id) => {
    setNotifications((current) =>
      current.map((item) => (item.id === id ? { ...item, read: true } : item))
    );
  }, []);

  const markAllRead = useCallback(() => {
    setNotifications((current) => current.map((item) => ({ ...item, read: true })));
  }, []);

  const clearNotifications = useCallback(() => setNotifications([]), []);

  const unreadCount = notifications.filter((item) => !item.read).length;

  const value = useMemo(() => ({
    show,
    dismiss,
    success: (message, duration) => show(message, "success", duration),
    error: (message, duration) => show(message, "error", duration),
    info: (message, duration) => show(message, "info", duration),
    warning: (message, duration) => show(message, "warning", duration),
    notifications,
    unreadCount,
    markRead,
    markAllRead,
    clearNotifications,
  }), [show, dismiss, notifications, unreadCount, markRead, markAllRead, clearNotifications]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within a ToastProvider");
  return context;
}
