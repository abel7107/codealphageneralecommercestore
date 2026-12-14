
import express from "express";
import cors from "cors";
import helmet from "helmet";
import productRoutes from "./routes/productRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import {
  authenticateToken,
  requireAdmin,
} from "./middleware/authMiddleware.js";
import cartRoutes from "./routes/cartRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import path from "node:path";
import orderRoutes from "./routes/orderRoutes.js";
import adminOrderRoutes from "./routes/adminOrderRoutes.js";
import customerRoutes from "./routes/customerRoutes.js";
import adminAnalyticsRoutes from "./routes/adminAnalyticsRoutes.js";
import settingsRoutes from "./routes/settingsRoutes.js";

const DEFAULT_CORS_ORIGIN = "http://localhost:5173";

export function getAllowedOrigins(
  value = process.env.CORS_ORIGIN,
  { allowWildcard = process.env.NODE_ENV !== "production" } = {}
) {
  const configured = typeof value === "string" ? value.trim() : "";
  const origins = (configured || DEFAULT_CORS_ORIGIN)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (!allowWildcard && origins.includes("*")) {
    throw new Error(
      "CORS_ORIGIN cannot contain * when NODE_ENV=production; list explicit frontend origins instead"
    );
  }

  return origins.length > 0 ? origins : [DEFAULT_CORS_ORIGIN];
}

function corsOrigin(origin, callback) {
  if (!origin) {
    return callback(null, true);
  }

  const allowedOrigins = getAllowedOrigins();

  if (allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
    return callback(null, true);
  }

  return callback(null, false);
}

export function createApp(prisma) {
  const app = express();

  app.locals.prisma = prisma;

  // Apply HTTP security headers.
  app.use(
    helmet({
      crossOriginResourcePolicy: {
        policy: "cross-origin",
      },
    })
  );
  app.use(
    cors({
      origin: corsOrigin,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "Idempotency-Key",
      ],
      optionsSuccessStatus: 204,
    })
  );

  app.use(express.json());
  app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));
  // Authentication routes
  app.use("/api/auth", authRoutes(prisma));

  // Product routes
  app.use("/api/products", productRoutes(prisma)); 
  app.use("/api/cart", cartRoutes(prisma));
  app.use("/api/orders", orderRoutes(prisma));
  app.use("/api/admin/orders", adminOrderRoutes(prisma));
  app.use("/api/admin/customers", customerRoutes(prisma));
  app.use("/api/admin/analytics", adminAnalyticsRoutes(prisma));
  app.use("/api/admin/settings", settingsRoutes(prisma));
  app.use("/api/uploads", uploadRoutes(prisma));

  // Health check
  app.get("/", (req, res) => {
    res.json({
      success: true,
      message: "SHOPORA API is running!",
    });
  });

  // Get all categories
  app.get("/api/categories", async (req, res) => {
    try {
      const categories = await prisma.category.findMany({
        include: { _count: { select: { products: true } } },
        orderBy: { createdAt: "desc" },
      });

      return res.json({
        success: true,
        data: categories,
      });
    } catch (error) {
      console.error("Fetch categories error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch categories",
      });
    }
  });

  // Update a category (admin only)
  app.put(
    "/api/categories/:id",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
      if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(400).json({ success: false, message: "Invalid category ID" });
      }
      if (!name) {
        return res.status(400).json({ success: false, message: "Category name is required" });
      }
      try {
        const category = await prisma.category.update({
          where: { id },
          data: { name },
          include: { _count: { select: { products: true } } },
        });
        return res.json({ success: true, data: category });
      } catch (error) {
        if (error.code === "P2002") {
          return res.status(409).json({ success: false, message: "This category already exists" });
        }
        if (error.code === "P2025") {
          return res.status(404).json({ success: false, message: "Category not found" });
        }
        console.error("Update category error:", error);
        return res.status(500).json({ success: false, message: "Failed to update category" });
      }
    }
  );

  // Delete a category (admin only)
  app.delete(
    "/api/categories/:id",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(400).json({ success: false, message: "Invalid category ID" });
      }
      try {
        const category = await prisma.category.findUnique({
          where: { id },
          include: { _count: { select: { products: true } } },
        });
        if (!category) {
          return res.status(404).json({ success: false, message: "Category not found" });
        }
        if (category._count.products > 0) {
          return res.status(409).json({ success: false, message: "Category is in use by products" });
        }
        await prisma.category.delete({ where: { id } });
        return res.status(204).end();
      } catch (error) {
        console.error("Delete category error:", error);
        return res.status(500).json({ success: false, message: "Failed to delete category" });
      }
    }
  );

  // Create a category (admin only)
  app.post(
    "/api/categories",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        const name =
          typeof req.body?.name === "string"
            ? req.body.name.trim()
            : "";

        if (!name) {
          return res.status(400).json({
            success: false,
            message: "Category name is required",
          });
        }

        const category = await prisma.category.create({
          data: { name },
        });

        return res.status(201).json({
          success: true,
          data: category,
        });
      } catch (error) {
        if (error.code === "P2002") {
          return res.status(409).json({
            success: false,
            message: "This category already exists",
          });
        }

        console.error("Create category error:", error);

        return res.status(500).json({
          success: false,
          message: "Failed to create category",
        });
      }
    }
  );

  // JSON 404 handler for unmatched routes.
  app.use((req, res) => {
    return res.status(404).json({
      success: false,
      message: "Route not found",
    });
  });

  // Global error handler.
  app.use((err, req, res, next) => {
    console.error("Unhandled error:", err);

    const status = err?.status || err?.statusCode || 500;
    const message = status < 500 ? err.message : "Internal server error";

    return res.status(status).json({
      success: false,
      message,
    });
  });

  return app;
}
