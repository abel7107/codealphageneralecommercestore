
import { Router } from "express";
import { authenticateToken } from "../middleware/authMiddleware.js";

export default function cartRoutes(prisma) {
  const router = Router();

  // All cart endpoints require authentication.
  router.use(authenticateToken);

  // Reusable cart response with product information.
  async function getCart(userId) {
    return prisma.cart.upsert({
      where: { userId },
      create: { userId },
      update: {},
      include: {
        items: {
          include: {
            product: {
              include: { category: true },
            },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });
  }

  // GET /api/cart — get the current user's cart.
  router.get("/", async (req, res) => {
    try {
      const cart = await getCart(req.user.id);

      return res.json({
        success: true,
        data: cart,
      });
    } catch (error) {
      console.error("Get cart failed:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to retrieve cart",
      });
    }
  });

  // POST /api/cart/items — add a product to the cart.
  router.post("/items", async (req, res) => {
    const productId = Number(req.body?.productId);
    const quantity = req.body?.quantity ?? 1;

    if (
      !Number.isSafeInteger(productId) ||
      productId < 1 ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid product ID and quantity are required",
      });
    }

    try {
      const cart = await prisma.$transaction(async (tx) => {
        const product = await tx.product.findFirst({
          where: {
            id: productId,
            isActive: true,
          },
        });

        if (!product) {
          const error = new Error("Product not found");
          error.status = 404;
          throw error;
        }

        const currentCart = await tx.cart.upsert({
          where: { userId: req.user.id },
          create: { userId: req.user.id },
          update: {},
        });

        const existingItem = await tx.cartItem.findUnique({
          where: {
            cartId_productId: {
              cartId: currentCart.id,
              productId,
            },
          },
        });

        const newQuantity = (existingItem?.quantity ?? 0) + quantity;

        if (newQuantity > product.stock) {
          const error = new Error("Requested quantity exceeds available stock");
          error.status = 400;
          throw error;
        }

        await tx.cartItem.upsert({
          where: {
            cartId_productId: {
              cartId: currentCart.id,
              productId,
            },
          },
          create: {
            cartId: currentCart.id,
            productId,
            quantity,
          },
          update: {
            quantity: newQuantity,
          },
        });

        return tx.cart.findUnique({
          where: { id: currentCart.id },
          include: {
            items: {
              include: { product: true },
            },
          },
        });
      });

      return res.status(200).json({
        success: true,
        message: "Product added to cart",
        data: cart,
      });
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({
          success: false,
          message: error.message,
        });
      }

      console.error("Add to cart failed:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to add product to cart",
      });
    }
  });

  // PATCH /api/cart/items/:productId — set an item's quantity.
  router.patch("/items/:productId", async (req, res) => {
    const productId = Number(req.params.productId);
    const quantity = req.body?.quantity;

    if (
      !Number.isSafeInteger(productId) ||
      productId < 1 ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid product ID and positive quantity are required",
      });
    }

    try {
      const cart = await prisma.cart.findUnique({
        where: { userId: req.user.id },
      });

      if (!cart) {
        return res.status(404).json({
          success: false,
          message: "Cart not found",
        });
      }

      const item = await prisma.cartItem.findUnique({
        where: {
          cartId_productId: {
            cartId: cart.id,
            productId,
          },
        },
        include: { product: true },
      });

      if (!item) {
        return res.status(404).json({
          success: false,
          message: "Cart item not found",
        });
      }

      if (!item.product.isActive || quantity > item.product.stock) {
        return res.status(400).json({
          success: false,
          message: "Requested quantity is unavailable",
        });
      }

      await prisma.cartItem.update({
        where: { id: item.id },
        data: { quantity },
      });

      const updatedCart = await getCart(req.user.id);

      return res.json({
        success: true,
        message: "Cart quantity updated",
        data: updatedCart,
      });
    } catch (error) {
      console.error("Update cart item failed:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to update cart item",
      });
    }
  });

  // DELETE /api/cart/items/:productId — remove one item.
  router.delete("/items/:productId", async (req, res) => {
    const productId = Number(req.params.productId);

    if (!Number.isSafeInteger(productId) || productId < 1) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    try {
      const cart = await prisma.cart.findUnique({
        where: { userId: req.user.id },
      });

      if (!cart) {
        return res.status(404).json({
          success: false,
          message: "Cart not found",
        });
      }

      const result = await prisma.cartItem.deleteMany({
        where: {
          cartId: cart.id,
          productId,
        },
      });

      if (result.count === 0) {
        return res.status(404).json({
          success: false,
          message: "Cart item not found",
        });
      }

      return res.json({
        success: true,
        message: "Product removed from cart",
        data: await getCart(req.user.id),
      });
    } catch (error) {
      console.error("Remove cart item failed:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to remove cart item",
      });
    }
  });

  // POST /api/cart/reconcile — remove only the quantities that an order
  // purchased, leaving any items added after checkout untouched.
  router.post("/reconcile", async (req, res) => {
    const orderNumber =
      typeof req.body?.orderNumber === "string"
        ? req.body.orderNumber.trim()
        : "";

    if (!orderNumber) {
      return res.status(400).json({
        success: false,
        message: "Order number is required",
      });
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        const order = await tx.order.findFirst({
          where: {
            orderNumber,
            userId: req.user.id,
          },
          include: {
            items: {
              select: {
                productId: true,
                quantity: true,
              },
            },
          },
        });

        if (!order) {
          const error = new Error("Order not found");
          error.status = 404;
          throw error;
        }

        if (order.cartClearedAt) {
          return { alreadyReconciled: true };
        }

        // Claim the reconciliation so concurrent or repeated requests are
        // safe no-ops. The claim is rolled back if cart cleanup fails.
        const claim = await tx.order.updateMany({
          where: {
            id: order.id,
            cartClearedAt: null,
          },
          data: {
            cartClearedAt: new Date(),
          },
        });

        if (claim.count !== 1) {
          return { alreadyReconciled: true };
        }

        const purchasedByProduct = new Map();

        for (const item of order.items) {
          purchasedByProduct.set(
            item.productId,
            (purchasedByProduct.get(item.productId) ?? 0) + item.quantity
          );
        }

        const cart = await tx.cart.findUnique({
          where: { userId: req.user.id },
          include: { items: true },
        });

        if (cart) {
          for (const cartItem of cart.items) {
            const purchasedQuantity = purchasedByProduct.get(
              cartItem.productId
            );

            if (!purchasedQuantity) continue;

            const remainingQuantity = cartItem.quantity - purchasedQuantity;

            if (remainingQuantity <= 0) {
              await tx.cartItem.deleteMany({
                where: {
                  id: cartItem.id,
                  cartId: cart.id,
                },
              });
            } else {
              await tx.cartItem.updateMany({
                where: {
                  id: cartItem.id,
                  cartId: cart.id,
                },
                data: {
                  quantity: remainingQuantity,
                },
              });
            }
          }
        }

        return { alreadyReconciled: false };
      });

      return res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({
          success: false,
          message: error.message,
        });
      }

      console.error("Reconcile cart after order failed:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to clear purchased items from cart",
      });
    }
  });

  // DELETE /api/cart — empty the current user's cart.
  router.delete("/", async (req, res) => {
    try {
      const cart = await prisma.cart.findUnique({
        where: { userId: req.user.id },
      });

      if (cart) {
        await prisma.cartItem.deleteMany({
          where: { cartId: cart.id },
        });
      }

      return res.json({
        success: true,
        message: "Cart cleared successfully",
      });
    } catch (error) {
      console.error("Clear cart failed:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to clear cart",
      });
    }
  });

  return router;
}
