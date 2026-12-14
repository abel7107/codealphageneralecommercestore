import { afterEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp, getAllowedOrigins } from "../src/app.js";

const originalCorsOrigin = process.env.CORS_ORIGIN;
const originalNodeEnv = process.env.NODE_ENV;

describe("Shopora CORS configuration", () => {
  afterEach(() => {
    if (originalCorsOrigin === undefined) {
      delete process.env.CORS_ORIGIN;
    } else {
      process.env.CORS_ORIGIN = originalCorsOrigin;
    }

    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it("parses a comma-separated origin allowlist", () => {
    expect(
      getAllowedOrigins(
        "https://shop.example.com, https://admin.example.com"
      )
    ).toEqual([
      "https://shop.example.com",
      "https://admin.example.com",
    ]);
  });

  it("allows a wildcard outside production", () => {
    process.env.NODE_ENV = "development";

    expect(getAllowedOrigins("*")).toEqual(["*"]);
  });

  it("rejects a wildcard in production", () => {
    process.env.NODE_ENV = "production";

    expect(() => getAllowedOrigins("*")).toThrow(
      "CORS_ORIGIN cannot contain * when NODE_ENV=production"
    );
    expect(() =>
      getAllowedOrigins("https://shop.example.com, *")
    ).toThrow("CORS_ORIGIN cannot contain * when NODE_ENV=production");
  });

  it("allows a configured origin", async () => {
    process.env.CORS_ORIGIN = "https://shop.example.com";

    const response = await request(createApp({}))
      .get("/")
      .set("Origin", "https://shop.example.com");

    expect(response.status).toBe(200);
    expect(response.headers["access-control-allow-origin"]).toBe(
      "https://shop.example.com"
    );
  });

  it("allows the Idempotency-Key header in preflight requests", async () => {
    process.env.CORS_ORIGIN = "https://shop.example.com";

    const response = await request(createApp({}))
      .options("/api/orders")
      .set("Origin", "https://shop.example.com")
      .set("Access-Control-Request-Method", "POST")
      .set(
        "Access-Control-Request-Headers",
        "content-type,idempotency-key"
      );

    expect(response.status).toBe(204);
    expect(
      response.headers["access-control-allow-headers"]
    ).toContain("Idempotency-Key");
  });

  it("does not return CORS headers for an unconfigured origin", async () => {
    process.env.CORS_ORIGIN = "https://shop.example.com";

    const response = await request(createApp({}))
      .get("/")
      .set("Origin", "https://evil.example.com");

    expect(response.status).toBe(200);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("allows same-origin requests without an Origin header", async () => {
    process.env.CORS_ORIGIN = "https://shop.example.com";

    const response = await request(createApp({})).get("/");

    expect(response.status).toBe(200);
  });
});
