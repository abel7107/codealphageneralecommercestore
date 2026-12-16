
/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { apiRequest } from "../services/api";
import {
  clearCheckoutSession,
  ensureCheckoutOwner,
  readCheckoutRecovery,
} from "../services/checkoutSession";

export default function OrderConfirmation() {
  const { orderNumber } = useParams();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const { reconcileCartAfterOrder } = useCart();

  const savedOrder = readCheckoutRecovery(user?.id, orderNumber);

  const [order, setOrder] = useState(
    location.state?.order || savedOrder || null
  );

  const [loading, setLoading] = useState(
    !(location.state?.order || savedOrder)
  );

  const [error, setError] = useState("");
  const [cartClearWarning, setCartClearWarning] = useState(false);

  const cartClearAttempted = useRef(false);

  // Resolve recovery only after authentication has been restored. This keeps
  // recovery data scoped to the customer who actually placed the order.
  useEffect(() => {
    if (authLoading || !user) return;

    ensureCheckoutOwner(user.id);

    const recoveredOrder = readCheckoutRecovery(
      user.id,
      orderNumber
    );

    if (recoveredOrder) {
      setOrder((current) => current || recoveredOrder);
      setLoading(false);
    }
  }, [authLoading, user, orderNumber]);

  // Load order details when navigation state and recovery data are absent.
  useEffect(() => {
    if (order || authLoading || savedOrder) return;

    let cancelled = false;

    async function loadOrder() {
      try {
        const response = await apiRequest("/api/orders/my-orders");

        const found = (response.data || []).find(
          (item) => item.orderNumber === orderNumber
        );

        if (!cancelled) {
          if (!found) {
            setError("Order not found.");
          } else {
            setOrder(found);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load order.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadOrder();

    return () => {
      cancelled = true;
    };
  }, [order, orderNumber, authLoading, savedOrder]);

  // Retry cart recovery for an order with a pending recovery record.
  useEffect(() => {
    if (!order || !user || authLoading || cartClearAttempted.current) {
      return;
    }

    const recoveredOrder = readCheckoutRecovery(user.id, orderNumber);

    if (recoveredOrder?.orderNumber !== order.orderNumber) return;

    cartClearAttempted.current = true;

    async function recoverCart() {
      try {
        await reconcileCartAfterOrder(order.orderNumber);

        // Recovery is complete only after cart cleanup succeeds.
        clearCheckoutSession();

        setCartClearWarning(false);
      } catch (cartError) {
        console.error(
          "Order recovered, but cart cleanup failed:",
          cartError
        );

        // Preserve recovery information and the idempotency key for retry.
        setCartClearWarning(true);
      }
    }

    recoverCart();
  }, [
    order,
    orderNumber,
    user,
    authLoading,
    reconcileCartAfterOrder,
  ]);

  const money = (value) =>
    `ETB ${Number(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  if (!authLoading && !user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: { pathname: location.pathname, search: location.search } }}
      />
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Loading order...
        </p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white">
          {error || "Order not found"}
        </h1>

        <Link
          to="/"
          className="mt-6 inline-block rounded-full bg-violet-700 dark:bg-violet-600 px-6 py-3 text-xs sm:text-sm font-semibold text-white"
        >
          Back to store
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="rounded-3xl border border-green-200 bg-green-50 dark:bg-green-900/30 p-5 text-center sm:p-8">
        <h1 className="text-xl sm:text-3xl font-bold text-green-800">
          Order placed successfully
        </h1>

        <p className="mt-3 break-words text-xs sm:text-sm text-green-700 dark:text-green-400">
          Your order number is <strong className="break-all">{order.orderNumber}</strong>.
        </p>
      </div>

      {cartClearWarning && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-900/20 p-4 text-xs sm:text-sm text-amber-800 dark:text-amber-300"
        >
          Your order was placed successfully, but your cart could not
          be cleared. Please refresh this page to retry cart recovery.
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm sm:mt-8 sm:p-6">
        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
          Order details
        </h2>

        <div className="mt-4 space-y-3">
          {(order.items || []).map((item) => (
            <div
              key={item.id}
              className="flex justify-between gap-3 text-xs sm:text-sm"
            >
              <span className="min-w-0 break-words">
                {item.productName} × {item.quantity}
              </span>

              <span className="shrink-0 font-semibold">
                {money(item.subtotal)}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-6 border-t border-slate-200 dark:border-slate-700 pt-4">
          <div className="flex justify-between gap-3 text-xs sm:text-sm">
            <span className="text-slate-500 dark:text-slate-400">
              Subtotal
            </span>

            <span className="shrink-0 font-semibold">
              {money(order.subtotal)}
            </span>
          </div>

          <div className="mt-2 flex justify-between gap-3 text-xs sm:text-sm">
            <span className="text-slate-500 dark:text-slate-400">
              Shipping
            </span>

            <span className="shrink-0 font-semibold">
              {money(order.shippingCost)}
            </span>
          </div>

          <div className="mt-2 flex justify-between gap-3 text-base sm:text-lg font-bold">
            <span>Total</span>

            <span>{money(order.total)}</span>
          </div>
        </div>

        <div className="mt-6 break-words rounded-xl bg-slate-50 dark:bg-slate-900 p-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          <p>Status: {order.status}</p>

          <p>
            Payment: {order.paymentMethod} ({order.paymentStatus})
          </p>

          <p className="mt-2">
            {order.shippingFullName}, {order.shippingAddress},{" "}
            {order.shippingCity}
          </p>
        </div>
      </div>

      <div className="mt-6 flex justify-center sm:mt-8">
        <Link
          to="/"
          className="rounded-full bg-violet-700 dark:bg-violet-600 px-6 py-3 text-xs sm:text-sm font-semibold text-white"
        >
          Continue shopping
        </Link>
      </div>
    </div>
  );
}
