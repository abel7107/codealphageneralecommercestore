import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { apiRequest } from "../../services/api";
import PageHeader from "../../components/admin/PageHeader";
import { useToast } from "../../context/ToastContext";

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
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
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
        toast.error(err.message || "Unable to load settings.");
      } finally {
        setLoading(false);
      }
    })();
  }, [toast]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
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

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Store configuration"
        title="Settings"
        description="Manage your store information and preferences."
      />

      <form onSubmit={handleSubmit} className="max-w-2xl space-y-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm">
        <div>
          <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">Store name</label>
          <input
            name="storeName"
            value={form.storeName}
            onChange={updateField}
            required
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm"
          />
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
            type="email"
            name="contactEmail"
            value={form.contactEmail}
            onChange={updateField}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm"
          />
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
            name="currency"
            value={form.currency}
            onChange={updateField}
            required
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm"
          />
        </div>

        <div>
          <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">Shipping fee</label>
          <input
            type="number"
            name="shippingFee"
            value={form.shippingFee}
            onChange={updateField}
            min="0"
            step="0.01"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm"
          />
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
