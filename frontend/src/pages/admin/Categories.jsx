/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useRef, useState } from "react";
import { Pencil, Trash2, LoaderCircle } from "lucide-react";
import { apiRequest } from "../../services/api";
import PageHeader from "../../components/admin/PageHeader";
import { useToast } from "../../context/ToastContext";
import { validateRequired } from "../../utils/validation";

export default function Categories() {
  const toast = useToast();

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState("");

  const savingRef = useRef(false);
  const deletingRef = useRef(null);

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await apiRequest("/api/categories");
      setCategories(response.data || []);
    } catch (err) {
      setLoadError(err.message || "Unable to load categories.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (savingRef.current) return;

    const requiredError = validateRequired(name, "Category name");
    if (requiredError) {
      setNameError(requiredError);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setNameError("");

    try {
      if (editing) {
        await apiRequest(`/api/categories/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify({ name: name.trim() }),
        });
        toast.success("Category updated.");
      } else {
        await apiRequest("/api/categories", {
          method: "POST",
          body: JSON.stringify({ name: name.trim() }),
        });
        toast.success("Category created.");
      }
      setName("");
      setEditing(null);
      await fetchCategories();
    } catch (err) {
      toast.error(err.message || "Unable to save category.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function handleDelete(category) {
    if (deletingRef.current !== null) return;

    if (!window.confirm(`Delete "${category.name}"?`)) return;

    deletingRef.current = category.id;
    setDeletingId(category.id);

    try {
      await apiRequest(`/api/categories/${category.id}`, { method: "DELETE" });
      toast.success("Category deleted.");
      await fetchCategories();
    } catch (err) {
      toast.error(err.message || "Unable to delete category.");
    } finally {
      deletingRef.current = null;
      setDeletingId(null);
    }
  }

  const filtered = categories.filter((category) =>
    category.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Categories"
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <input
            id="category-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameError("");
            }}
            placeholder="Category name"
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? "category-name-error" : undefined}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm"
          />
          {nameError && (
            <p id="category-name-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{nameError}</p>
          )}
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-violet-700 dark:bg-violet-600 px-5 py-3 text-xs sm:text-sm font-semibold text-white disabled:opacity-60"
        >
          {saving ? "Saving..." : editing ? "Update" : "Add"}
        </button>
        {editing && (
          <button
            type="button"
            onClick={() => { setEditing(null); setName(""); }}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm"
          >
            Cancel
          </button>
        )}
      </form>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search categories..."
        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm sm:max-w-sm"
      />

      {loadError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-10 text-center dark:border-red-900 dark:bg-red-950/30">
          <p className="text-xs sm:text-sm text-red-700 dark:text-red-300">{loadError}</p>
          <button
            type="button"
            onClick={fetchCategories}
            disabled={loading}
            className="mt-4 rounded-xl bg-violet-700 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white disabled:opacity-60 dark:bg-violet-600"
          >
            Try again
          </button>
        </div>
      ) : loading ? (
        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
          <LoaderCircle className="animate-spin" /> Loading...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm">
          <table className="w-full min-w-[480px] text-left">
            <thead className="bg-slate-50 dark:bg-slate-900 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Products</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-5 py-12 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    {categories.length === 0
                      ? "No categories yet. Add your first category above."
                      : "No categories match your search."}
                  </td>
                </tr>
              )}
              {filtered.map((category) => (
                <tr key={category.id}>
                  <td className="px-5 py-3 font-semibold text-slate-900 dark:text-white">{category.name}</td>
                  <td className="px-5 py-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    {category._count?.products ?? 0}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => { setEditing(category); setName(category.name); }}
                        className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        <Pencil size={18} />
                      </button>
                      <button
                        onClick={() => handleDelete(category)}
                        disabled={deletingId === category.id}
                        title="Delete category"
                        className="rounded-lg p-2 text-red-500 hover:bg-red-50 disabled:opacity-40 dark:bg-red-900/30"
                      >
                        {deletingId === category.id ? (
                          <LoaderCircle size={18} className="animate-spin" />
                        ) : (
                          <Trash2 size={18} />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
