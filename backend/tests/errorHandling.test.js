import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";

process.env.JWT_SECRET =
  "shopora-test-only-secret-for-automated-tests";

describe("Shopora API error handling", () => {
  let app;

  beforeEach(() => {
    const prisma = {
      category: {
        findMany: vi.fn(),
      },
      product: {
        findMany: vi.fn(),
      },
    };

    app = createApp(prisma);
  });

  it("returns a JSON 404 response for unknown routes", async () => {
    const response = await request(app).get("/api/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: "Route not found",
    });
  });

  it("returns a JSON error response when the request body cannot be parsed", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("not-a-valid-json");

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(typeof response.body.message).toBe("string");
  });
});
