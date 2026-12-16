import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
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

  it("toggles an accessible, scrollable mobile navigation menu", async () => {
    apiRequest.mockImplementation((url) => {
      if (url === "/api/categories" || url.startsWith("/api/products")) {
        return Promise.resolve({ data: [] });
      }
      return Promise.reject(new Error(`Unexpected request ${url}`));
    });

    renderHome();
    await screen.findByText("No products found");

    const toggle = screen.getByRole("button", { name: /toggle menu/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "mobile-navigation");
    expect(
      screen.queryByRole("navigation", { name: /mobile navigation/i })
    ).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    const mobileNav = screen.getByRole("navigation", {
      name: /mobile navigation/i,
    });
    expect(mobileNav).toHaveClass("overflow-y-auto");
    expect(within(mobileNav).getByRole("link", { name: "Shop" })).toBeInTheDocument();

    fireEvent.click(within(mobileNav).getByRole("link", { name: "Home" }));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("navigation", { name: /mobile navigation/i })
    ).not.toBeInTheDocument();
  });
});
