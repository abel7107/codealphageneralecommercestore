import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../services/api";

const STATUSES = ["All", "PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"];

function money(value) {
  return `ETB ${Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function SkeletonRow() {
  return (
    <div className="animate-pulse rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5">
      <div className="h-4 w-40 rounded bg-slate-200" />
      <div className="mt-3 h-3 w-24 rounded bg-slate-200" />
      <div className="mt-4 h-3 w-full rounded bg-slate-200" />
    </div>
  );
}

export default function MyOrders() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [page, setPage] = useState(1);
  const pageSize = 5;

  const loadOrders = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError("");

    try {
      const response = await apiRequest("/api/orders/my-orders");
      setOrders(response.data || []);
    } catch (err) {
      setLoadError(err.message || "Unable to load orders.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load orders after session restoration
    loadOrders();
  }, [loadOrders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const matchesSearch = order.orderNumber.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === "All" || order.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [orders, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedOrders = filteredOrders.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  if (!user) return null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-3xl font-bold text-slate-900 dark:text-white">My orders</h1>
          <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">Track and review your previous orders.</p>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search by order number..."
          className="min-w-0 flex-1 rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-3 text-xs sm:text-sm outline-none focus:border-slate-900"
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-3 text-xs sm:w-auto sm:text-sm outline-none focus:border-slate-900"
        >
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {status === "All" ? "All statuses" : status}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-6 space-y-4">
        {loading ? (
          Array.from({ length: 3 }).map((_, index) => <SkeletonRow key={index} />)
        ) : loadError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center dark:border-red-900 dark:bg-red-950/30">
            <h2 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white">We couldn't load your orders</h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">{loadError}</p>
            <button
              type="button"
              onClick={loadOrders}
              className="mt-5 rounded-full bg-violet-700 px-6 py-3 text-xs sm:text-sm font-semibold text-white dark:bg-violet-600"
            >
              Try again
            </button>
          </div>
        ) : pagedOrders.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-10 text-center">
            <h2 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white">No orders found</h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {orders.length === 0
                ? "You have not placed any orders yet."
                : "Try another search or status filter."}
            </p>
            <Link to="/" className="mt-6 inline-block rounded-full bg-violet-700 dark:bg-violet-600 px-6 py-3 text-xs sm:text-sm font-semibold text-white">
              Start shopping
            </Link>
          </div>
        ) : (
          pagedOrders.map((order) => (
            <article key={order.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="break-all text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">{order.orderNumber}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {new Date(order.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {order.status}
                  </span>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {order.paymentStatus}
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">{money(order.total)}</span>
                  <Link
                    to={`/orders/${order.id}`}
                    className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs font-semibold text-slate-900 dark:text-white transition hover:bg-slate-50 dark:hover:bg-slate-900"
                  >
                    View details
                  </Link>
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      {!loading && !loadError && filteredOrders.length > pageSize && (
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={currentPage === 1}
            className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs sm:text-sm font-semibold disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Page {currentPage} of {totalPages}
          </span>
          <button
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            disabled={currentPage === totalPages}
            className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs sm:text-sm font-semibold disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
