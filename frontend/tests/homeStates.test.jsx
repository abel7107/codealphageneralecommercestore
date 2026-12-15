import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../src/services/api.js", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, apiRequest: vi.fn() };
});

import { HomePage } from "../src/App.jsx";
import { AuthProvider } from "../src/context/AuthContext.jsx";
import { CartProvider } from "../src/context/CartContext.jsx";
import { ThemeProvider } from "../src/context/ThemeContext.jsx";
import { ToastProvider } from "../src/context/ToastContext.jsx";
import { apiRequest } from "../src/services/api.js";

function renderHome() {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <AuthProvider>
          <CartProvider>
            <ToastProvider>
              <HomePage />
            </ToastProvider>
          </CartProvider>
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  localStorage.clear();
  apiRequest.mockReset();
});

describe("HomePage catalogue states", () => {
  it("shows a retryable error instead of an empty catalogue, then recovers", async () => {
    let productAttempts = 0;

    apiRequest.mockImplementation((url) => {
      if (url === "/api/categories") {
        return Promise.resolve({ data: [] });
      }
      if (url.startsWith("/api/products")) {
        productAttempts += 1;
        if (productAttempts === 1) {
          return Promise.reject(new Error("Catalogue unavailable"));
        }
        return Promise.resolve({ data: [] });
      }
      return Promise.reject(new Error(`Unexpected request ${url}`));
    });

    renderHome();

    expect(
      await screen.findByText(/couldn't load the products/i)
    ).toBeInTheDocument();
    expect(screen.queryByText("No products found")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    expect(await screen.findByText("No products found")).toBeInTheDocument();
    expect(screen.queryByText(/couldn't load the products/i)).not.toBeInTheDocument();
  });
});
