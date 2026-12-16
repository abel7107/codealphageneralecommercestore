/* eslint-disable react-hooks/set-state-in-effect */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Package,
  X,
  LoaderCircle,
  RefreshCw,
  Image as ImageIcon,
} from "lucide-react";

import { apiRequest, getImageUrl } from "../../services/api";
import PageHeader from "../../components/admin/PageHeader";
import StatusBadge from "../../components/admin/StatusBadge";
import { useToast } from "../../context/ToastContext";
import {
  validateMaxLength,
  validatePrice,
  validateRequired,
  validateStock,
} from "../../utils/validation";

const emptyForm = {
  name: "",
  slug: "",
  description: "",
  price: "",
  stock: "0",
  imageUrl: "",
  categoryId: "",
  isActive: true,
};

function createSlug(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function formatMoney(value) {
  return `ETB ${Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function Products() {
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  const savingRef = useRef(false);
  const deletingRef = useRef(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState({});
  const [imageFile, setImageFile] = useState(null);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      const params = new URLSearchParams({
        limit: "100",
        sortBy: "createdAt",
        order: "desc",
        includeInactive: "true",
      });

      if (search.trim()) {
        params.set("search", search.trim());
      }

      if (categoryFilter !== "all") {
        params.set("categoryId", categoryFilter);
      }

      const response = await apiRequest(
        `/api/products?${params.toString()}`
      );

      setProducts(response.data || []);
    } catch (err) {
      setLoadError(err.message || "Unable to load products.");
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter]);

  async function fetchCategories() {
    try {
      const response = await apiRequest("/api/categories");
      setCategories(response.data || []);
    } catch (err) {
      setLoadError(err.message || "Unable to load categories.");
    }
  }

  useEffect(() => {
    fetchCategories();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProducts();
    }, 300);

    return () => clearTimeout(timer);
  }, [fetchProducts]);

  const filteredCount = products.length;

  const totalStock = useMemo(
    () => products.reduce((total, product) => total + product.stock, 0),
    [products]
  );

  function openCreateModal() {
    setEditingProduct(null);
    setForm(emptyForm);
    setFormErrors({});
    setImageFile(null);
    setError("");
    setModalOpen(true);
  }

  function openEditModal(product) {
    setEditingProduct(product);

    setForm({
      name: product.name || "",
      slug: product.slug || "",
      description: product.description || "",
      price: String(product.price ?? ""),
      stock: String(product.stock ?? 0),
      imageUrl: product.imageUrl || "",
      categoryId: String(product.categoryId),
      isActive: product.isActive ?? true,
    });
    setImageFile(null);
    setFormErrors({});

    setError("");
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setEditingProduct(null);
    setForm(emptyForm);
    setFormErrors({});
    setImageFile(null);
  }

  function updateField(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
      ...(name === "name" && !editingProduct
        ? { slug: createSlug(value) }
        : {}),
    }));

    setFormErrors((current) => ({
      ...current,
      [name]: undefined,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (savingRef.current) return;

    setError("");

    const nextErrors = {};
    const nameError =
      validateRequired(form.name, "Product name") ||
      validateMaxLength(form.name, 120, "Product name");
    const slugError =
      validateRequired(form.slug, "Product slug") ||
      (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())
        ? "Use lowercase letters, numbers, and hyphens only."
        : "");
    const categoryError = validateRequired(form.categoryId, "Category");
    const priceError = validatePrice(form.price);
    const stockError = validateStock(form.stock);

    if (nameError) nextErrors.name = nameError;
    if (slugError) nextErrors.slug = slugError;
    if (categoryError) nextErrors.categoryId = categoryError;
    if (priceError) nextErrors.price = priceError;
    if (stockError) nextErrors.stock = stockError;

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    const price = Number(form.price);
    const stock = Number(form.stock);

    savingRef.current = true;
    setSaving(true);

    let imageUrl = form.imageUrl.trim() || null;

    try {
      if (imageFile) {
        const formData = new FormData();
        formData.append("image", imageFile);

        const uploadData = await apiRequest("/api/uploads/product-image", {
          method: "POST",
          body: formData,
        });

        imageUrl = uploadData.data.url;
      }

      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim() || createSlug(form.name),
        description: form.description.trim(),
        price,
        stock,
        imageUrl,
        categoryId: Number(form.categoryId),
        isActive: Boolean(form.isActive),
      };

      if (editingProduct) {
        await apiRequest(`/api/products/${editingProduct.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });

        toast.success("Product updated successfully.");
      } else {
        await apiRequest("/api/products", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        toast.success("Product created successfully.");
      }

      setModalOpen(false);
      setEditingProduct(null);
      setForm(emptyForm);
      setFormErrors({});
      setImageFile(null);

      await fetchProducts();
    } catch (err) {
      toast.error(err.message || "Unable to save product.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function handleDelete(product) {
    if (deletingRef.current !== null) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete "${product.name}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    deletingRef.current = product.id;
    setDeletingId(product.id);
    setError("");

    try {
      await apiRequest(`/api/products/${product.id}`, {
        method: "DELETE",
      });

      toast.success(`"${product.name}" was deleted successfully.`);
      await fetchProducts();
    } catch (err) {
      toast.error(err.message || "Unable to delete product.");
    } finally {
      deletingRef.current = null;
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-7">
      {/* Page heading */}
      <PageHeader
        title="Products"
        actions={
          <button
            onClick={openCreateModal}
            className="flex items-center justify-center gap-2 rounded-xl bg-violet-700 dark:bg-violet-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition hover:bg-violet-800"
          >
            <Plus size={18} />
            Add Product
          </button>
        }
      />

      {/* Notifications */}
      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 dark:bg-red-900/30 p-4 text-xs sm:text-sm text-red-700 dark:text-red-400">
          <p>{error}</p>
          <button onClick={() => setError("")} aria-label="Dismiss error">
            <X size={18} />
          </button>
        </div>
      )}

      {/* Summary cards */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-700">
              <Package size={22} />
            </div>
            <div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Products displayed</p>
              <h2 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white">
                {filteredCount}
              </h2>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-700">
              <Package size={22} />
            </div>
            <div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Stock in displayed products</p>
              <h2 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white">
                {totalStock.toLocaleString()}
              </h2>
            </div>
          </div>
        </div>
      </section>

      {/* Search and filter */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm sm:flex-row">
        <div className="flex flex-1 items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3">
          <Search size={19} className="text-slate-400 dark:text-slate-500" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search product name or description..."
            className="w-full bg-transparent text-xs sm:text-sm outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-xs sm:text-sm outline-none"
        >
          <option value="all">All categories</option>

          {categories.map((category) => (
            <option key={category.id} value={String(category.id)}>
              {category.name}
            </option>
          ))}
        </select>

        <button
          onClick={fetchProducts}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 disabled:opacity-50"
        >
          <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </section>

      {/* Products table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 px-5 py-3">
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white">All Products</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {products.length} products in this result
            </p>
          </div>
        </div>

        {loadError ? (
          <div className="flex min-h-48 flex-col items-center justify-center px-5 text-center">
            <h3 className="font-semibold text-slate-800 dark:text-slate-100">We couldn't load products</h3>
            <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">{loadError}</p>
            <button
              type="button"
              onClick={fetchProducts}
              className="mt-5 rounded-xl bg-violet-700 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white dark:bg-violet-600"
            >
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="flex min-h-48 items-center justify-center gap-3 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            <LoaderCircle className="animate-spin" size={22} />
            Loading products...
          </div>
        ) : products.length === 0 ? (
          <div className="flex min-h-52 flex-col items-center justify-center px-5 text-center">
            <Package size={35} className="text-slate-300 dark:text-slate-600" />
            <h3 className="mt-4 font-semibold text-slate-800 dark:text-slate-100">
              No products found
            </h3>
            <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Try another search or add your first product.
            </p>
            <button
              onClick={openCreateModal}
              className="mt-5 rounded-xl bg-violet-700 dark:bg-violet-600 px-5 py-3 text-xs sm:text-sm font-semibold text-white"
            >
              Add Product
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead className="bg-slate-50 dark:bg-slate-900 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-semibold">Product</th>
                  <th className="px-5 py-3 font-semibold">Category</th>
                  <th className="px-5 py-3 font-semibold">Price</th>
                  <th className="px-5 py-3 font-semibold">Stock</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {products.map((product) => (
                  <tr key={product.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-900">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-700">
                          {product.imageUrl ? (
                            <img
                              src={getImageUrl(product.imageUrl) || "/assets/images/products/headphones.jpg"}
                              alt={product.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <ImageIcon size={21} className="text-slate-400 dark:text-slate-500" />
                          )}
                        </div>

                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {product.name}
                          </p>
                          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                            {product.slug}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {product.category?.name || "Uncategorized"}
                    </td>

                    <td className="px-5 py-3 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                      {formatMoney(product.price)}
                    </td>

                    <td className="px-5 py-3">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          product.stock === 0
                            ? "bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400"
                            : product.stock < 5
                              ? "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400"
                              : "bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400"
                        }`}
                      >
                        {product.stock} in stock
                      </span>
                    </td>

                    <td className="px-5 py-3">
                      <StatusBadge status={product.isActive ? "Active" : "Inactive"} />
                    </td>

                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => openEditModal(product)}
                          title="Edit product"
                          className="rounded-lg p-2 text-slate-500 dark:text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-violet-700 dark:hover:text-violet-400"
                        >
                          <Pencil size={18} />
                        </button>

                        <button
                          onClick={() => handleDelete(product)}
                          title="Delete product"
                          disabled={deletingId === product.id}
                          className="rounded-lg p-2 text-red-500 transition hover:bg-red-50 disabled:opacity-40 dark:bg-red-900/30"
                        >
                          {deletingId === product.id ? (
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
      </section>

      {/* Create / Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/60 dark:bg-black/60 p-3 sm:p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-800 shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-700 px-4 py-4 sm:px-6 sm:py-5">
              <div className="min-w-0">
                <h2 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white">
                  {editingProduct ? "Edit Product" : "Add New Product"}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Enter the product information below.
                </p>
              </div>

              <button
                onClick={closeModal}
                disabled={saving}
                className="shrink-0 rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
                aria-label="Close form"
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="max-h-[75vh] space-y-5 overflow-y-auto p-4 sm:p-5">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-900/30 p-3 text-xs sm:text-sm text-red-700 dark:text-red-400">
                  {error}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Product Name *
                  </label>
                  <input
                    id="product-name"
                    name="name"
                    value={form.name}
                    onChange={updateField}
                    required
                    maxLength={120}
                    aria-invalid={Boolean(formErrors.name)}
                    aria-describedby={formErrors.name ? "product-name-error" : undefined}
                    placeholder="e.g. Wireless Headphones"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm outline-none focus:border-violet-500"
                  />
                  {formErrors.name && (
                    <p id="product-name-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{formErrors.name}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Product Slug *
                  </label>
                  <input
                    id="product-slug"
                    name="slug"
                    value={form.slug}
                    onChange={updateField}
                    required
                    pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                    title="Use lowercase letters, numbers, and hyphens only."
                    aria-invalid={Boolean(formErrors.slug)}
                    aria-describedby={formErrors.slug ? "product-slug-error" : undefined}
                    placeholder="wireless-headphones"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm outline-none focus:border-violet-500"
                  />
                  {formErrors.slug && (
                    <p id="product-slug-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{formErrors.slug}</p>
                  )}
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                    Used in product URLs. Lowercase letters and hyphens only.
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Price (ETB) *
                  </label>
                  <input
                    id="product-price"
                    type="number"
                    name="price"
                    value={form.price}
                    onChange={updateField}
                    min="0.01"
                    step="0.01"
                    required
                    aria-invalid={Boolean(formErrors.price)}
                    aria-describedby={formErrors.price ? "product-price-error" : undefined}
                    placeholder="1499.99"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm outline-none focus:border-violet-500"
                  />
                  {formErrors.price && (
                    <p id="product-price-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{formErrors.price}</p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Stock Quantity *
                  </label>
                  <input
                    id="product-stock"
                    type="number"
                    name="stock"
                    value={form.stock}
                    onChange={updateField}
                    min="0"
                    step="1"
                    required
                    aria-invalid={Boolean(formErrors.stock)}
                    aria-describedby={formErrors.stock ? "product-stock-error" : undefined}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm outline-none focus:border-violet-500"
                  />
                  {formErrors.stock && (
                    <p id="product-stock-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{formErrors.stock}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Category *
                  </label>
                  <select
                    id="product-category"
                    name="categoryId"
                    value={form.categoryId}
                    onChange={updateField}
                    required
                    aria-invalid={Boolean(formErrors.categoryId)}
                    aria-describedby={formErrors.categoryId ? "product-category-error" : undefined}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-xs sm:text-sm outline-none focus:border-violet-500"
                  >
                    <option value="">Select a category</option>
                    {categories.map((category) => (
                      <option key={category.id} value={String(category.id)}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                  {formErrors.categoryId && (
                    <p id="product-category-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{formErrors.categoryId}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Active
                  </label>
                  <label className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm">
                    <input
                      type="checkbox"
                      checked={Boolean(form.isActive)}
                      onChange={(e) =>
                        setForm((current) => ({ ...current, isActive: e.target.checked }))
                      }
                    />
                    Product is visible in the store
                  </label>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Upload image
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => setImageFile(event.target.files?.[0] || null)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm"
                  />
                  {imageFile && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{imageFile.name}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Image URL
                  </label>
                  <input
                    type="url"
                    name="imageUrl"
                    value={form.imageUrl}
                    onChange={updateField}
                    placeholder="https://example.com/product.jpg"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm outline-none focus:border-violet-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Description
                  </label>
                  <textarea
                    name="description"
                    value={form.description}
                    onChange={updateField}
                    rows={4}
                    placeholder="Describe the product..."
                    className="w-full resize-y rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs sm:text-sm outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 dark:border-slate-700 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-3 text-center text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-700 dark:bg-violet-600 px-6 py-3 text-xs sm:w-auto sm:text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60"
                >
                  {saving && <LoaderCircle size={17} className="animate-spin" />}
                  {saving
                    ? "Saving..."
                    : editingProduct
                      ? "Save Changes"
                      : "Create Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
