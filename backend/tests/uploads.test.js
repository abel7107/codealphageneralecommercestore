
import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import fs from "node:fs/promises";
import path from "node:path";
import { createApp } from "../src/app.js";

process.env.JWT_SECRET =
  "shopora-test-only-secret-for-automated-tests";

const uploadDir = path.resolve(
  process.cwd(),
  "uploads",
  "products"
);

describe("Shopora upload API security", () => {
  let app;
  let dbUser;

  function makeToken(role) {
    dbUser.role = role;

    return jwt.sign(
      {
        userId: dbUser.id,
        role,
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

    const prisma = {
      user: {
        findUnique: vi.fn(async () => dbUser),
      },
    };

    app = createApp(prisma);
  });

  afterAll(async () => {
    // Remove only files created by these tests.
    const files = await fs.readdir(uploadDir).catch(() => []);

    await Promise.all(
      files
        .filter((file) => file.includes("-upload-test-"))
        .map((file) =>
          fs.unlink(path.join(uploadDir, file)).catch(() => {})
        )
    );
  });

  it("rejects unauthenticated upload requests", async () => {
    const response = await request(app)
      .post("/api/uploads/product-image");

    expect(response.status).toBe(401);
  });

  it("prevents customers from uploading images", async () => {
    const token = makeToken("CUSTOMER");

    const response = await request(app)
      .post("/api/uploads/product-image")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(403);
  });

  it("rejects files with unsupported MIME types", async () => {
    const token = makeToken("ADMIN");

    const response = await request(app)
      .post("/api/uploads/product-image")
      .set("Authorization", `Bearer ${token}`)
      .attach(
        "image",
        Buffer.from("This is a text file"),
        {
          filename: "upload-test.txt",
          contentType: "text/plain",
        }
      );

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  it("rejects image files with mismatched MIME types and extensions", async () => {
    const token = makeToken("ADMIN");

    const response = await request(app)
      .post("/api/uploads/product-image")
      .set("Authorization", `Bearer ${token}`)
      .attach(
        "image",
        Buffer.from("Not a real image"),
        {
          filename: "upload-test-mismatch.jpg",
          contentType: "image/png",
        }
      );

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe(
      "File extension does not match the image type"
    );
  });

  it("rejects a fake image with an invalid file signature", async () => {
    const token = makeToken("ADMIN");

    const response = await request(app)
      .post("/api/uploads/product-image")
      .set("Authorization", `Bearer ${token}`)
      .attach(
        "image",
        Buffer.from("This is not really a JPEG image"),
        {
          filename: "upload-test-fake.jpg",
          contentType: "image/jpeg",
        }
      );

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe(
      "Invalid image file content"
    );
  });

  it("accepts an image with a matching PNG signature", async () => {
    const token = makeToken("ADMIN");

    const pngSignature = Buffer.from([
      0x89, 0x50, 0x4e, 0x47,
      0x0d, 0x0a, 0x1a, 0x0a,
    ]);

    // Tests signature validation, not full PNG decoding.
    const response = await request(app)
      .post("/api/uploads/product-image")
      .set("Authorization", `Bearer ${token}`)
      .attach(
        "image",
        Buffer.concat([
          pngSignature,
          Buffer.from("upload-test"),
        ]),
        {
          filename: "upload-test.png",
          contentType: "image/png",
        }
      );

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.url).toContain(
      "/uploads/products/"
    );
  });

  it("rejects uploads larger than 5 MB", async () => {
    const token = makeToken("ADMIN");

    const oversizedImage = Buffer.alloc(
      5 * 1024 * 1024 + 1,
      0
    );

    const response = await request(app)
      .post("/api/uploads/product-image")
      .set("Authorization", `Bearer ${token}`)
      .attach(
        "image",
        oversizedImage,
        {
          filename: "upload-test-large.png",
          contentType: "image/png",
        }
      );

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  it("does not leave partial files after an oversized upload", async () => {
    const token = makeToken("ADMIN");

    const filesBefore = await fs.readdir(uploadDir);

    const response = await request(app)
      .post("/api/uploads/product-image")
      .set("Authorization", `Bearer ${token}`)
      .attach(
        "image",
        Buffer.alloc(5 * 1024 * 1024 + 1, 0),
        {
          filename: "upload-test-cleanup.png",
          contentType: "image/png",
        }
      );

    expect(response.status).toBe(400);

    const filesAfter = await fs.readdir(uploadDir);

    const newTestFiles = filesAfter.filter(
      (file) =>
        file.includes("-upload-test-cleanup.") &&
        !filesBefore.includes(file)
    );

    expect(newTestFiles).toHaveLength(0);
  });
});
