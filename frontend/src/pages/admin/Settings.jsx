import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { apiRequest } from "../../services/api";
import PageHeader from "../../components/admin/PageHeader";
import { useToast } from "../../context/ToastContext";
import {
  validateEmail,
  validateRequired,
  validateShippingFee,
} from "../../utils/validation";

export default function Settings() {
  const toast = useToast();

  const [form, setForm] = useState({
    storeName: "",
    storeDescription: "",
    contactEmail: "",
    contactPhone: "",
    currency: "ETB",
    shippingFee: "0",
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const savingRef = useRef(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      const response = await apiRequest("/api/admin/settings");
      const settings = response.data || {};
      setForm({
        storeName: settings.storeName || "",
        storeDescription: settings.storeDescription || "",
        contactEmail: settings.contactEmail || "",
        contactPhone: settings.contactPhone || "",
        currency: settings.currency || "ETB",
        shippingFee: String(settings.shippingFee ?? 0),
      });
    } catch (err) {
      setLoadError(err.message || "Unable to load settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load settings before rendering the form
    loadSettings();
  }, [loadSettings]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (savingRef.current) return;

    const nextErrors = {};
    const storeNameError = validateRequired(form.storeName, "Store name");
    const currencyError = validateRequired(form.currency, "Currency");
    const contactEmailError = validateEmail(form.contactEmail, { required: false });
    const shippingFeeError = validateShippingFee(form.shippingFee);

    if (storeNameError) nextErrors.storeName = storeNameError;
    if (currencyError) nextErrors.currency = currencyError;
    if (contactEmailError) nextErrors.contactEmail = contactEmailError;
    if (shippingFeeError) nextErrors.shippingFee = shippingFeeError;

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      await apiRequest("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          storeName: form.storeName.trim(),
          storeDescription: form.storeDescription.trim() || null,
          contactEmail: form.contactEmail.trim() || null,
          contactPhone: form.contactPhone.trim() || null,
          currency: form.currency.trim(),
          shippingFee: Number(form.shippingFee),
        }),
      });
      toast.success("Settings updated successfully.");
    } catch (err) {
      toast.error(err.message || "Unable to update settings.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-48 items-center justify-center gap-3 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
        <LoaderCircle className="animate-spin" size={22} />
        Loading settings...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-5">
        <PageHeader title="Settings" />
        <div className="max-w-2xl rounded-2xl border border-red-200 bg-red-50 p-4 text-center dark:border-red-900 dark:bg-red-950/30 sm:p-6">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">We couldn't load the store settings</h2>
          <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">{loadError}</p>
          <button
            type="button"
            onClick={loadSettings}
            className="mt-5 rounded-xl bg-violet-700 px-5 py-3 text-xs sm:text-sm font-semibold text-white dark:bg-violet-600"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
      />

      <form onSubmit={handleSubmit} className="max-w-2xl space-y-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm sm:p-5">
        <div>
          <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">Store name</label>
          <input
            id="settings-store-name"
            name="storeName"
            value={form.storeName}
            onChange={updateField}
            required
            aria-invalid={Boolean(errors.storeName)}
            aria-describedby={errors.storeName ? "settings-store-name-error" : undefined}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm"
          />
          {errors.storeName && (
            <p id="settings-store-name-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.storeName}</p>
          )}
        </div>

        <div>
          <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">Store description</label>
          <textarea
            name="storeDescription"
            value={form.storeDescription}
            onChange={updateField}
            rows={3}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm"
          />
        </div>

        <div>
          <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">Contact email</label>
          <input
            id="settings-contact-email"
            type="email"
            name="contactEmail"
            value={form.contactEmail}
            onChange={updateField}
            aria-invalid={Boolean(errors.contactEmail)}
            aria-describedby={errors.contactEmail ? "settings-contact-email-error" : undefined}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm"
          />
          {errors.contactEmail && (
            <p id="settings-contact-email-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.contactEmail}</p>
          )}
        </div>

        <div>
          <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">Contact phone</label>
          <input
            name="contactPhone"
            value={form.contactPhone}
            onChange={updateField}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm"
          />
        </div>

        <div>
          <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">Currency</label>
          <input
            id="settings-currency"
            name="currency"
            value={form.currency}
            onChange={updateField}
            required
            aria-invalid={Boolean(errors.currency)}
            aria-describedby={errors.currency ? "settings-currency-error" : undefined}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm"
          />
          {errors.currency && (
            <p id="settings-currency-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.currency}</p>
          )}
        </div>

        <div>
          <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">Shipping fee</label>
          <input
            id="settings-shipping-fee"
            type="number"
            name="shippingFee"
            value={form.shippingFee}
            onChange={updateField}
            min="0"
            step="0.01"
            aria-invalid={Boolean(errors.shippingFee)}
            aria-describedby={errors.shippingFee ? "settings-shipping-fee-error" : undefined}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm"
          />
          {errors.shippingFee && (
            <p id="settings-shipping-fee-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.shippingFee}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-violet-700 dark:bg-violet-600 px-5 py-3 text-xs sm:text-sm font-semibold text-white disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save settings"}
        </button>
      </form>
    </div>
  );
}
