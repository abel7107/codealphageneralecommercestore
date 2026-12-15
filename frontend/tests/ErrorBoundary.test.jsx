import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import ErrorBoundary from "../src/components/ErrorBoundary.jsx";

function BrokenPage() {
  throw new Error("Sensitive internal stack details");
}

describe("ErrorBoundary", () => {
  it("renders a recovery fallback without exposing the error", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <BrokenPage />
      </ErrorBoundary>
    );

    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /reload/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /go to homepage/i })).toHaveAttribute(
      "href",
      "/"
    );
    expect(screen.queryByText(/Sensitive internal stack details/)).not.toBeInTheDocument();
  });
});
