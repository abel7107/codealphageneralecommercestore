import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../src/services/api.js", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, apiRequest: vi.fn() };
});

import { AuthProvider } from "../src/context/AuthContext.jsx";
import ProtectedRoute from "../src/components/ProtectedRoute.jsx";
import MyOrders from "../src/pages/MyOrders.jsx";
import OrderDetails from "../src/pages/OrderDetails.jsx";
import { ToastProvider } from "../src/context/ToastContext.jsx";
import { apiRequest, AUTH_TOKEN_KEY } from "../src/services/api.js";

const order = {
  id: 5,
  orderNumber: "ORD-ABCDEF12",
  status: "PENDING",
  paymentStatus: "PENDING",
  total: "1499.99",
  subtotal: "1400.00",
  shippingCost: "99.99",
  createdAt: new Date().toISOString(),
  shippingFullName: "Ada",
  shippingAddress: "1 Main St",
  shippingCity: "Addis Ababa",
  shippingPostalCode: "1000",
  shippingCountry: "Ethiopia",
  shippingPhone: "0911000000",
  shippingEmail: "ada@example.com",
  paymentMethod: "COD",
  items: [],
};

function renderRoute(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/login" element={<div>Login page</div>} />
            <Route element={<ProtectedRoute />}>
              <Route path="/orders" element={<MyOrders />} />
              <Route path="/orders/:id" element={<OrderDetails />} />
              <Route path="/order-confirmation/:orderNumber" element={<div>Confirmation</div>} />
            </Route>
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  localStorage.clear();
  apiRequest.mockReset();
});

describe("customer route session restoration", () => {
  it("restores the session and renders /orders without redirecting", async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, "valid-token");
    apiRequest.mockImplementation((url) => {
      if (url === "/api/auth/me") {
        return Promise.resolve({ data: { id: 1, name: "Ada", role: "CUSTOMER" } });
      }
      if (url === "/api/orders/my-orders") {
        return Promise.resolve({ data: [order] });
      }
      return Promise.reject(new Error(`Unexpected request ${url}`));
    });

    renderRoute("/orders");

    expect(await screen.findByText("ORD-ABCDEF12")).toBeInTheDocument();
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
  });

  it("restores the session and renders /orders/:id without redirecting", async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, "valid-token");
    apiRequest.mockImplementation((url) => {
      if (url === "/api/auth/me") {
        return Promise.resolve({ data: { id: 1, name: "Ada", role: "CUSTOMER" } });
      }
      if (url === `/api/orders/${order.id}`) {
        return Promise.resolve({ data: order });
      }
      return Promise.reject(new Error(`Unexpected request ${url}`));
    });

    renderRoute(`/orders/${order.id}`);

    expect(await screen.findByText("1 Main St")).toBeInTheDocument();
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
  });

  it("redirects a genuinely unauthenticated customer to login", async () => {
    renderRoute("/order-confirmation/ORD-ABCDEF12");

    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(screen.queryByText("Confirmation")).not.toBeInTheDocument();
  });
});
