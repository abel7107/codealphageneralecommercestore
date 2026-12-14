import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import {
  buildCheckoutPayload,
  createCart,
  createCustomer,
  createIntegrationContext,
  createProduct,
  resetDatabase,
  signToken,
} from "./support.js";

describe("Shopora cart-clear recovery (real PostgreSQL)", () => {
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

  function placeOrder({ token, key, items }) {
    return request(baseUrl)
      .post("/api/orders")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", key)
      .send({
        ...buildCheckoutPayload(items[0].productId, items[0].quantity),
        items,
      });
  }

  function reconcile({ token, orderNumber }) {
    return request(baseUrl)
      .post("/api/cart/reconcile")
      .set("Authorization", `Bearer ${token}`)
      .send({ orderNumber });
  }

  function addCartItem({ token, productId, quantity = 1 }) {
    return request(baseUrl)
      .post("/api/cart/items")
      .set("Authorization", `Bearer ${token}`)
      .send({ productId, quantity });
  }

  async function cartQuantityMap(userId) {
    const cart = await prisma.cart.findUnique({
      where: { userId },
      include: { items: true },
    });

    return new Map(
      (cart?.items ?? []).map((item) => [
        item.productId,
        item.quantity,
      ])
    );
  }

  it("clears only purchased items and completes recovery idempotently", async () => {
    const user = await createCustomer(prisma, "normal@example.com");
    const productA = await createProduct(prisma, { stock: 10 });
    const productB = await createProduct(prisma, { stock: 10 });
    const token = signToken(user);

    await createCart(prisma, user.id, [
      { productId: productA.id, quantity: 2 },
      { productId: productB.id, quantity: 1 },
    ]);

    const orderResponse = await placeOrder({
      token,
      key: "recovery-normal-key-0001",
      items: [
        { productId: productA.id, quantity: 2 },
        { productId: productB.id, quantity: 1 },
      ],
    });

    expect(orderResponse.status).toBe(201);

    const orderNumber = orderResponse.body.data.orderNumber;

    // The order exists even before cart cleanup succeeds.
    expect(await prisma.order.count()).toBe(1);
    expect(await prisma.cartItem.count()).toBe(2);

    const firstRecovery = await reconcile({ token, orderNumber });

    expect(firstRecovery.status).toBe(200);
    expect(firstRecovery.body.data.alreadyReconciled).toBe(false);
    expect(await prisma.cartItem.count()).toBe(0);

    const storedOrder = await prisma.order.findUnique({
      where: { orderNumber },
    });

    expect(storedOrder.cartClearedAt).not.toBeNull();

    const secondRecovery = await reconcile({ token, orderNumber });

    expect(secondRecovery.status).toBe(200);
    expect(secondRecovery.body.data.alreadyReconciled).toBe(true);
    expect(await prisma.cartItem.count()).toBe(0);
    expect(await prisma.order.count()).toBe(1);

    const refreshedA = await prisma.product.findUnique({
      where: { id: productA.id },
    });
    const refreshedB = await prisma.product.findUnique({
      where: { id: productB.id },
    });

    expect(refreshedA.stock).toBe(8);
    expect(refreshedB.stock).toBe(9);
  });

  it("preserves items added after checkout when retrying recovery", async () => {
    const user = await createCustomer(prisma, "retry-items@example.com");
    const productA = await createProduct(prisma, { stock: 10 });
    const productB = await createProduct(prisma, { stock: 10 });
    const productC = await createProduct(prisma, { stock: 10 });
    const token = signToken(user);

    await createCart(prisma, user.id, [
      { productId: productA.id, quantity: 2 },
      { productId: productB.id, quantity: 1 },
    ]);

    const orderResponse = await placeOrder({
      token,
      key: "recovery-retry-key-0001",
      items: [
        { productId: productA.id, quantity: 2 },
        { productId: productB.id, quantity: 1 },
      ],
    });

    expect(orderResponse.status).toBe(201);

    const orderNumber = orderResponse.body.data.orderNumber;

    // Cart cleanup has not run yet. The customer adds a new product and more
    // of an already purchased product.
    const addC = await addCartItem({
      token,
      productId: productC.id,
      quantity: 1,
    });
    const addMoreA = await addCartItem({
      token,
      productId: productA.id,
      quantity: 1,
    });

    expect(addC.status).toBe(200);
    expect(addMoreA.status).toBe(200);
    expect(await cartQuantityMap(user.id)).toEqual(
      new Map([
        [productA.id, 3],
        [productB.id, 1],
        [productC.id, 1],
      ])
    );

    const recovery = await reconcile({ token, orderNumber });

    expect(recovery.status).toBe(200);
    expect(recovery.body.data.alreadyReconciled).toBe(false);

    const afterRecovery = await cartQuantityMap(user.id);

    expect(afterRecovery.get(productA.id)).toBe(1);
    expect(afterRecovery.has(productB.id)).toBe(false);
    expect(afterRecovery.get(productC.id)).toBe(1);

    // A repeated recovery must not subtract the order quantity again.
    const repeated = await reconcile({ token, orderNumber });

    expect(repeated.status).toBe(200);
    expect(repeated.body.data.alreadyReconciled).toBe(true);
    expect(await cartQuantityMap(user.id)).toEqual(afterRecovery);

    expect(await prisma.order.count()).toBe(1);
  });

  it("handles simultaneous recovery requests without double cleanup", async () => {
    const user = await createCustomer(prisma, "concurrent-recovery@example.com");
    const product = await createProduct(prisma, { stock: 10 });
    const token = signToken(user);

    await createCart(prisma, user.id, [
      { productId: product.id, quantity: 3 },
    ]);

    const orderResponse = await placeOrder({
      token,
      key: "recovery-concurrent-key-0001",
      items: [{ productId: product.id, quantity: 2 }],
    });

    expect(orderResponse.status).toBe(201);

    const orderNumber = orderResponse.body.data.orderNumber;

    const [first, second] = await Promise.all([
      reconcile({ token, orderNumber }),
      reconcile({ token, orderNumber }),
    ]);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    const reconciledFlags = [
      first.body.data.alreadyReconciled,
      second.body.data.alreadyReconciled,
    ].sort();

    expect(reconciledFlags).toEqual([false, true]);

    const quantities = await cartQuantityMap(user.id);

    expect(quantities.get(product.id)).toBe(1);
  });

  it("prevents one customer from reconciling another customer's order or cart", async () => {
    const owner = await createCustomer(prisma, "cart-owner@example.com");
    const other = await createCustomer(prisma, "cart-other@example.com");
    const product = await createProduct(prisma, { stock: 10 });

    await createCart(prisma, owner.id, [
      { productId: product.id, quantity: 2 },
    ]);
    await createCart(prisma, other.id, [
      { productId: product.id, quantity: 2 },
    ]);

    const orderResponse = await placeOrder({
      token: signToken(owner),
      key: "recovery-owner-key-0001",
      items: [{ productId: product.id, quantity: 2 }],
    });

    expect(orderResponse.status).toBe(201);

    const orderNumber = orderResponse.body.data.orderNumber;

    const intruderRecovery = await reconcile({
      token: signToken(other),
      orderNumber,
    });

    expect(intruderRecovery.status).toBe(404);
    expect((await cartQuantityMap(owner.id)).get(product.id)).toBe(2);
    expect((await cartQuantityMap(other.id)).get(product.id)).toBe(2);

    const ownerOrder = await prisma.order.findUnique({
      where: { orderNumber },
    });

    expect(ownerOrder.cartClearedAt).toBeNull();

    const ownerRecovery = await reconcile({
      token: signToken(owner),
      orderNumber,
    });

    expect(ownerRecovery.status).toBe(200);
    expect((await cartQuantityMap(owner.id)).has(product.id)).toBe(false);
    expect((await cartQuantityMap(other.id)).get(product.id)).toBe(2);
  });

  it("handles missing cart items and missing carts gracefully", async () => {
    const userWithPartialCart = await createCustomer(
      prisma,
      "partial-cart@example.com"
    );
    const userWithoutCart = await createCustomer(
      prisma,
      "no-cart@example.com"
    );
    const productA = await createProduct(prisma, { stock: 10 });
    const productB = await createProduct(prisma, { stock: 10 });

    await createCart(prisma, userWithPartialCart.id, [
      { productId: productA.id, quantity: 2 },
    ]);

    const partialOrder = await placeOrder({
      token: signToken(userWithPartialCart),
      key: "recovery-partial-key-0001",
      items: [
        { productId: productA.id, quantity: 2 },
        { productId: productB.id, quantity: 1 },
      ],
    });

    expect(partialOrder.status).toBe(201);

    const partialRecovery = await reconcile({
      token: signToken(userWithPartialCart),
      orderNumber: partialOrder.body.data.orderNumber,
    });

    expect(partialRecovery.status).toBe(200);
    expect(await cartQuantityMap(userWithPartialCart.id)).toEqual(
      new Map()
    );

    const noCartOrder = await placeOrder({
      token: signToken(userWithoutCart),
      key: "recovery-no-cart-key-0001",
      items: [{ productId: productA.id, quantity: 1 }],
    });

    expect(noCartOrder.status).toBe(201);

    const noCartRecovery = await reconcile({
      token: signToken(userWithoutCart),
      orderNumber: noCartOrder.body.data.orderNumber,
    });

    expect(noCartRecovery.status).toBe(200);
    expect(noCartRecovery.body.data.alreadyReconciled).toBe(false);
  });
});
