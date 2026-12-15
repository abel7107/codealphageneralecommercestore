import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";

vi.mock("../src/services/api.js", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, apiRequest: vi.fn() };
});

import { AuthProvider, useAuth } from "../src/context/AuthContext.jsx";
import {
  apiRequest,
  ApiError,
  AUTH_EXPIRED_EVENT,
  AUTH_TOKEN_KEY,
} from "../src/services/api.js";

function Probe() {
  const { user, loading, sessionStatus } = useAuth();
  const location = useLocation();

  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="status">{sessionStatus}</span>
      <span data-testid="user">{user?.name ?? "none"}</span>
      <span data-testid="path">{location.pathname}</span>
      <span data-testid="from">{location.state?.from ?? ""}</span>
    </div>
  );
}

function renderAuth(initialEntries = ["/"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </MemoryRouter>
  );
}

async function waitForRestore() {
  await waitFor(() => {
    expect(screen.getByTestId("loading")).toHaveTextContent("false");
  });
}

beforeEach(() => {
  localStorage.clear();
  apiRequest.mockReset();
});

describe("AuthContext session restoration", () => {
  it.each([
    ["server errors", new ApiError("Something went wrong", { status: 500 })],
    ["network errors", new ApiError("Unable to connect", { isNetworkError: true })],
    ["timeouts", new ApiError("The request timed out", { isNetworkError: true })],
  ])("retains the stored token after %s", async (_label, error) => {
    localStorage.setItem(AUTH_TOKEN_KEY, "still-valid-token");
    apiRequest.mockRejectedValue(error);

    renderAuth(["/orders"]);
    await waitForRestore();

    expect(localStorage.getItem(AUTH_TOKEN_KEY)).toBe("still-valid-token");
    expect(screen.getByTestId("status")).toHaveTextContent("unavailable");
    expect(screen.getByTestId("user")).toHaveTextContent("none");
    expect(screen.getByTestId("path")).toHaveTextContent("/orders");
  });

  it.each([401, 403])("clears the stored token after a %i authentication failure", async (status) => {
    localStorage.setItem(AUTH_TOKEN_KEY, "invalid-token");
    apiRequest.mockRejectedValue(new ApiError("Not authorised", { status }));

    renderAuth(["/orders"]);
    await waitForRestore();

    expect(localStorage.getItem(AUTH_TOKEN_KEY)).toBeNull();
    expect(screen.getByTestId("status")).toHaveTextContent("unauthenticated");
    expect(screen.getByTestId("user")).toHaveTextContent("none");
  });

  it("navigates to login with the original destination when the session expires", async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, "valid-token");
    apiRequest.mockResolvedValue({ data: { id: 1, name: "Ada" } });

    renderAuth(["/orders?status=pending"]);
    await waitFor(() => {
      expect(screen.getByTestId("user")).toHaveTextContent("Ada");
    });

    act(() => {
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
    });

    await waitFor(() => {
      expect(screen.getByTestId("path")).toHaveTextContent("/login");
    });
    expect(screen.getByTestId("from")).toHaveTextContent("/orders?status=pending");
    expect(screen.getByTestId("status")).toHaveTextContent("unauthenticated");
    expect(screen.getByTestId("user")).toHaveTextContent("none");
  });
});
