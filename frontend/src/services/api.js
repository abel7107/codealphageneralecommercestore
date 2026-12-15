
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

export const AUTH_TOKEN_KEY = "shopora_token";
export const AUTH_EXPIRED_EVENT = "shopora:auth-expired";
export const API_TIMEOUT_MS = 20000;

const LOGIN_ENDPOINT = "/api/auth/login";

function timeoutError() {
  return new ApiError(
    "The request timed out. Please check your connection and try again.",
    { isNetworkError: true }
  );
}

function cancelledError() {
  return new ApiError("The request was cancelled.", { isNetworkError: true });
}

function isLoginEndpoint(endpoint) {
  return endpoint === LOGIN_ENDPOINT || endpoint.startsWith(`${LOGIN_ENDPOINT}?`);
}

// Notify listeners at most once per expired token, even when several requests
// fail at the same time. Tokens replaced by a new login are never cleared.
let expiredToken = null;

function expireSession(token) {
  if (!token || expiredToken === token) return;

  if (localStorage.getItem(AUTH_TOKEN_KEY) !== token) return;

  expiredToken = token;
  localStorage.removeItem(AUTH_TOKEN_KEY);

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
  }
}

function createRequestSignal(externalSignal) {
  const controller = new AbortController();
  let timedOut = false;
  let abortListener;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, API_TIMEOUT_MS);

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      abortListener = () => controller.abort();
      externalSignal.addEventListener("abort", abortListener);
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup() {
      clearTimeout(timeoutId);
      if (externalSignal && abortListener) {
        externalSignal.removeEventListener("abort", abortListener);
      }
    },
  };
}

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
  const { signal: externalSignal, ...requestOptions } = options;
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  const isFormData =
    typeof FormData !== "undefined" && requestOptions.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...requestOptions.headers,
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const requestSignal = createRequestSignal(externalSignal);

  try {
    let response;

    try {
      response = await fetch(`${API_URL}${endpoint}`, {
        ...requestOptions,
        headers,
        signal: requestSignal.signal,
      });
    } catch {
      if (requestSignal.didTimeout()) throw timeoutError();
      if (externalSignal?.aborted) throw cancelledError();
      throw new ApiError(
        "Unable to connect to the server. Please check your connection and try again.",
        { isNetworkError: true }
      );
    }

    // DELETE endpoints may successfully return HTTP 204 with no body.
    if (response.status === 204) {
      return null;
    }

    let data;

    try {
      data = await response.json();
    } catch {
      if (requestSignal.didTimeout()) throw timeoutError();
      if (externalSignal?.aborted) throw cancelledError();
      // Preserve the previous behavior for empty or malformed response bodies.
      data = {};
    }

    if (response.status === 401 && token && !isLoginEndpoint(endpoint)) {
      expireSession(token);
    }

    if (!response.ok) {
      throw new ApiError(data.message || "Something went wrong", {
        status: response.status,
        data,
      });
    }

    return data;
  } finally {
    requestSignal.cleanup();
  }
}

export function getImageUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
