
/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { apiRequest, getImageUrl } from "../services/api";
import { validateEmail, validateRequired } from "../utils/validation";
import {
  getCheckoutIdempotencyKey,
  readCheckoutRecovery,
  resetCheckoutIdempotencyKey,
  saveCheckoutRecovery,
} from "../services/checkoutSession";

const emptyShipping = {
  fullName: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  postalCode: "",
  country: "Ethiopia",
  notes: "",
};

function validateForm(form) {
  const errors = {};

  const fullNameError = validateRequired(form.fullName, "Full name");
  const emailError = validateEmail(form.email);
  const phoneError = validateRequired(form.phone, "Phone number");
  const addressError = validateRequired(form.address, "Shipping address");
  const cityError = validateRequired(form.city, "City");

  if (fullNameError) errors.fullName = fullNameError;
  if (emailError) errors.email = emailError;
  if (phoneError) errors.phone = phoneError;
  if (addressError) errors.address = addressError;
  if (cityError) errors.city = cityError;

  return errors;
}

export default function Checkout() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const {
    items,
    cartCount,
    cartTotal,
    loading: cartLoading,
    error: cartError,
    migrationError,
    refreshCart,
    retryMigration,
  } = useCart();
  const toast = useToast();

  const [form, setForm] = useState({
    ...emptyShipping,
    fullName: user?.name || "",
    email: user?.email || "",
  });

  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const idempotencyKeyRef = useRef(null);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", {
        state: { from: "/checkout" },
        replace: true,
      });
    }
  }, [authLoading, user, navigate]);

  // Scope checkout recovery to the signed-in customer and heal an account
  // switch by discarding recovery data that belongs to a different customer.
  useEffect(() => {
    if (!user) {
      idempotencyKeyRef.current = null;
      return;
    }

    idempotencyKeyRef.current = getCheckoutIdempotencyKey(user.id);

    const recoveredOrder = readCheckoutRecovery(user.id);

    if (!recoveredOrder?.orderNumber) return;

    navigate(`/order-confirmation/${recoveredOrder.orderNumber}`, {
      state: { order: recoveredOrder },
      replace: true,
    });
  }, [user, navigate]);

  useEffect(() => {
    setForm((current) => ({
      ...current,
      fullName: current.fullName || user?.name || "",
      email: current.email || user?.email || "",
    }));
  }, [user]);

  const money = (value) =>
    `ETB ${Number(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  function updateField(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));

    setErrors((current) => ({
      ...current,
      [name]: undefined,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (submitting) return;

    if (items.length === 0) {
      toast.error("Your cart is empty.");
      return;
    }

    const validationErrors = validateForm(form);

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      toast.error("Please check the highlighted fields.");
      return;
    }

    setSubmitting(true);

    try {
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = getCheckoutIdempotencyKey(user.id);
      }

      const payload = {
        items: items.map((item) => ({
          productId: item.id,
          quantity: item.quantity,
        })),

        shipping: {
          fullName: form.fullName.trim(),
          email: form.email.trim() || null,
          phone: form.phone.trim(),
          address: form.address.trim(),
          city: form.city.trim(),
          postalCode: form.postalCode.trim() || null,
          country: form.country.trim() || "Ethiopia",
        },

        paymentMethod: "COD",
        notes: form.notes.trim() || null,
      };

      const response = await apiRequest("/api/orders", {
        method: "POST",
        headers: {
          "Idempotency-Key": idempotencyKeyRef.current,
        },
        body: JSON.stringify(payload),
      });

      const order = response.data;

      // Save the successful order before any other operation. Recovery is
      // scoped to this customer so an account switch cannot reuse it.
      saveCheckoutRecovery(user.id, order);

      toast.success("Order placed successfully.");

      navigate(
        `/order-confirmation/${order.orderNumber}`,
        {
          state: { order },
          replace: true,
        }
      );
    } catch (err) {
      console.error("Checkout error:", err);

      // A conflicting key can never be reused. Rotate it so the customer can
      // start a fresh checkout, even after a changed cart or lost response.
      if (err.status === 409) {
        resetCheckoutIdempotencyKey();
        idempotencyKeyRef.current = null;
      }

      toast.error(err.message || "Unable to place order.");
    } finally {
      setSubmitting(false);
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Checking your session...
        </p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (cartLoading && items.length === 0) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Loading your shopping bag...
        </p>
      </div>
    );
  }

  if (cartError && items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          We couldn't load your shopping bag
        </h1>

        <p className="mt-3 text-slate-500 dark:text-slate-400">{cartError}</p>

        <button
          type="button"
          onClick={() => refreshCart()}
          className="mt-6 inline-block rounded-full bg-violet-700 px-6 py-3 text-xs sm:text-sm font-semibold text-white dark:bg-violet-600"
        >
          Try again
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          {migrationError ? "We couldn't move your saved bag" : "Your cart is empty"}
        </h1>

        <p className="mt-3 text-slate-500 dark:text-slate-400">
          {migrationError || "Add products before checking out."}
        </p>

        {migrationError ? (
          <button
            type="button"
            onClick={retryMigration}
            className="mt-6 inline-block rounded-full bg-violet-700 px-6 py-3 text-xs sm:text-sm font-semibold text-white dark:bg-violet-600"
          >
            Try again
          </button>
        ) : (
          <Link
            to="/"
            className="mt-6 inline-block rounded-full bg-violet-700 dark:bg-violet-600 px-6 py-3 text-xs sm:text-sm font-semibold text-white"
          >
            Continue shopping
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <h1 className="text-xl sm:text-3xl font-bold text-slate-900 dark:text-white">
        Checkout
      </h1>

      <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
        Complete your shipping details to place your order.
      </p>

      {cartError && (
        <div className="mt-5 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:text-sm dark:border-red-900 dark:bg-red-950/30">
          <p className="text-red-800 dark:text-red-200">{cartError}</p>
          <button
            type="button"
            onClick={() => refreshCart()}
            className="shrink-0 rounded-full bg-red-700 px-4 py-2 font-semibold text-white hover:bg-red-800"
          >
            Retry
          </button>
        </div>
      )}

      <div className="mt-6 grid gap-6 sm:mt-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,0.8fr)] lg:gap-8">
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm sm:p-6"
        >
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Customer information
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                Full name *
              </label>

              <input
                id="checkout-fullName"
                name="fullName"
                value={form.fullName}
                onChange={updateField}
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? "checkout-fullName-error" : undefined}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-3 outline-none focus:border-slate-900"
              />

              {errors.fullName && (
                <p id="checkout-fullName-error" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.fullName}
                </p>
              )}
            </div>

            <div>
              <label className="mb-2 block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                Email *
              </label>

              <input
                id="checkout-email"
                type="email"
                name="email"
                value={form.email}
                onChange={updateField}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "checkout-email-error" : undefined}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-3 outline-none focus:border-slate-900"
              />

              {errors.email && (
                <p id="checkout-email-error" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.email}
                </p>
              )}
            </div>

            <div>
              <label className="mb-2 block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                Phone *
              </label>

              <input
                id="checkout-phone"
                name="phone"
                value={form.phone}
                onChange={updateField}
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={errors.phone ? "checkout-phone-error" : undefined}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-3 outline-none focus:border-slate-900"
              />

              {errors.phone && (
                <p id="checkout-phone-error" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.phone}
                </p>
              )}
            </div>

            <div>
              <label className="mb-2 block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                City *
              </label>

              <input
                id="checkout-city"
                name="city"
                value={form.city}
                onChange={updateField}
                aria-invalid={Boolean(errors.city)}
                aria-describedby={errors.city ? "checkout-city-error" : undefined}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-3 outline-none focus:border-slate-900"
              />

              {errors.city && (
                <p id="checkout-city-error" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.city}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="mb-2 block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                Shipping address *
              </label>

              <input
                id="checkout-address"
                name="address"
                value={form.address}
                onChange={updateField}
                aria-invalid={Boolean(errors.address)}
                aria-describedby={errors.address ? "checkout-address-error" : undefined}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-3 outline-none focus:border-slate-900"
              />

              {errors.address && (
                <p id="checkout-address-error" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.address}
                </p>
              )}
            </div>

            <div>
              <label className="mb-2 block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                Postal code
              </label>

              <input
                name="postalCode"
                value={form.postalCode}
                onChange={updateField}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-3 outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                Country
              </label>

              <input
                name="country"
                value={form.country}
                onChange={updateField}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-3 outline-none focus:border-slate-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-2 block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                Delivery instructions
              </label>

              <textarea
                name="notes"
                value={form.notes}
                onChange={updateField}
                rows={3}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-3 outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Payment method
            </h2>

            <label className="mt-3 flex items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-700 p-4">
              <input type="radio" checked readOnly />

              <span className="text-xs sm:text-sm font-medium text-slate-900 dark:text-white">
                Cash on Delivery
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting || cartLoading}
            className="w-full rounded-lg bg-violet-700 dark:bg-violet-600 py-3 font-semibold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Placing order..." : "Place order"}
          </button>
        </form>

        <aside className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm sm:p-6">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Order summary
          </h2>

          <div className="mt-4 space-y-4">
            {items.map((item) => (
              <div key={item.id} className="flex gap-3">
                <img
                  src={
                    getImageUrl(item.imageUrl || item.image) ||
                    "/assets/images/products/headphones.jpg"
                  }
                  alt={item.name}
                  className="h-14 w-14 shrink-0 rounded-lg object-cover"
                />

                <div className="min-w-0 flex-1">
                  <p className="break-words text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                    {item.name}
                  </p>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {item.quantity} × {money(item.price)}
                  </p>
                </div>

                <p className="shrink-0 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                  {money(Number(item.price) * item.quantity)}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-6 border-t border-slate-200 dark:border-slate-700 pt-4">
            <div className="flex justify-between text-xs sm:text-sm">
              <span className="text-slate-500 dark:text-slate-400">
                Items
              </span>

              <span className="font-semibold">{cartCount}</span>
            </div>

            <div className="mt-2 flex justify-between text-xs sm:text-sm">
              <span className="text-slate-500 dark:text-slate-400">
                Total
              </span>

              <span className="text-base sm:text-lg font-bold">
                {money(cartTotal)}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
