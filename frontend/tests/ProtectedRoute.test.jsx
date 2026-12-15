import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../src/services/api.js", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, apiRequest: vi.fn() };
});

import { AuthProvider } from "../src/context/AuthContext.jsx";
import ProtectedRoute from "../src/components/ProtectedRoute.jsx";
import {
  apiRequest,
  ApiError,
  AUTH_TOKEN_KEY,
} from "../src/services/api.js";

function renderProtectedRoute() {
  return render(
    <MemoryRouter initialEntries={["/admin/secret"]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<div>Login page</div>} />
          <Route element={<ProtectedRoute requiredRole="ADMIN" />}>
            <Route path="/admin/secret" element={<div>Secret admin panel</div>} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  localStorage.clear();
  apiRequest.mockReset();
});

describe("ProtectedRoute during session restoration", () => {
  it("shows a retryable unavailable state instead of redirecting on network failure", async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, "still-valid-token");
    apiRequest.mockRejectedValue(
      new ApiError("Unable to connect", { isNetworkError: true })
    );

    renderProtectedRoute();

    expect(
      await screen.findByRole("heading", { name: /couldn't verify your session/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
    expect(screen.queryByText("Secret admin panel")).not.toBeInTheDocument();
    expect(localStorage.getItem(AUTH_TOKEN_KEY)).toBe("still-valid-token");
  });

  it("restores the authenticated session after a successful retry", async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, "still-valid-token");
    apiRequest
      .mockRejectedValueOnce(new ApiError("Server error", { status: 500 }))
      .mockResolvedValueOnce({
        data: { id: 1, name: "Ada", role: "ADMIN" },
      });

    renderProtectedRoute();

    await screen.findByRole("heading", { name: /couldn't verify your session/i });
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    expect(await screen.findByText("Secret admin panel")).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem(AUTH_TOKEN_KEY)).toBe("still-valid-token");
  });

  it("still redirects to login after a confirmed 401", async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, "invalid-token");
    apiRequest.mockRejectedValue(new ApiError("Not authorised", { status: 401 }));

    renderProtectedRoute();

    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(localStorage.getItem(AUTH_TOKEN_KEY)).toBeNull();
  });
});
