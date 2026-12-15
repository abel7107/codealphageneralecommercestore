/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";

import {
  apiRequest,
  AUTH_EXPIRED_EVENT,
  AUTH_TOKEN_KEY,
} from "../services/api";

const AuthContext = createContext(null);

export const SESSION_STATUS = {
  LOADING: "loading",
  AUTHENTICATED: "authenticated",
  UNAUTHENTICATED: "unauthenticated",
  UNAVAILABLE: "unavailable",
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [sessionStatus, setSessionStatus] = useState(SESSION_STATUS.LOADING);
  const [retrying, setRetrying] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  // Centralised session-expiry handling. API requests dispatch this event only
  // for a genuine 401 on a protected endpoint, never for failed logins or
  // transient/network/server failures.
  useEffect(() => {
    function handleAuthExpired() {
      setUser(null);
      setSessionStatus(SESSION_STATUS.UNAUTHENTICATED);
      setRetrying(false);

      const currentPath = `${location.pathname}${location.search}`;

      if (!location.pathname.startsWith("/login") && !location.pathname.startsWith("/register")) {
        navigate("/login", { replace: true, state: { from: currentPath } });
      }
    }

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  }, [location.pathname, location.search, navigate]);

  const restoreSession = useCallback(async ({ retry = false } = {}) => {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);

    if (!token) {
      setUser(null);
      setSessionStatus(SESSION_STATUS.UNAUTHENTICATED);
      setRetrying(false);
      return;
    }

    if (retry) {
      setRetrying(true);
    } else {
      setSessionStatus(SESSION_STATUS.LOADING);
    }

    try {
      const response = await apiRequest("/api/auth/me");
      setUser(response.data);
      setSessionStatus(SESSION_STATUS.AUTHENTICATED);
    } catch (error) {
      // A 401/403 means the stored credential is no longer valid. Network,
      // timeout, and server failures are transient: keep the token and expose
      // a retryable unavailable state instead of logging the customer out.
      if (error?.status === 401 || error?.status === 403) {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        setUser(null);
        setSessionStatus(SESSION_STATUS.UNAUTHENTICATED);
      } else {
        setUser(null);
        setSessionStatus(SESSION_STATUS.UNAVAILABLE);
      }
    } finally {
      setRetrying(false);
    }
  }, []);

  // Restore an existing login when the application starts.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore from local storage on mount
    restoreSession();
  }, [restoreSession]);

  const retrySession = useCallback(
    () => restoreSession({ retry: true }),
    [restoreSession]
  );

  // Login customer.
  async function login(email, password) {
    const response = await apiRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });

    localStorage.setItem(AUTH_TOKEN_KEY, response.token);
    setUser(response.user);
    setSessionStatus(SESSION_STATUS.AUTHENTICATED);
    setRetrying(false);

    return response;
  }

  // Register customer.
  async function register(name, email, password) {
    return await apiRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
  }

  // Logout customer and revoke the current token server-side.
  // Local state is always cleared, even if this best-effort revocation request
  // fails. In that case the JWT remains valid server-side until it expires or
  // another revocation event (password reset, role/status change, logout
  // elsewhere) increments the account's token version.
  function logout() {
    if (localStorage.getItem(AUTH_TOKEN_KEY)) {
      apiRequest("/api/auth/logout", { method: "POST" }).catch(() => {});
    }

    localStorage.removeItem(AUTH_TOKEN_KEY);
    setUser(null);
    setSessionStatus(SESSION_STATUS.UNAUTHENTICATED);
    setRetrying(false);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading: sessionStatus === SESSION_STATUS.LOADING,
        sessionStatus,
        retrying,
        retrySession,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
