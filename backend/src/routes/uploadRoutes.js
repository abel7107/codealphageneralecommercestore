
import { Router } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import {
  authenticateToken,
  requireAdmin,
} from "../middleware/authMiddleware.js";

// Upload directory
const uploadDir = path.resolve(process.cwd(), "uploads", "products");
fs.mkdirSync(uploadDir, { recursive: true });

// Allowed image MIME types and their matching extensions
const allowedImageTypes = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/gif": [".gif"],
};

// Configure file storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),

  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    const baseName = path
      .basename(file.originalname, extension)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    const uniqueName = `${Date.now()}-${Math.random()
      .toString(36)
      .slice(2)}-${baseName || "image"}${extension}`;

    cb(null, uniqueName);
  },
});

// Validate actual file signature
async function hasValidImageSignature(filePath, mimetype) {
  const fileHandle = await fsPromises.open(filePath, "r");

  try {
    const buffer = Buffer.alloc(12);
    const { bytesRead } = await fileHandle.read(buffer, 0, 12, 0);

    // JPEG signature
    if (mimetype === "image/jpeg") {
      return (
        bytesRead >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
      );
    }

    // PNG signature
    if (mimetype === "image/png") {
      return (
        bytesRead >= 8 &&
        buffer.subarray(0, 8).equals(
          Buffer.from([
            0x89, 0x50, 0x4e, 0x47,
            0x0d, 0x0a, 0x1a, 0x0a,
          ])
        )
      );
    }

    // GIF signature
    if (mimetype === "image/gif") {
      const signature = buffer.subarray(0, 6).toString("ascii");

      return (
        bytesRead >= 6 &&
        (signature === "GIF87a" || signature === "GIF89a")
      );
    }

    // WebP signature
    if (mimetype === "image/webp") {
      return (
        bytesRead >= 12 &&
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP"
      );
    }

    return false;
  } finally {
    await fileHandle.close();
  }
}

// Configure Multer
const upload = multer({
  storage,

  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },

  fileFilter: (req, file, cb) => {
    const allowedExtensions = allowedImageTypes[file.mimetype];

    // Reject unsupported MIME types
    if (!allowedExtensions) {
      return cb(
        new Error("Only JPEG, PNG, WebP, and GIF images are allowed")
      );
    }

    // Verify file extension matches MIME type
    const extension = path.extname(file.originalname).toLowerCase();

    if (!allowedExtensions.includes(extension)) {
      return cb(
        new Error("File extension does not match the image type")
      );
    }

    cb(null, true);
  },
});

// Upload routes
export default function uploadRoutes(prisma) {
  const router = Router();

  // Only authenticated administrators can upload images
  router.use(authenticateToken, requireAdmin);

  // Upload product image
  router.post("/product-image", (req, res) => {
    upload.single("image")(req, res, async (error) => {
      if (error) {
        // Multer handles cleanup of partially uploaded files on errors.
        return res.status(400).json({
          success: false,
          message: error.message,
        });
      }

      // Check whether a file was provided
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Image file is required",
        });
      }

      try {
        // Verify actual file content
        const isValidImage = await hasValidImageSignature(
          req.file.path,
          req.file.mimetype
        );

        // Delete files with invalid signatures
        if (!isValidImage) {
          await fsPromises.unlink(req.file.path);

          return res.status(400).json({
            success: false,
            message: "Invalid image file content",
          });
        }

        // Return uploaded image URL
        return res.status(201).json({
          success: true,
          data: {
            url: `/uploads/products/${req.file.filename}`,
          },
        });
      } catch (validationError) {
        // Clean up uploaded file if validation fails
        await fsPromises.unlink(req.file.path).catch(() => {});

        console.error("Image validation failed:", validationError);

        return res.status(500).json({
          success: false,
          message: "Unable to validate uploaded image",
        });
      }
    });
  });

  return router;
}
