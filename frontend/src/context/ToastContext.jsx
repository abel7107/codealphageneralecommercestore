/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import ToastContainer from "../components/ToastContainer";

const ToastActionsContext = createContext(null);
const ToastStateContext = createContext(null);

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

  // Action identities stay stable when notifications change. Data-fetching
  // effects that depend on `useToast()` must not re-run after a toast fires.
  const actions = useMemo(() => ({
    show,
    dismiss,
    success: (message, duration) => show(message, "success", duration),
    error: (message, duration) => show(message, "error", duration),
    info: (message, duration) => show(message, "info", duration),
    warning: (message, duration) => show(message, "warning", duration),
  }), [show, dismiss]);

  const state = useMemo(() => ({
    notifications,
    unreadCount,
    markRead,
    markAllRead,
    clearNotifications,
  }), [notifications, unreadCount, markRead, markAllRead, clearNotifications]);

  return (
    <ToastActionsContext.Provider value={actions}>
      <ToastStateContext.Provider value={state}>
        {children}
        <ToastContainer toasts={toasts} onDismiss={dismiss} />
      </ToastStateContext.Provider>
    </ToastActionsContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastActionsContext);
  if (!context) throw new Error("useToast must be used within a ToastProvider");
  return context;
}

export function useToastNotifications() {
  const context = useContext(ToastStateContext);
  if (!context) throw new Error("useToastNotifications must be used within a ToastProvider");
  return context;
}
