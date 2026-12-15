import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const auth = vi.hoisted(() => ({
  user: { id: 1, name: "Ada", email: "ada@example.com" },
  logout: vi.fn(),
}));

vi.mock("../src/context/AuthContext.jsx", () => ({
  useAuth: () => auth,
}));

import CustomerAccountMenu from "../src/components/CustomerAccountMenu.jsx";

function renderMenu(props = {}) {
  return render(
    <MemoryRouter>
      <CustomerAccountMenu {...props} />
    </MemoryRouter>
  );
}

beforeEach(() => {
  auth.logout.mockReset();
});

describe("CustomerAccountMenu", () => {
  it("shows customer actions on desktop and logs out", () => {
    renderMenu();

    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(screen.getByText("My orders")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });

  it("shows customer actions in the mobile navigation", () => {
    renderMenu({ variant: "mobile" });

    expect(screen.getByText("My orders")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /log out/i })).toBeInTheDocument();
  });
});
