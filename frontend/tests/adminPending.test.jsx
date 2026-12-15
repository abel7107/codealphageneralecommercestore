import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("../src/services/api.js", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, apiRequest: vi.fn() };
});

import Products from "../src/pages/admin/Products.jsx";
import Categories from "../src/pages/admin/Categories.jsx";
import AdminOrders from "../src/pages/admin/AdminOrders.jsx";
import { ToastProvider } from "../src/context/ToastContext.jsx";
import { apiRequest } from "../src/services/api.js";

const product = {
  id: 7,
  name: "Wireless Headphones",
  slug: "wireless-headphones",
  price: "1499.99",
  stock: 4,
  categoryId: 1,
  category: { id: 1, name: "Electronics" },
  isActive: true,
  imageUrl: null,
};

const order = {
  id: 11,
  orderNumber: "ORD-ABCDEF12",
  status: "PENDING",
  paymentStatus: "PENDING",
  total: "1499.99",
  createdAt: new Date().toISOString(),
  user: { name: "Ada", email: "ada@example.com" },
  items: [],
};

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  apiRequest.mockReset();
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("admin pending states", () => {
  it("prevents duplicate product deletes while one is in flight", async () => {
    const deletion = deferred();

    apiRequest.mockImplementation((url, options = {}) => {
      if (url.startsWith("/api/products?") && !options.method) {
        return Promise.resolve({ data: [product] });
      }
      if (url === "/api/categories") {
        return Promise.resolve({ data: [product.category] });
      }
      if (url === `/api/products/${product.id}` && options.method === "DELETE") {
        return deletion.promise;
      }
      if (url.startsWith("/api/products?")) {
        return Promise.resolve({ data: [product] });
      }
      return Promise.reject(new Error(`Unexpected request ${options.method || "GET"} ${url}`));
    });

    render(
      <ToastProvider>
        <Products />
      </ToastProvider>
    );

    expect(await screen.findByText("Wireless Headphones", {}, { timeout: 2000 })).toBeInTheDocument();

    const deleteButton = screen.getByTitle("Delete product");
    fireEvent.click(deleteButton);
    await waitFor(() => expect(deleteButton).toBeDisabled());
    fireEvent.click(deleteButton);

    expect(
      apiRequest.mock.calls.filter(
        ([url, options]) => url === `/api/products/${product.id}` && options?.method === "DELETE"
      )
    ).toHaveLength(1);

    deletion.resolve({ data: {} });
    await waitFor(() => expect(deleteButton).not.toBeDisabled());
  });

  it("prevents duplicate category saves while one is in flight", async () => {
    const save = deferred();

    apiRequest.mockImplementation((url, options = {}) => {
      if (url === "/api/categories" && !options.method) {
        return Promise.resolve({ data: [{ id: 1, name: "Shoes", _count: { products: 0 } }] });
      }
      if (url === "/api/categories" && options.method === "POST") {
        return save.promise;
      }
      return Promise.reject(new Error(`Unexpected request ${options.method || "GET"} ${url}`));
    });

    render(
      <ToastProvider>
        <Categories />
      </ToastProvider>
    );

    await screen.findByText("Shoes");
    fireEvent.change(screen.getByPlaceholderText("Category name"), {
      target: { value: "Bags" },
    });

    const submit = screen.getByRole("button", { name: "Add" });
    fireEvent.click(submit);
    await waitFor(() => expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled());
    fireEvent.click(screen.getByRole("button", { name: "Saving..." }));

    expect(
      apiRequest.mock.calls.filter(
        ([url, options]) => url === "/api/categories" && options?.method === "POST"
      )
    ).toHaveLength(1);

    save.resolve({ data: {} });
    await waitFor(() => expect(screen.getByRole("button", { name: "Add" })).not.toBeDisabled());
  });

  it("opens order details immediately and loads them only once", async () => {
    const details = deferred();

    apiRequest.mockImplementation((url) => {
      if (url.startsWith("/api/admin/orders?")) {
        return Promise.resolve({
          data: [order],
          pagination: { totalPages: 1 },
        });
      }
      if (url === `/api/admin/orders/${order.id}`) {
        return details.promise;
      }
      return Promise.reject(new Error(`Unexpected request ${url}`));
    });

    render(
      <ToastProvider>
        <AdminOrders />
      </ToastProvider>
    );

    await screen.findByText("ORD-ABCDEF12".slice(0, 12));
    fireEvent.click(screen.getByTitle("View details"));

    expect(await screen.findByText("Loading order details")).toBeInTheDocument();
    expect(screen.getByTitle("View details")).toBeDisabled();
    fireEvent.click(screen.getByTitle("View details"));

    expect(
      apiRequest.mock.calls.filter(([url]) => url === `/api/admin/orders/${order.id}`)
    ).toHaveLength(1);

    details.resolve({
      data: {
        ...order,
        shippingFullName: "Ada",
        shippingAddress: "1 Main St",
        shippingCity: "Addis Ababa",
        shippingPostalCode: "1000",
        shippingCountry: "Ethiopia",
        shippingPhone: "0911000000",
        paymentMethod: "COD",
      },
    });

    expect(await screen.findByText("Shipping address")).toBeInTheDocument();
    expect(screen.getByText("1 Main St")).toBeInTheDocument();
  });
});
