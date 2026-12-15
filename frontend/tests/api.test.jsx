import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let api;
let fetchMock;

beforeEach(async () => {
  vi.resetModules();
  localStorage.clear();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  api = await import("../src/services/api.js");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("apiRequest", () => {
  it("uses a 20 second timeout", () => {
    expect(api.API_TIMEOUT_MS).toBe(20000);
  });

  it("aborts and normalises requests that exceed the timeout", async () => {
    vi.useFakeTimers();

    fetchMock.mockImplementation((_url, options) => {
      return new Promise((_resolve, reject) => {
        options.signal.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true }
        );
      });
    });

    const request = api.apiRequest("/api/products");
    const assertion = expect(request).rejects.toMatchObject({
      name: "ApiError",
      isNetworkError: true,
      message: expect.stringMatching(/timed out/i),
    });

    await vi.advanceTimersByTimeAsync(api.API_TIMEOUT_MS);
    await assertion;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("normalises network failures", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(api.apiRequest("/api/products")).rejects.toMatchObject({
      name: "ApiError",
      status: 0,
      isNetworkError: true,
      message: expect.stringMatching(/unable to connect/i),
    });
  });

  it("returns null for HTTP 204 responses without parsing a body", async () => {
    const json = vi.fn();
    fetchMock.mockResolvedValue({ status: 204, ok: true, json });

    await expect(
      api.apiRequest("/api/products/1", { method: "DELETE" })
    ).resolves.toBeNull();
    expect(json).not.toHaveBeenCalled();
  });

  it("tolerates malformed JSON response bodies", async () => {
    fetchMock.mockResolvedValue({
      status: 200,
      ok: true,
      json: vi.fn().mockRejectedValue(new SyntaxError("Unexpected token")),
    });

    await expect(api.apiRequest("/api/products")).resolves.toEqual({});
  });

  it("does not expire the session for an invalid login", async () => {
    localStorage.setItem(api.AUTH_TOKEN_KEY, "existing-token");
    const authExpired = vi.fn();
    window.addEventListener(api.AUTH_EXPIRED_EVENT, authExpired, { once: true });

    fetchMock.mockResolvedValue({
      status: 401,
      ok: false,
      json: async () => ({ message: "Invalid email or password." }),
    });

    await expect(
      api.apiRequest("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "a@example.com", password: "wrong" }),
      })
    ).rejects.toMatchObject({
      status: 401,
      message: "Invalid email or password.",
    });

    expect(localStorage.getItem(api.AUTH_TOKEN_KEY)).toBe("existing-token");
    expect(authExpired).not.toHaveBeenCalled();
  });

  it("expires the session once for concurrent protected endpoint 401s", async () => {
    localStorage.setItem(api.AUTH_TOKEN_KEY, "expired-token");
    const authExpired = vi.fn();
    window.addEventListener(api.AUTH_EXPIRED_EVENT, authExpired);

    fetchMock.mockResolvedValue({
      status: 401,
      ok: false,
      json: async () => ({ message: "Session expired." }),
    });

    const results = await Promise.allSettled([
      api.apiRequest("/api/orders"),
      api.apiRequest("/api/auth/me"),
    ]);

    expect(results.every((result) => result.status === "rejected")).toBe(true);
    expect(localStorage.getItem(api.AUTH_TOKEN_KEY)).toBeNull();
    expect(authExpired).toHaveBeenCalledTimes(1);

    window.removeEventListener(api.AUTH_EXPIRED_EVENT, authExpired);
  });
});
