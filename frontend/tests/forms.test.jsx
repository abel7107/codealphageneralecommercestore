import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const auth = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  user: null,
  loading: false,
}));

vi.mock("../src/context/AuthContext.jsx", () => ({
  useAuth: () => auth,
}));

import Login from "../src/pages/Login.jsx";
import Register from "../src/pages/Register.jsx";
import { ToastProvider } from "../src/context/ToastContext.jsx";

function renderPage(page) {
  return render(
    <MemoryRouter initialEntries={["/login"]}>
      <ToastProvider>{page}</ToastProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  localStorage.clear();
  auth.login.mockReset();
  auth.register.mockReset();
});

describe("customer form validation", () => {
  it("blocks invalid login credentials and shows inline errors", async () => {
    const { container } = renderPage(<Login />);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "not-an-email" },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: "" },
    });
    fireEvent.submit(container.querySelector("form"));

    expect(auth.login).not.toHaveBeenCalled();
    expect(screen.getByText(/valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toHaveAttribute("aria-invalid", "true");
  });

  it("submits valid login details and surfaces server errors", async () => {
    auth.login.mockRejectedValueOnce(new Error("Invalid email or password."));
    const { container } = renderPage(<Login />);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "ada@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: "correct horse" },
    });
    fireEvent.submit(container.querySelector("form"));

    await waitFor(() => expect(auth.login).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password.");
  });

  it("validates registration passwords by byte length and confirmation", async () => {
    const { container } = renderPage(<Register />);

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: "Ada Lovelace" },
    });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "ada@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: "short" },
    });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: "different" },
    });
    fireEvent.submit(container.querySelector("form"));

    expect(auth.register).not.toHaveBeenCalled();
    expect(screen.getByText(/at least 8 bytes/i)).toBeInTheDocument();
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: "correct horse battery" },
    });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: "correct horse battery" },
    });
    auth.register.mockResolvedValueOnce({ data: {} });
    fireEvent.submit(container.querySelector("form"));

    await waitFor(() => expect(auth.register).toHaveBeenCalledWith(
      "Ada Lovelace",
      "ada@example.com",
      "correct horse battery"
    ));
  });
});
