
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

export class ApiError extends Error {
  constructor(message, { status = 0, isNetworkError = false, data = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.isNetworkError = isNetworkError;
    this.data = data;
  }
}

export async function apiRequest(endpoint, options = {}) {
  const token = localStorage.getItem("shopora_token");

  const headers = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;

  try {
    response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      "Unable to connect to the server. Please check your connection and try again.",
      { isNetworkError: true }
    );
  }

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
    throw new ApiError(data.message || "Something went wrong", {
      status: response.status,
      data,
    });
  }

  return data;
}

export function getImageUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
