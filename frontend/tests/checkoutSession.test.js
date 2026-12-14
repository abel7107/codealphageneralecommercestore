import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

class MemoryStorage {
  #data = new Map();

  getItem(key) {
    return this.#data.has(key) ? this.#data.get(key) : null;
  }

  setItem(key, value) {
    this.#data.set(key, String(value));
  }

  removeItem(key) {
    this.#data.delete(key);
  }
}

globalThis.sessionStorage = new MemoryStorage();

const {
  clearCheckoutSession,
  ensureCheckoutOwner,
  getCheckoutIdempotencyKey,
  readCheckoutRecovery,
  resetCheckoutIdempotencyKey,
  saveCheckoutRecovery,
} = await import("../src/services/checkoutSession.js");

describe("checkoutSession recovery scoping", () => {
  beforeEach(() => {
    clearCheckoutSession();
  });

  it("stores and reads recovery only for the owning customer", () => {
    const order = { orderNumber: "ORD-1", total: 100 };

    saveCheckoutRecovery(1, order);

    assert.deepEqual(readCheckoutRecovery(1), order);
    assert.deepEqual(readCheckoutRecovery(1, "ORD-1"), order);
    assert.equal(readCheckoutRecovery(1, "ORD-2"), null);
    assert.equal(readCheckoutRecovery(2), null);
  });

  it("discards recovery and keys when the customer changes", () => {
    saveCheckoutRecovery(1, { orderNumber: "ORD-1" });
    const originalKey = getCheckoutIdempotencyKey(1);

    ensureCheckoutOwner(2);

    assert.equal(readCheckoutRecovery(2), null);
    assert.equal(readCheckoutRecovery(1), null);
    assert.notEqual(getCheckoutIdempotencyKey(2), originalKey);
  });

  it("keeps a stable idempotency key per customer until reset", () => {
    const first = getCheckoutIdempotencyKey(1);
    const second = getCheckoutIdempotencyKey(1);

    assert.equal(first, second);

    resetCheckoutIdempotencyKey();

    const third = getCheckoutIdempotencyKey(1);

    assert.notEqual(third, first);
  });

  it("clears recovery and the idempotency key together", () => {
    saveCheckoutRecovery(1, { orderNumber: "ORD-1" });
    getCheckoutIdempotencyKey(1);

    clearCheckoutSession();

    assert.equal(readCheckoutRecovery(1), null);
    assert.equal(
      sessionStorage.getItem("shopora_checkout_idempotency_key"),
      null
    );
  });
});
