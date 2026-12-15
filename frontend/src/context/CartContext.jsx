/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import { apiRequest } from "../services/api";

const CartContext = createContext(null);
const GUEST_CART_KEY = "shopora_guest_cart";

function normalizeBackendItem(item) {
  return {
    ...item.product,
    price: Number(item.product.price),
    quantity: item.quantity,
    cartItemId: item.id,
  };
}

function readGuestCart() {
  try {
    return JSON.parse(localStorage.getItem(GUEST_CART_KEY) || "[]");
  } catch {
    return [];
  }
}

function writeGuestCart(items) {
  localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
}

function applyServerCart(setItems, data) {
  setItems((data?.items || []).map(normalizeBackendItem));
}

export function CartProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [migrationError, setMigrationError] = useState("");
  const [pendingItems, setPendingItems] = useState(() => new Set());

  const pendingKeys = useRef(new Set());
  const migrationInFlight = useRef(false);
  const previousUserId = useRef(null);

  const beginMutation = useCallback((key, productId = null) => {
    if (pendingKeys.current.has(key)) return false;
    pendingKeys.current.add(key);

    if (productId !== null) {
      setPendingItems((current) => {
        const next = new Set(current);
        next.add(productId);
        return next;
      });
    }

    return true;
  }, []);

  const endMutation = useCallback((key, productId = null) => {
    pendingKeys.current.delete(key);

    if (productId !== null) {
      setPendingItems((current) => {
        const next = new Set(current);
        next.delete(productId);
        return next;
      });
    }
  }, []);

  const isItemPending = useCallback(
    (productId) => pendingItems.has(productId),
    [pendingItems]
  );

  const refreshCart = useCallback(
    async ({ throwOnError = false, silent = false } = {}) => {
      if (!user) {
        setItems(readGuestCart());
        setError("");
        setLoading(false);
        return true;
      }

      if (!silent) setLoading(true);
      setError("");

      try {
        const response = await apiRequest("/api/cart");
        applyServerCart(setItems, response.data);
        return true;
      } catch (err) {
        setError(err.message || "Unable to load your bag.");
        if (throwOnError) throw err;
        return false;
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user]
  );

  const retryMigration = useCallback(async () => {
    if (!user || migrationInFlight.current) return false;

    const guestItems = readGuestCart();

    if (guestItems.length === 0) {
      setMigrationError("");
      return refreshCart();
    }

    migrationInFlight.current = true;
    setLoading(true);
    setError("");
    setMigrationError("");

    const failedItems = [];
    let latestCart = null;

    try {
      for (const item of guestItems) {
        try {
          const response = await apiRequest("/api/cart/items", {
            method: "POST",
            body: JSON.stringify({
              productId: item.id,
              quantity: item.quantity,
            }),
          });
          latestCart = response.data;
        } catch {
          failedItems.push(item);
        }
      }
    } finally {
      migrationInFlight.current = false;
    }

    if (failedItems.length > 0) {
      writeGuestCart(failedItems);
      setMigrationError(
        failedItems.length === guestItems.length
          ? "We couldn't move the items saved in your guest bag. They are still saved on this device."
          : `${failedItems.length} item${failedItems.length === 1 ? "" : "s"} from your guest bag are still saved on this device and could not be moved.`
      );
    } else {
      localStorage.removeItem(GUEST_CART_KEY);
      setMigrationError("");
    }

    if (latestCart) {
      applyServerCart(setItems, latestCart);
    }

    await refreshCart();

    return failedItems.length === 0;
  }, [user, refreshCart]);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      previousUserId.current = null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read guest cart from local storage
      setItems(readGuestCart());
      setError("");
      setMigrationError("");
      setLoading(false);
      return;
    }

    if (previousUserId.current !== user.id) {
      previousUserId.current = user.id;
      setItems([]);
      setError("");
      setMigrationError("");
    }

    retryMigration();
  }, [authLoading, user, retryMigration]);

  async function addToCart(product, quantity = 1) {
    if (user) {
      const key = `item:${product.id}`;
      if (!beginMutation(key, product.id)) return false;

      try {
        await apiRequest("/api/cart/items", {
          method: "POST",
          body: JSON.stringify({
            productId: product.id,
            quantity,
          }),
        });

        await refreshCart({ throwOnError: true, silent: true });
        return true;
      } finally {
        endMutation(key, product.id);
      }
    }

    setItems((current) => {
      const existing = current.find((item) => item.id === product.id);

      let next;

      if (existing) {
        next = current.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + quantity }
            : item
        );
      } else {
        next = [
          ...current,
          {
            ...product,
            price: Number(product.price),
            quantity,
          },
        ];
      }

      writeGuestCart(next);
      return next;
    });

    setError("");

    return true;
  }

  async function updateQuantity(productId, quantity) {
    if (quantity < 1) {
      return removeItem(productId);
    }

    if (user) {
      const key = `item:${productId}`;
      if (!beginMutation(key, productId)) return false;

      try {
        await apiRequest(`/api/cart/items/${productId}`, {
          method: "PATCH",
          body: JSON.stringify({ quantity }),
        });

        await refreshCart({ throwOnError: true, silent: true });
        return true;
      } finally {
        endMutation(key, productId);
      }
    }

    setItems((current) => {
      const next = current.map((item) =>
        item.id === productId ? { ...item, quantity } : item
      );

      writeGuestCart(next);
      return next;
    });

    setError("");

    return true;
  }

  async function removeItem(productId) {
    if (user) {
      const key = `item:${productId}`;
      if (!beginMutation(key, productId)) return false;

      try {
        await apiRequest(`/api/cart/items/${productId}`, {
          method: "DELETE",
        });

        await refreshCart({ throwOnError: true, silent: true });
        return true;
      } finally {
        endMutation(key, productId);
      }
    }

    setItems((current) => {
      const next = current.filter((item) => item.id !== productId);

      writeGuestCart(next);
      return next;
    });

    setError("");

    return true;
  }

  // Propagate backend errors so checkout recovery can retry.
  async function clearCart() {
    const key = "cart:clear";
    if (!beginMutation(key)) return false;

    try {
      if (user) {
        await apiRequest("/api/cart", {
          method: "DELETE",
        });
      } else {
        localStorage.removeItem(GUEST_CART_KEY);
      }

      setItems([]);
      setError("");
      return true;
    } finally {
      endMutation(key);
    }
  }

  // Remove only the quantities that belong to the placed order so items added
  // after checkout are preserved. The backend reconciles idempotently.
  async function reconcileCartAfterOrder(orderNumber) {
    if (!user) {
      await clearCart();
      return;
    }

    const key = "cart:reconcile";
    if (!beginMutation(key)) return false;

    try {
      await apiRequest("/api/cart/reconcile", {
        method: "POST",
        body: JSON.stringify({ orderNumber }),
      });

      await refreshCart({ throwOnError: true, silent: true });
      return true;
    } finally {
      endMutation(key);
    }
  }

  const cartCount = items.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const cartTotal = items.reduce(
    (total, item) => total + Number(item.price) * item.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        items,
        loading,
        error,
        migrationError,
        pendingItems,
        isItemPending,
        cartCount,
        cartTotal,
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
        reconcileCartAfterOrder,
        refreshCart,
        retryMigration,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error("useCart must be used inside CartProvider");
  }

  return context;
}
