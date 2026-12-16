/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  LoaderCircle,
  Eye,
  X,
} from "lucide-react";
import { apiRequest } from "../../services/api";
import PageHeader from "../../components/admin/PageHeader";
import StatusBadge from "../../components/admin/StatusBadge";

function money(value) {
  return `ETB ${Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function AdminCustomers() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [customerOrders, setCustomerOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");
  const detailsRef = useRef(null);
  const detailsRequestRef = useRef(0);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);

      const response = await apiRequest(`/api/admin/customers?${params.toString()}`);
      setCustomers(response.data || []);
      setTotalPages(response.pagination?.totalPages || 1);
    } catch (err) {
      setLoadError(err.message || "Unable to load customers.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusFilter]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  async function loadCustomerOrders(customerId) {
    setOrdersLoading(true);
    setOrdersError("");

    try {
      const ordersResponse = await apiRequest(`/api/admin/customers/${customerId}/orders`);
      setCustomerOrders(ordersResponse.data || []);
    } catch (err) {
      setOrdersError(err.message || "Unable to load customer orders.");
    } finally {
      setOrdersLoading(false);
    }
  }

  async function openDetails(customerId) {
    if (detailsRef.current !== null) return;

    const requestId = detailsRequestRef.current + 1;
    detailsRequestRef.current = requestId;
    detailsRef.current = customerId;
    setSelectedCustomer({
      id: customerId,
      name: "",
      email: "",
      createdAt: new Date().toISOString(),
      totalSpending: 0,
    });
    setCustomerOrders([]);
    setDetailsLoading(true);
    setDetailsError("");
    setOrdersError("");

    try {
      const response = await apiRequest(`/api/admin/customers/${customerId}`);
      if (detailsRequestRef.current !== requestId) return;
      setSelectedCustomer(response.data);
      await loadCustomerOrders(customerId);
    } catch (err) {
      if (detailsRequestRef.current !== requestId) return;
      setDetailsError(err.message || "Unable to load customer details.");
    } finally {
      if (detailsRequestRef.current === requestId) {
        detailsRef.current = null;
        setDetailsLoading(false);
      }
    }
  }

  function closeDetails() {
    detailsRequestRef.current += 1;
    detailsRef.current = null;
    setDetailsLoading(false);
    setSelectedCustomer(null);
    setCustomerOrders([]);
    setDetailsError("");
    setOrdersError("");
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customers"
      />

      <section className="grid gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm md:grid-cols-3">
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3">
          <Search size={18} className="text-slate-400 dark:text-slate-500" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name or email..."
            className="w-full bg-transparent py-2 text-xs sm:text-sm outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs sm:text-sm"
        >
          <option value="">All customers</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm">
        {loadError ? (
          <div className="flex min-h-48 flex-col items-center justify-center px-5 text-center">
            <p className="font-semibold text-slate-800 dark:text-slate-100">We couldn't load customers</p>
            <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">{loadError}</p>
            <button
              type="button"
              onClick={fetchCustomers}
              className="mt-5 rounded-xl bg-violet-700 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white dark:bg-violet-600"
            >
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="flex min-h-48 items-center justify-center gap-3 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            <LoaderCircle className="animate-spin" size={22} />
            Loading customers...
          </div>
        ) : customers.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center px-5 text-center">
            <p className="font-semibold text-slate-800 dark:text-slate-100">No customers found</p>
            <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">Try adjusting your search or filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-left">
              <thead className="bg-slate-50 dark:bg-slate-900 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-semibold">Customer</th>
                  <th className="px-5 py-3 font-semibold">Email</th>
                  <th className="px-5 py-3 font-semibold">Registered</th>
                  <th className="px-5 py-3 font-semibold">Orders</th>
                  <th className="px-5 py-3 font-semibold">Spending</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((customer) => (
                  <tr key={customer.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-900">
                    <td className="px-5 py-3 font-semibold text-slate-900 dark:text-white">{customer.name}</td>
                    <td className="px-5 py-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">{customer.email}</td>
                    <td className="px-5 py-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {new Date(customer.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">{customer._count?.orders ?? 0}</td>
                    <td className="px-5 py-3 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                      {money(customer.totalSpending)}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={customer.isActive ? "Active" : "Disabled"} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => openDetails(customer.id)}
                        disabled={detailsLoading}
                        className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-700 hover:text-slate-950 dark:hover:text-white"
                        title="View details"
                      >
                        {detailsLoading && selectedCustomer?.id === customer.id ? (
                          <LoaderCircle size={18} className="animate-spin" />
                        ) : (
                          <Eye size={18} />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {!loading && totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={page === 1}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs sm:text-sm font-semibold disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            disabled={page === totalPages}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs sm:text-sm font-semibold disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      {selectedCustomer && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/60 dark:bg-black/60 p-3 sm:p-4">
          <div className="my-auto w-full max-w-4xl rounded-2xl bg-white dark:bg-slate-800 shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-700 px-4 py-4 sm:px-6 sm:py-5">
              <div className="min-w-0">
                <h2 className="break-words text-base sm:text-xl font-bold text-slate-900 dark:text-white">
                  {detailsLoading ? "Loading customer details" : selectedCustomer.name}
                </h2>
                {!detailsLoading && (
                  <p className="mt-1 break-all text-xs sm:text-sm text-slate-500 dark:text-slate-400">{selectedCustomer.email}</p>
                )}
              </div>
              <button onClick={closeDetails} className="shrink-0 rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700">
                <X size={21} />
              </button>
            </div>

            <div className="max-h-[75vh] overflow-y-auto p-4 sm:p-5">
              {detailsLoading ? (
                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <LoaderCircle className="animate-spin" size={20} />
                  Loading details...
                </div>
              ) : detailsError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-center dark:border-red-900 dark:bg-red-950/30">
                  <p className="text-xs sm:text-sm text-red-700 dark:text-red-300">{detailsError}</p>
                  <button
                    type="button"
                    onClick={() => openDetails(selectedCustomer.id)}
                    className="mt-4 rounded-xl bg-violet-700 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white dark:bg-violet-600"
                  >
                    Try again
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900 p-4">
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">Contact</h3>
                      <p className="mt-2 text-xs sm:text-sm text-slate-900 dark:text-white">{selectedCustomer.phone || "Not available"}</p>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">{selectedCustomer.contactEmail}</p>
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900 p-4">
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">Registration</h3>
                      <p className="mt-2 text-xs sm:text-sm text-slate-900 dark:text-white">
                        {new Date(selectedCustomer.createdAt).toLocaleString()}
                      </p>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                        {selectedCustomer.isActive ? "Active account" : "Disabled account"}
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900 p-4">
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">Spending</h3>
                      <p className="mt-2 text-xs sm:text-sm text-slate-900 dark:text-white">
                        {selectedCustomer._count?.orders ?? 0} orders
                      </p>
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                        {money(selectedCustomer.totalSpending)}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">Order history</h3>
                    {ordersLoading ? (
                      <div className="mt-3 flex items-center gap-2 text-slate-500 dark:text-slate-400">
                        <LoaderCircle className="animate-spin" size={18} />
                        Loading orders...
                      </div>
                    ) : ordersError ? (
                      <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                        <p>{ordersError}</p>
                        <button
                          type="button"
                          onClick={() => loadCustomerOrders(selectedCustomer.id)}
                          className="mt-2 font-semibold underline"
                        >
                          Try again
                        </button>
                      </div>
                    ) : customerOrders.length === 0 ? (
                      <p className="mt-3 text-xs sm:text-sm text-slate-500 dark:text-slate-400">No orders found.</p>
                    ) : (
                      <div className="mt-3 space-y-3">
                        {customerOrders.map((order) => (
                          <div key={order.id} className="flex flex-col gap-2 rounded-xl border border-slate-100 dark:border-slate-700 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
                            <div className="min-w-0">
                              <p className="break-all text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">{order.orderNumber}</p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {new Date(order.createdAt).toLocaleDateString()} · {order.status}
                              </p>
                            </div>
                            <p className="shrink-0 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">{money(order.total)}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
