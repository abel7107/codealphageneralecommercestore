
const configuredApiUrl =
  typeof import.meta.env.VITE_API_URL === "string"
    ? import.meta.env.VITE_API_URL.trim()
    : "";

if (!configuredApiUrl && import.meta.env.PROD) {
  throw new Error(
    "VITE_API_URL is required for production builds. Use an absolute API URL or \"/\" for same-origin deployments."
  );
}

export const API_URL = (
  configuredApiUrl || (import.meta.env.DEV ? "http://localhost:5000" : "")
).replace(/\/+$/, "");

export async function apiRequest(endpoint, options = {}) {
  const token = localStorage.getItem("shopora_token");

  const headers = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  // DELETE endpoints may successfully return HTTP 204 with no body.
  if (response.status === 204) {
    return null;
  }

  const data = await response.json().catch(() => ({}));

  if (response.status === 401 && localStorage.getItem("shopora_token")) {
    localStorage.removeItem("shopora_token");
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      window.location.href = "/login";
    }
  }

  if (!response.ok) {
    throw new Error(data.message || "Something went wrong");
  }

  return data;
}

export function getImageUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
