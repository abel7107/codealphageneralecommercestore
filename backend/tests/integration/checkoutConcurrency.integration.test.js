import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import {
  buildCheckoutPayload,
  createCustomer,
  createIntegrationContext,
  createProduct,
  resetDatabase,
  signToken,
} from "./support.js";

describe("Shopora checkout concurrency (real PostgreSQL)", () => {
  let context;
  let prisma;
  let baseUrl;

  beforeAll(async () => {
    context = await createIntegrationContext();
    prisma = context.prisma;
    baseUrl = context.baseUrl;
  });

  afterAll(async () => {
    if (prisma) {
      await resetDatabase(prisma);
    }
    if (context) {
      await context.close();
    }
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  function checkout({ token, key, payload }) {
    return request(baseUrl)
      .post("/api/orders")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", key)
      .send(payload);
  }

  async function fetchOrders() {
    return prisma.order.findMany({
      include: { items: true },
      orderBy: { id: "asc" },
    });
  }

  it("creates exactly one order for two identical simultaneous requests", async () => {
    const user = await createCustomer(prisma, "same-key@example.com");
    const product = await createProduct(prisma, {
      stock: 10,
      price: "25.00",
    });
    const token = signToken(user);
    const key = "concurrent-identical-key-0001";
    const payload = buildCheckoutPayload(product.id, 2);

    const [first, second] = await Promise.all([
      checkout({ token, key, payload }),
      checkout({ token, key, payload }),
    ]);

    const statuses = [first.status, second.status].sort(
      (a, b) => a - b
    );

    expect(statuses).toEqual([200, 201]);
    expect(first.body.success).toBe(true);
    expect(second.body.success).toBe(true);
    expect(first.body.data.id).toBe(second.body.data.id);
    expect(first.body.data.orderNumber).toBe(
      second.body.data.orderNumber
    );

    const orders = await fetchOrders();

    expect(orders).toHaveLength(1);
    expect(orders[0].userId).toBe(user.id);
    expect(orders[0].idempotencyKey).toBe(key);
    expect(orders[0].idempotencyFingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(orders[0].items).toHaveLength(1);
    expect(orders[0].items[0].productId).toBe(product.id);
    expect(orders[0].items[0].quantity).toBe(2);

    const refreshedProduct = await prisma.product.findUnique({
      where: { id: product.id },
    });

    expect(refreshedProduct.stock).toBe(8);

    const cartItems = await prisma.cartItem.count();
    expect(cartItems).toBe(0);
  });

  it("rejects a concurrent request that reuses a key with a different payload", async () => {
    const user = await createCustomer(prisma, "conflict@example.com");
    const product = await createProduct(prisma, { stock: 10 });
    const token = signToken(user);
    const key = "concurrent-conflict-key-0001";

    const [first, second] = await Promise.all([
      checkout({
        token,
        key,
        payload: buildCheckoutPayload(product.id, 1),
      }),
      checkout({
        token,
        key,
        payload: buildCheckoutPayload(product.id, 3),
      }),
    ]);

    const created = [first, second].find(
      (response) => response.status === 201
    );
    const conflict = [first, second].find(
      (response) => response.status === 409
    );

    expect(created).toBeDefined();
    expect(conflict).toBeDefined();
    expect(conflict.body.success).toBe(false);
    expect(conflict.body.message).toContain(
      "different checkout details"
    );

    const orders = await fetchOrders();

    expect(orders).toHaveLength(1);
    expect(orders[0].idempotencyKey).toBe(key);
    expect(orders[0].userId).toBe(user.id);

    const orderedQuantity = orders[0].items[0].quantity;
    expect([1, 3]).toContain(orderedQuantity);
    expect(created.body.data.items[0].quantity).toBe(orderedQuantity);

    const refreshedProduct = await prisma.product.findUnique({
      where: { id: product.id },
    });

    expect(refreshedProduct.stock).toBe(10 - orderedQuantity);
  });

  it("does not disclose or duplicate an order across customers sharing a key", async () => {
    const firstUser = await createCustomer(
      prisma,
      "owner@example.com"
    );
    const secondUser = await createCustomer(
      prisma,
      "intruder@example.com"
    );
    const product = await createProduct(prisma, { stock: 10 });
    const key = "shared-key-across-users-0001";
    const payload = buildCheckoutPayload(product.id, 2);

    const [first, second] = await Promise.all([
      checkout({ token: signToken(firstUser), key, payload }),
      checkout({ token: signToken(secondUser), key, payload }),
    ]);

    const created = [first, second].find(
      (response) => response.status === 201
    );
    const rejected = [first, second].find(
      (response) => response.status === 409
    );

    expect(created).toBeDefined();
    expect(rejected).toBeDefined();
    expect(rejected.body.success).toBe(false);
    expect(rejected.body.data).toBeUndefined();
    expect(rejected.body.message).toBe(
      "This idempotency key is already in use"
    );

    const orders = await fetchOrders();

    expect(orders).toHaveLength(1);

    const winningUserId =
      first.status === 201 ? firstUser.id : secondUser.id;

    expect(orders[0].userId).toBe(winningUserId);
    expect(orders[0].items[0].quantity).toBe(2);

    const refreshedProduct = await prisma.product.findUnique({
      where: { id: product.id },
    });

    expect(refreshedProduct.stock).toBe(8);
  });

  it("never oversells under concurrent stock purchases", async () => {
    const product = await createProduct(prisma, { stock: 5 });
    const customers = await Promise.all(
      Array.from({ length: 4 }, (_, index) =>
        createCustomer(prisma, `stock-buyer-${index}@example.com`)
      )
    );

    const attempts = customers.map((customer, index) =>
      checkout({
        token: signToken(customer),
        key: `concurrent-stock-key-${index}`,
        payload: buildCheckoutPayload(product.id, 2),
      })
    );

    const responses = await Promise.all(attempts);

    const successes = responses.filter(
      (response) => response.status === 201
    );
    const failures = responses.filter(
      (response) => response.status === 400
    );

    expect(successes).toHaveLength(2);
    expect(failures).toHaveLength(2);

    for (const failure of failures) {
      expect(failure.body.success).toBe(false);
      expect(failure.body.message).toContain("Insufficient stock");
    }

    const orders = await fetchOrders();

    expect(orders).toHaveLength(2);

    const soldQuantity = orders.reduce(
      (total, order) =>
        total +
        order.items.reduce((sum, item) => sum + item.quantity, 0),
      0
    );

    expect(soldQuantity).toBe(4);

    const refreshedProduct = await prisma.product.findUnique({
      where: { id: product.id },
    });

    expect(refreshedProduct.stock).toBe(1);
    expect(refreshedProduct.stock).toBeGreaterThanOrEqual(0);
  });

  it("returns the original order when a response is lost and the request retries", async () => {
    const user = await createCustomer(prisma, "retry@example.com");
    const product = await createProduct(prisma, { stock: 10 });
    const token = signToken(user);
    const key = "lost-response-retry-key-0001";
    const payload = buildCheckoutPayload(product.id, 2);

    // First request reaches PostgreSQL and persists the order, but imagine the
    // response never reaches the client.
    const first = await checkout({ token, key, payload });

    expect(first.status).toBe(201);

    // The client retries the exact same request.
    const retry = await checkout({ token, key, payload });

    expect(retry.status).toBe(200);
    expect(retry.body.success).toBe(true);
    expect(retry.body.data.id).toBe(first.body.data.id);
    expect(retry.body.data.orderNumber).toBe(
      first.body.data.orderNumber
    );

    const orders = await fetchOrders();

    expect(orders).toHaveLength(1);
    expect(orders[0].idempotencyKey).toBe(key);
    expect(orders[0].idempotencyFingerprint).toBe(
      first.body.data.idempotencyFingerprint
    );

    const refreshedProduct = await prisma.product.findUnique({
      where: { id: product.id },
    });

    expect(refreshedProduct.stock).toBe(8);
  });
});
