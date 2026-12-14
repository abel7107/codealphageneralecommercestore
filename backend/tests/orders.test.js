
import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { createApp } from "../src/app.js";

process.env.JWT_SECRET =
  "shopora-test-only-secret-for-automated-tests";

describe("Shopora order API", () => {
  let app;
  let prisma;
  let dbUser;

  const sampleProduct = {
    id: 1,
    name: "Wireless Mouse",
    slug: "wireless-mouse",
    price: 25.99,
    stock: 10,
    isActive: true,
  };

  const validCheckout = {
    shipping: {
      fullName: "Test Customer",
      phone: "+251911123456",
      address: "Test Street",
      city: "Dire Dawa",
      email: "customer@example.com",
      country: "Ethiopia",
    },
    paymentMethod: "COD",
    items: [
      {
        productId: 1,
        quantity: 2,
      },
    ],
  };

  // Keep this implementation synchronized with the route's
  // createCheckoutFingerprint() function.
  function createTestFingerprint({
    items,
    shipping,
    paymentMethod,
    notes,
  }) {
    const normalizedItems = items
      .map(({ productId, quantity }) => ({
        productId,
        quantity,
      }))
      .sort(
        (a, b) =>
          a.productId - b.productId ||
          a.quantity - b.quantity
      );

    const payload = {
      items: normalizedItems,
      shipping: {
        fullName: shipping.fullName.trim(),
        phone: shipping.phone.trim(),
        email:
          typeof shipping.email === "string"
            ? shipping.email.trim().toLowerCase()
            : null,
        address: shipping.address.trim(),
        city: shipping.city.trim(),
        postalCode:
          typeof shipping.postalCode === "string"
            ? shipping.postalCode.trim()
            : null,
        country:
          typeof shipping.country === "string"
            ? shipping.country.trim()
            : "Ethiopia",
      },
      paymentMethod,
      notes:
        typeof notes === "string"
          ? notes.trim() || null
          : null,
    };

    return crypto
      .createHash("sha256")
      .update(JSON.stringify(payload))
      .digest("hex");
  }

  const existingOrder = {
    id: 99,
    userId: 1,
    orderNumber: "SHOP-EXISTING-001",
    status: "PENDING",
    paymentStatus: "PENDING",
    total: 151.98,
    idempotencyFingerprint: createTestFingerprint(validCheckout),
    items: [],
  };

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

  beforeEach(() => {
    dbUser = {
      id: 1,
      role: "CUSTOMER",
      isActive: true,
      tokenVersion: 0,
    };

    const tx = {
      product: {
        findMany: vi.fn().mockResolvedValue([sampleProduct]),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },

      storeSetting: {
        findUnique: vi.fn().mockResolvedValue({
          id: 1,
          shippingFee: 100,
        }),
      },

      order: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(async ({ data }) => ({
          id: 1,
          ...data,
          items: data.items.create,
        })),
      },

      cart: {
        findUnique: vi.fn().mockResolvedValue(null),
      },

      cartItem: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    };

    prisma = {
      user: {
        findUnique: vi.fn(async () => dbUser),
      },

      cart: {
        findUnique: vi.fn().mockResolvedValue(null),
      },

      $transaction: vi.fn(async (callback) => callback(tx)),

      ...tx,
    };

    app = createApp(prisma);
  });

  function checkout(
    payload = validCheckout,
    idempotencyKey = "test-checkout-key-0001"
  ) {
    return request(app)
      .post("/api/orders")
      .set("Authorization", `Bearer ${makeToken()}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);
  }

  it("rejects checkout without authentication", async () => {
    const response = await request(app)
      .post("/api/orders")
      .send(validCheckout);

    expect(response.status).toBe(401);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects checkout when the idempotency key is missing", async () => {
    const response = await request(app)
      .post("/api/orders")
      .set("Authorization", `Bearer ${makeToken()}`)
      .send(validCheckout);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      "A valid Idempotency-Key header is required"
    );

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("returns the existing order when the same user repeats a checkout", async () => {
    prisma.order.findUnique.mockResolvedValue(existingOrder);

    const response = await checkout();

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    expect(prisma.order.create).not.toHaveBeenCalled();
    expect(prisma.product.updateMany).not.toHaveBeenCalled();
  });

  it("rejects the same idempotency key when checkout details change", async () => {
    prisma.order.findUnique.mockResolvedValue(existingOrder);

    const changedCheckout = {
      ...validCheckout,
      items: [
        {
          productId: 1,
          quantity: 5,
        },
      ],
    };

    const response = await checkout(changedCheckout);

    expect(response.status).toBe(409);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toContain(
      "different checkout details"
    );

    expect(prisma.order.create).not.toHaveBeenCalled();
    expect(prisma.product.updateMany).not.toHaveBeenCalled();
  });

  it("rejects an existing order when its fingerprint is missing", async () => {
    prisma.order.findUnique.mockResolvedValue({
      ...existingOrder,
      idempotencyFingerprint: null,
    });

    const response = await checkout();

    expect(response.status).toBe(409);
    expect(response.body.success).toBe(false);

    expect(prisma.order.create).not.toHaveBeenCalled();
    expect(prisma.product.updateMany).not.toHaveBeenCalled();
  });

  it("rejects an idempotency key already used by another user", async () => {
    dbUser.id = 2;

    prisma.order.findUnique.mockResolvedValue(existingOrder);

    const response = await checkout();

    expect(response.status).toBe(409);

    expect(prisma.order.create).not.toHaveBeenCalled();
    expect(prisma.product.updateMany).not.toHaveBeenCalled();
  });

  it("accepts the same checkout when product lines are reordered", async () => {
    const multiItemCheckout = {
      ...validCheckout,
      items: [
        { productId: 2, quantity: 1 },
        { productId: 1, quantity: 2 },
      ],
    };

    const matchingOrder = {
      ...existingOrder,
      idempotencyFingerprint: createTestFingerprint(
        multiItemCheckout
      ),
    };

    prisma.order.findUnique.mockResolvedValue(matchingOrder);

    const reorderedCheckout = {
      ...multiItemCheckout,
      items: [...multiItemCheckout.items].reverse(),
    };

    const response = await checkout(reorderedCheckout);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    expect(prisma.order.create).not.toHaveBeenCalled();
    expect(prisma.product.updateMany).not.toHaveBeenCalled();
  });

  it("rejects checkout with incomplete shipping information", async () => {
    const response = await checkout({
      ...validCheckout,
      shipping: {
        ...validCheckout.shipping,
        fullName: "",
      },
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      "Shipping information is incomplete"
    );

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects an invalid payment method", async () => {
    const response = await checkout({
      ...validCheckout,
      paymentMethod: "BITCOIN",
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Invalid payment method");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects an invalid product ID", async () => {
    const response = await checkout({
      ...validCheckout,
      items: [{ productId: -1, quantity: 2 }],
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Invalid product ID");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects an invalid quantity", async () => {
    const response = await checkout({
      ...validCheckout,
      items: [{ productId: 1, quantity: 0 }],
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Invalid quantity");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects checkout when no items are provided", async () => {
    const response = await checkout({
      ...validCheckout,
      items: [],
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      "At least one order item is required"
    );
  });

  it("rejects checkout when a product is unavailable", async () => {
    prisma.product.findMany.mockResolvedValue([]);

    const response = await checkout();

    expect(response.status).toBe(400);
    expect(response.body.message).toContain("unavailable");
    expect(prisma.order.create).not.toHaveBeenCalled();
  });

  it("rejects checkout when a product is inactive", async () => {
    prisma.product.findMany.mockResolvedValue([
      { ...sampleProduct, isActive: false },
    ]);

    const response = await checkout();

    expect(response.status).toBe(400);
    expect(response.body.message).toContain("unavailable");
    expect(prisma.order.create).not.toHaveBeenCalled();
  });

  it("rejects checkout when requested quantity exceeds stock", async () => {
    prisma.product.findMany.mockResolvedValue([
      { ...sampleProduct, stock: 1 },
    ]);

    const response = await checkout();

    expect(response.status).toBe(400);
    expect(response.body.message).toContain("Insufficient stock");
    expect(prisma.order.create).not.toHaveBeenCalled();
  });

  it("rejects checkout when atomic stock deduction fails", async () => {
    prisma.product.updateMany.mockResolvedValue({ count: 0 });

    const response = await checkout();

    expect(response.status).toBe(400);
    expect(response.body.message).toContain("Insufficient stock");
    expect(prisma.order.create).not.toHaveBeenCalled();
  });

  it("creates an order using database prices and shipping fees", async () => {
    const response = await checkout();

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);

    expect(prisma.product.updateMany).toHaveBeenCalledOnce();

    const orderData = prisma.order.create.mock.calls[0][0].data;

    expect(Number(orderData.subtotal)).toBeCloseTo(51.98);
    expect(Number(orderData.shippingCost)).toBeCloseTo(100);
    expect(Number(orderData.total)).toBeCloseTo(151.98);

    expect(orderData.status).toBe("PENDING");
    expect(orderData.paymentStatus).toBe("PENDING");
    expect(orderData.items.create).toHaveLength(1);

    expect(orderData.idempotencyFingerprint).toBe(
      createTestFingerprint(validCheckout)
    );
  });

  it("returns the existing order when a concurrent request causes a unique-key conflict", async () => {
    const uniqueError = {
      code: "P2002",
      meta: {
        target: ["idempotencyKey"],
      },
    };

    prisma.order.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existingOrder);

    prisma.order.create.mockRejectedValueOnce(uniqueError);

    const response = await checkout();

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    expect(prisma.order.create).toHaveBeenCalledOnce();
    expect(prisma.order.findUnique).toHaveBeenCalledTimes(2);
  });

  it("recovers from a unique-key conflict without P2002 target metadata", async () => {
    const uniqueError = {
      code: "P2002",
      meta: {
        driverAdapterError: {
          cause: {
            constraint: "Order_idempotencyKey_key",
          },
        },
        modelName: "Order",
      },
    };

    prisma.order.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existingOrder);

    prisma.order.create.mockRejectedValueOnce(uniqueError);

    const response = await checkout();

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    expect(prisma.order.create).toHaveBeenCalledOnce();
    expect(prisma.order.findUnique).toHaveBeenCalledTimes(2);
  });

  it("rejects a concurrent request when its checkout details differ", async () => {
    const uniqueError = {
      code: "P2002",
      meta: {
        target: ["idempotencyKey"],
      },
    };

    prisma.order.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existingOrder);

    prisma.order.create.mockRejectedValueOnce(uniqueError);

    const changedCheckout = {
      ...validCheckout,
      items: [
        {
          productId: 1,
          quantity: 7,
        },
      ],
    };

    const response = await checkout(changedCheckout);

    expect(response.status).toBe(409);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toContain(
      "different checkout details"
    );

    expect(prisma.order.create).toHaveBeenCalledOnce();
    expect(prisma.order.findUnique).toHaveBeenCalledTimes(2);
  });
});
