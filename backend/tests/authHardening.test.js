import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";

// This is a test-only secret, not your real JWT secret.
process.env.JWT_SECRET = "shopora-test-only-secret-for-automated-tests";

describe("Shopora authentication hardening", () => {
  let app;
  let prisma;
  let dbUser;

  function makeToken({
    userId = 1,
    role = "CUSTOMER",
    tokenVersion = 0,
    expiresIn = "5m",
  } = {}) {
    return jwt.sign(
      { userId, role, tokenVersion },
      process.env.JWT_SECRET,
      {
        algorithm: "HS256",
        expiresIn,
      }
    );
  }

  beforeEach(() => {
    dbUser = {
      id: 1,
      name: "Test Customer",
      email: "customer@example.com",
      role: "CUSTOMER",
      isActive: true,
      tokenVersion: 0,
      createdAt: new Date(),
    };

    prisma = {
      user: {
        findUnique: vi.fn(async () => dbUser),
        update: vi.fn(async ({ data }) => {
          if (data.tokenVersion?.increment) {
            if (dbUser) {
              dbUser.tokenVersion += data.tokenVersion.increment;
            }
          }
          return dbUser;
        }),
      },
      category: {
        create: vi.fn().mockResolvedValue({
          id: 1,
          name: "Test Category",
        }),
      },
      product: {
        create: vi.fn(),
      },
    };

    app = createApp(prisma);
  });

  it("accepts a valid authenticated customer", async () => {
    const token = makeToken();

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.id).toBe(dbUser.id);
    expect(response.body.data.role).toBe("CUSTOMER");
  });

  it("accepts a valid administrator", async () => {
    dbUser.role = "ADMIN";
    const token = makeToken({ role: "ADMIN" });

    const response = await request(app)
      .post("/api/categories")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Test Category" });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(prisma.category.create).toHaveBeenCalledOnce();
  });

  it("rejects a disabled customer even with a valid token", async () => {
    dbUser.isActive = false;
    const token = makeToken();

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  it("rejects a deleted user even with a valid token", async () => {
    const token = makeToken();
    dbUser = null;

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  it("revokes administrator access immediately after demotion", async () => {
    dbUser.role = "CUSTOMER";
    const token = makeToken({ role: "ADMIN" });

    const response = await request(app)
      .post("/api/categories")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Test Category" });

    expect(response.status).toBe(403);
    expect(response.body.message).toBe(
      "Administrator access required"
    );
    expect(prisma.category.create).not.toHaveBeenCalled();
  });

  it("does not grant admin access from a JWT role claim when the database role is CUSTOMER", async () => {
    dbUser.role = "CUSTOMER";
    const token = makeToken({ role: "ADMIN" });

    const response = await request(app)
      .post("/api/categories")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Test Category" });

    expect(response.status).toBe(403);
    expect(response.body.message).toBe(
      "Administrator access required"
    );
    expect(prisma.category.create).not.toHaveBeenCalled();
  });

  it("rejects a customer attempting administrator access", async () => {
    const token = makeToken({ role: "CUSTOMER" });

    const response = await request(app)
      .post("/api/categories")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Test Category" });

    expect(response.status).toBe(403);
    expect(prisma.category.create).not.toHaveBeenCalled();
  });

  it("rejects a token with an outdated token version", async () => {
    dbUser.tokenVersion = 1;
    const token = makeToken({ tokenVersion: 0 });

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  it("rejects a token that has no token version", async () => {
    const token = jwt.sign(
      { userId: 1, role: "CUSTOMER" },
      process.env.JWT_SECRET,
      { algorithm: "HS256", expiresIn: "5m" }
    );

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
  });

  it("rejects an expired token", async () => {
    const token = makeToken({ expiresIn: "-1s" });

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid or expired token");
  });

  it("rejects an invalid JWT", async () => {
    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", "Bearer not-a-valid-jwt");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid or expired token");
  });

  it("rejects a request with no authorization header", async () => {
    const response = await request(app).get("/api/auth/me");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Authentication required");
  });

  it("returns a safe server error and grants no access when the database lookup fails", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    try {
      dbUser.role = "ADMIN";
      prisma.user.findUnique.mockRejectedValueOnce(
        new Error("database connection lost")
      );
      const token = makeToken({ role: "ADMIN" });

      const response = await request(app)
        .post("/api/categories")
        .set("Authorization", `Bearer ${token}`)
        .send({ name: "Test Category" });

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        success: false,
        message: "Unable to verify authentication",
      });
      expect(response.body.message).not.toContain("database");
      expect(prisma.category.create).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  it("revokes existing tokens on logout", async () => {
    const token = makeToken({ tokenVersion: 0 });

    const logoutResponse = await request(app)
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${token}`);

    expect(logoutResponse.status).toBe(200);
    expect(logoutResponse.body.success).toBe(true);
    expect(dbUser.tokenVersion).toBe(1);

    const meResponse = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(meResponse.status).toBe(401);
  });
});
