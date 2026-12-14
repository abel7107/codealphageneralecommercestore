import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client.ts";
import { createApp } from "../../src/app.js";

const backendRoot = path.resolve(
  fileURLToPath(new URL("../..", import.meta.url))
);
const localTestEnv = path.join(backendRoot, ".env.test");

if (existsSync(localTestEnv)) {
  dotenv.config({ path: localTestEnv, override: false });
}

export function getTestDatabaseUrl() {
  const databaseUrl = process.env.TEST_DATABASE_URL?.trim();

  if (!databaseUrl) {
    throw new Error(
      "TEST_DATABASE_URL must be set to run PostgreSQL integration tests."
    );
  }

  let databaseName = "";

  try {
    databaseName = decodeURIComponent(
      new URL(databaseUrl).pathname.replace(/^\//, "")
    );
  } catch {
    throw new Error("TEST_DATABASE_URL is not a valid PostgreSQL URL.");
  }

  if (!/test/i.test(databaseName)) {
    throw new Error(
      `Refusing to run destructive integration tests against "${databaseName}".`
    );
  }

  return databaseUrl;
}

export async function createIntegrationContext() {
  const databaseUrl = getTestDatabaseUrl();

  process.env.JWT_SECRET =
    process.env.JWT_SECRET || "shopora-integration-test-only-secret";

  const adapter = new PrismaPg({ connectionString: databaseUrl });
  const prisma = new PrismaClient({ adapter });
  const app = createApp(prisma);

  const server = await new Promise((resolve, reject) => {
    const listeningServer = app.listen(0, "127.0.0.1", () => {
      resolve(listeningServer);
    });
    listeningServer.on("error", reject);
  });

  const { port } = server.address();

  return {
    prisma,
    app,
    baseUrl: `http://127.0.0.1:${port}`,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await prisma.$disconnect();
    },
  };
}

export async function resetDatabase(prisma) {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "OrderItem", "Order", "CartItem", "Cart", "Product", "Category", "User", "StoreSetting" RESTART IDENTITY CASCADE'
  );
}

export function signToken(user) {
  return jwt.sign(
    {
      userId: user.id,
      role: user.role,
      tokenVersion: user.tokenVersion,
    },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: "5m",
    }
  );
}

export async function createCustomer(prisma, email, name = "Test Customer") {
  return prisma.user.create({
    data: {
      name,
      email,
      passwordHash: "not-used-in-integration-tests",
    },
  });
}

let sequence = 0;

export async function createProduct(
  prisma,
  { stock = 10, price = "25.00", name = "Test Product" } = {}
) {
  sequence += 1;

  const category = await prisma.category.create({
    data: { name: `${name} Category ${sequence}` },
  });

  return prisma.product.create({
    data: {
      name,
      slug: `test-product-${sequence}`,
      price,
      stock,
      isActive: true,
      categoryId: category.id,
    },
  });
}

export async function createCart(prisma, userId, items) {
  const cart = await prisma.cart.create({
    data: { userId },
  });

  if (items.length > 0) {
    await prisma.cartItem.createMany({
      data: items.map(({ productId, quantity }) => ({
        cartId: cart.id,
        productId,
        quantity,
      })),
    });
  }

  return cart;
}

export function buildCheckoutPayload(productId, quantity) {
  return {
    items: [{ productId, quantity }],
    shipping: {
      fullName: "Integration Test Customer",
      phone: "+251911123456",
      address: "Test Street",
      city: "Dire Dawa",
      email: "integration@example.com",
      country: "Ethiopia",
    },
    paymentMethod: "COD",
  };
}
