const CHECKOUT_KEY_STORAGE = "shopora_checkout_idempotency_key";
const CHECKOUT_RECOVERY_STORAGE = "shopora_checkout_recovery";
const CHECKOUT_OWNER_STORAGE = "shopora_checkout_owner";

function readRecovery() {
  try {
    const saved = sessionStorage.getItem(CHECKOUT_RECOVERY_STORAGE);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

export function ensureCheckoutOwner(userId) {
  if (!userId) return;

  const owner = sessionStorage.getItem(CHECKOUT_OWNER_STORAGE);
  const recovery = readRecovery();

  if (
    (owner && owner !== String(userId)) ||
    (recovery && recovery.userId !== userId)
  ) {
    sessionStorage.removeItem(CHECKOUT_KEY_STORAGE);
    sessionStorage.removeItem(CHECKOUT_RECOVERY_STORAGE);
  }

  sessionStorage.setItem(CHECKOUT_OWNER_STORAGE, String(userId));
}

export function getCheckoutIdempotencyKey(userId) {
  ensureCheckoutOwner(userId);

  let key = sessionStorage.getItem(CHECKOUT_KEY_STORAGE);

  if (!key) {
    key = crypto.randomUUID();
    sessionStorage.setItem(CHECKOUT_KEY_STORAGE, key);
  }

  return key;
}

export function resetCheckoutIdempotencyKey() {
  sessionStorage.removeItem(CHECKOUT_KEY_STORAGE);
}

export function saveCheckoutRecovery(userId, order) {
  ensureCheckoutOwner(userId);

  sessionStorage.setItem(
    CHECKOUT_RECOVERY_STORAGE,
    JSON.stringify({
      userId,
      order,
      savedAt: new Date().toISOString(),
    })
  );
}

export function readCheckoutRecovery(userId, orderNumber) {
  if (!userId) return null;

  const recovery = readRecovery();

  if (!recovery || recovery.userId !== userId) {
    return null;
  }

  if (orderNumber && recovery.order?.orderNumber !== orderNumber) {
    return null;
  }

  return recovery.order ?? null;
}

export function clearCheckoutSession() {
  sessionStorage.removeItem(CHECKOUT_KEY_STORAGE);
  sessionStorage.removeItem(CHECKOUT_RECOVERY_STORAGE);
  sessionStorage.removeItem(CHECKOUT_OWNER_STORAGE);
}
