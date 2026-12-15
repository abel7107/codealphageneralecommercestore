import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const auth = vi.hoisted(() => ({ user: null, loading: false }));

vi.mock("../src/context/AuthContext.jsx", () => ({
  useAuth: () => auth,
}));

vi.mock("../src/services/api.js", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, apiRequest: vi.fn() };
});

import { CartProvider, useCart } from "../src/context/CartContext.jsx";
import { apiRequest } from "../src/services/api.js";

const GUEST_CART_KEY = "shopora_guest_cart";

function serverCartItem(id, name, price, quantity = 1) {
  return {
    id: `cart-${id}`,
    quantity,
    product: {
      id,
      name,
      price: String(price),
      imageUrl: null,
      category: { name: "Test" },
    },
  };
}

function Probe() {
  const {
    items,
    loading,
    error,
    migrationError,
    isItemPending,
    addToCart,
    refreshCart,
  } = useCart();

  return (
    <div>
      <span data-testid="names">{items.map((item) => item.name).join(",")}</span>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="error">{error}</span>
      <span data-testid="migration-error">{migrationError}</span>
      <span data-testid="pending">{String(isItemPending(1))}</span>
      <button type="button" onClick={() => addToCart({ id: 1, name: "A", price: 10 }, 1)}>
        Add A
      </button>
      <button type="button" onClick={() => refreshCart()}>
        Refresh
      </button>
    </div>
  );
}

function renderCart() {
  return render(
    <CartProvider>
      <Probe />
    </CartProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  apiRequest.mockReset();
  auth.user = null;
  auth.loading = false;
});

describe("CartContext reliability", () => {
  it("keeps failed guest items and retries only the migrated items", async () => {
    localStorage.setItem(
      GUEST_CART_KEY,
      JSON.stringify([
        { id: 1, name: "A", price: 10, quantity: 1 },
        { id: 2, name: "B", price: 20, quantity: 2 },
      ])
    );
    auth.user = { id: 1 };

    apiRequest.mockImplementation(async (url, options = {}) => {
      const method = options.method || "GET";

      if (url === "/api/cart/items" && method === "POST") {
        const body = JSON.parse(options.body);
        if (body.productId === 2) throw new Error("migration failed");
        return { data: { items: [serverCartItem(1, "A", 10)] } };
      }

      if (url === "/api/cart" && method === "GET") {
        return { data: { items: [serverCartItem(1, "A", 10)] } };
      }

      throw new Error(`Unexpected request ${method} ${url}`);
    });

    renderCart();

    await waitFor(() => {
      expect(screen.getByTestId("migration-error")).toHaveTextContent(
        /could not be moved/i
      );
    });

    expect(screen.getByTestId("names")).toHaveTextContent("A");
    expect(JSON.parse(localStorage.getItem(GUEST_CART_KEY))).toEqual([
      { id: 2, name: "B", price: 20, quantity: 2 },
    ]);
  });

  it("ignores duplicate mutations while one is pending", async () => {
    auth.user = { id: 1 };

    let resolveAdd;
    const addPromise = new Promise((resolve) => {
      resolveAdd = resolve;
    });

    apiRequest.mockImplementation((url, options = {}) => {
      if (url === "/api/cart" && (!options.method || options.method === "GET")) {
        return Promise.resolve({ data: { items: [] } });
      }
      if (url === "/api/cart/items" && options.method === "POST") {
        return addPromise;
      }
      return Promise.reject(new Error(`Unexpected request ${url}`));
    });

    renderCart();
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("false"));

    fireEvent.click(screen.getByRole("button", { name: "Add A" }));
    await waitFor(() => expect(screen.getByTestId("pending")).toHaveTextContent("true"));
    fireEvent.click(screen.getByRole("button", { name: "Add A" }));

    expect(
      apiRequest.mock.calls.filter(
        ([url, options]) => url === "/api/cart/items" && options?.method === "POST"
      )
    ).toHaveLength(1);

    resolveAdd({ data: { items: [] } });
    await waitFor(() => expect(screen.getByTestId("pending")).toHaveTextContent("false"));
  });

  it("preserves loaded items when a refresh fails", async () => {
    auth.user = { id: 1 };
    apiRequest.mockResolvedValueOnce({
      data: { items: [serverCartItem(1, "A", 10)] },
    });

    renderCart();
    await waitFor(() => expect(screen.getByTestId("names")).toHaveTextContent("A"));

    apiRequest.mockRejectedValueOnce(new Error("Server unavailable"));
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(screen.getByTestId("error")).toHaveTextContent("Server unavailable"));
    expect(screen.getByTestId("names")).toHaveTextContent("A");
  });

  it("does not show the previous customer's cart after an account switch", async () => {
    auth.user = { id: 1 };
    apiRequest.mockResolvedValueOnce({
      data: { items: [serverCartItem(1, "A", 10)] },
    });

    const { rerender } = renderCart();
    await waitFor(() => expect(screen.getByTestId("names")).toHaveTextContent("A"));

    auth.user = { id: 2 };
    apiRequest.mockResolvedValueOnce({
      data: { items: [serverCartItem(2, "B", 20)] },
    });

    rerender(
      <CartProvider>
        <Probe />
      </CartProvider>
    );

    await waitFor(() => expect(screen.getByTestId("names")).toHaveTextContent("B"));
    expect(screen.getByTestId("names")).not.toHaveTextContent("A");
  });
});
