import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";

// Test-only secret.
process.env.JWT_SECRET = "shopora-test-only-secret-for-automated-tests";

describe("Shopora cart recovery API", () => {
  let app;
  let prisma;
  let tx;
  let dbUser;

  const orderNumber = "ORD-RECOVERY-TEST-0001";

  beforeEach(() => {
    dbUser = {
      id: 7,
      role: "CUSTOMER",
      isActive: true,
      tokenVersion: 0,
    };

    tx = {
      order: {
        findFirst: vi.fn().mockResolvedValue({
          id: 42,
          orderNumber,
          userId: dbUser.id,
          cartClearedAt: null,
          items: [
            { productId: 1, quantity: 2 },
            { productId: 2, quantity: 1 },
          ],
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      cart: {
        findUnique: vi.fn().mockResolvedValue({
          id: 5,
          userId: dbUser.id,
          items: [
            { id: 101, productId: 1, quantity: 3 },
            { id: 102, productId: 2, quantity: 1 },
            { id: 103, productId: 3, quantity: 4 },
          ],
        }),
      },
      cartItem: {
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };

    prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(dbUser),
      },
      $transaction: vi.fn(async (callback) => callback(tx)),
    };

    app = createApp(prisma);
  });

  function makeToken() {
    return jwt.sign(
      {
        userId: dbUser.id,
        role: dbUser.role,
        tokenVersion: dbUser.tokenVersion,
      },
      process.env.JWT_SECRET,
      {
        algorithm: "HS256",
        expiresIn: "5m",
      }
    );
  }

  function reconcile(body = { orderNumber }) {
    return request(app)
      .post("/api/cart/reconcile")
      .set("Authorization", `Bearer ${makeToken()}`)
      .send(body);
  }

  it("requires authentication", async () => {
    const response = await request(app)
      .post("/api/cart/reconcile")
      .send({ orderNumber });

    expect(response.status).toBe(401);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("requires an order number", async () => {
    const response = await reconcile({ orderNumber: "   " });

    expect(response.status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("does not reveal another customer's order", async () => {
    tx.order.findFirst.mockResolvedValue(null);

    const response = await reconcile();

    expect(response.status).toBe(404);
    expect(tx.order.updateMany).not.toHaveBeenCalled();
    expect(tx.cartItem.deleteMany).not.toHaveBeenCalled();
    expect(tx.cartItem.updateMany).not.toHaveBeenCalled();
  });

  it("removes only the purchased quantities and preserves new items", async () => {
    const response = await reconcile();

    expect(response.status).toBe(200);
    expect(response.body.data.alreadyReconciled).toBe(false);

    expect(tx.order.updateMany).toHaveBeenCalledWith({
      where: { id: 42, cartClearedAt: null },
      data: { cartClearedAt: expect.any(Date) },
    });

    expect(tx.cartItem.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.cartItem.updateMany).toHaveBeenCalledWith({
      where: { id: 101, cartId: 5 },
      data: { quantity: 1 },
    });

    expect(tx.cartItem.deleteMany).toHaveBeenCalledTimes(1);
    expect(tx.cartItem.deleteMany).toHaveBeenCalledWith({
      where: { id: 102, cartId: 5 },
    });

    // Product 3 was never part of the order and must be left alone.
    expect(tx.cartItem.deleteMany).not.toHaveBeenCalledWith({
      where: { id: 103, cartId: 5 },
    });
    expect(tx.cartItem.updateMany).not.toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 103, cartId: 5 },
      })
    );
  });

  it("aggregates duplicate order lines for the same product", async () => {
    tx.order.findFirst.mockResolvedValue({
      id: 42,
      orderNumber,
      userId: dbUser.id,
      cartClearedAt: null,
      items: [
        { productId: 1, quantity: 2 },
        { productId: 1, quantity: 2 },
      ],
    });
    tx.cart.findUnique.mockResolvedValue({
      id: 5,
      userId: dbUser.id,
      items: [{ id: 101, productId: 1, quantity: 5 }],
    });

    const response = await reconcile();

    expect(response.status).toBe(200);
    expect(tx.cartItem.updateMany).toHaveBeenCalledWith({
      where: { id: 101, cartId: 5 },
      data: { quantity: 1 },
    });
    expect(tx.cartItem.deleteMany).not.toHaveBeenCalled();
  });

  it("is idempotent when the order was already reconciled", async () => {
    tx.order.findFirst.mockResolvedValue({
      id: 42,
      orderNumber,
      userId: dbUser.id,
      cartClearedAt: new Date(),
      items: [],
    });

    const response = await reconcile();

    expect(response.status).toBe(200);
    expect(response.body.data.alreadyReconciled).toBe(true);
    expect(tx.order.updateMany).not.toHaveBeenCalled();
    expect(tx.cart.findUnique).not.toHaveBeenCalled();
    expect(tx.cartItem.deleteMany).not.toHaveBeenCalled();
    expect(tx.cartItem.updateMany).not.toHaveBeenCalled();
  });

  it("is safe when a concurrent request already claimed the cleanup", async () => {
    tx.order.updateMany.mockResolvedValue({ count: 0 });

    const response = await reconcile();

    expect(response.status).toBe(200);
    expect(response.body.data.alreadyReconciled).toBe(true);
    expect(tx.cart.findUnique).not.toHaveBeenCalled();
    expect(tx.cartItem.deleteMany).not.toHaveBeenCalled();
    expect(tx.cartItem.updateMany).not.toHaveBeenCalled();
  });

  it("handles a missing cart gracefully", async () => {
    tx.cart.findUnique.mockResolvedValue(null);

    const response = await reconcile();

    expect(response.status).toBe(200);
    expect(response.body.data.alreadyReconciled).toBe(false);
    expect(tx.cartItem.deleteMany).not.toHaveBeenCalled();
    expect(tx.cartItem.updateMany).not.toHaveBeenCalled();
  });
});
