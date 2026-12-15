import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";

import {
  ToastProvider,
  useToast,
  useToastNotifications,
} from "../src/context/ToastContext.jsx";

describe("ToastContext", () => {
  it("keeps toast action identities stable when notifications change", () => {
    let latestActions;
    let latestState;

    function Probe() {
      latestActions = useToast();
      latestState = useToastNotifications();

      return <span data-testid="unread">{latestState.unreadCount}</span>;
    }

    render(
      <ToastProvider>
        <Probe />
      </ToastProvider>
    );

    const initialActions = latestActions;

    act(() => {
      initialActions.success("Saved", 0);
    });

    expect(latestActions).toBe(initialActions);
    expect(latestActions.success).toBe(initialActions.success);
    expect(latestActions.error).toBe(initialActions.error);
    expect(latestActions.warning).toBe(initialActions.warning);
    expect(latestActions.info).toBe(initialActions.info);
    expect(latestActions.show).toBe(initialActions.show);
    expect(latestActions.dismiss).toBe(initialActions.dismiss);
    expect(screen.getByTestId("unread")).toHaveTextContent("1");
    expect(screen.getByText("Saved")).toBeInTheDocument();
  });

  it("shows one error notification and does not repeat the failed fetch", async () => {
    const request = vi.fn().mockRejectedValue(new Error("Request failed"));

    function FailingConsumer() {
      const toast = useToast();

      useEffect(() => {
        request().catch(() => toast.error("Unable to load orders", 0));
      }, [toast]);

      return null;
    }

    render(
      <ToastProvider>
        <FailingConsumer />
      </ToastProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Unable to load orders")).toBeInTheDocument();
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText("Unable to load orders")).toHaveLength(1);
  });
});
