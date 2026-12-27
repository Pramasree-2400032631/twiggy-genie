
import { Router, Request, Response } from "express";
import {
  addToCart,
  viewCart,
  removeFromCart,
  clearCart,
  previewOrder,
  placeOrder,
  trackOrder,
  cancelOrder
} from "../commerce/cart";
import { requireAuth, type User } from "../auth/auth";

const router = Router();

// Every cart and order endpoint requires a valid bearer token.
router.use(requireAuth);

function getAuthenticatedUser(res: Response): User {
  return res.locals.user as User;
}

function sendError(res: Response, error: unknown) {
  const message =
    error instanceof Error ? error.message : "An unexpected error occurred.";

  return res.status(400).json({ error: message });
}

// GET /api/cart
router.get("/", (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(res);
    return res.json(viewCart(user));
  } catch (error) {
    return sendError(res, error);
  }
});

// POST /api/cart/items
// Body: { "dish_id": "D0001", "quantity": 2 }
router.post("/items", (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(res);
    const { dish_id, quantity } = req.body ?? {};

    if (typeof dish_id !== "string" || dish_id.trim() === "") {
      return res.status(400).json({
        error: "dish_id is required."
      });
    }

    if (!Number.isInteger(quantity)) {
      return res.status(400).json({
        error: "quantity must be an integer."
      });
    }

    const result = addToCart(user, dish_id, quantity);
    return res.status(200).json(result);
  } catch (error) {
    return sendError(res, error);
  }
});

// DELETE /api/cart/items/:dishId
router.delete("/items/:dishId", (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(res);
    const dishId = String(req.params.dishId);
    const result = removeFromCart(user, dishId);
    return res.json(result);
  } catch (error) {
    return sendError(res, error);
  }
});

// DELETE /api/cart
router.delete("/", (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(res);
    return res.json(clearCart(user));
  } catch (error) {
    return sendError(res, error);
  }
});

// POST /api/orders/preview
router.post("/orders/preview", (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(res);
    return res.json(previewOrder(user));
  } catch (error) {
    return sendError(res, error);
  }
});

// POST /api/orders/place
// Body: {
//   "confirmation_id": "...",
//   "confirm_over_2000": false
// }
router.post("/orders/place", (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(res);
    const {
      confirmation_id,
      confirm_over_2000 = false
    } = req.body ?? {};

    if (
      typeof confirmation_id !== "string" ||
      confirmation_id.trim() === ""
    ) {
      return res.status(400).json({
        error: "confirmation_id is required."
      });
    }

    if (typeof confirm_over_2000 !== "boolean") {
      return res.status(400).json({
        error: "confirm_over_2000 must be a boolean."
      });
    }

    const result = placeOrder(
      user,
      confirmation_id,
      confirm_over_2000
    );

    return res.status(201).json(result);
  } catch (error) {
    return sendError(res, error);
  }
});

// GET /api/orders/:orderId
router.get("/orders/:orderId", (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(res);
    const orderId = String(req.params.orderId);
    return res.json(trackOrder(user, orderId));
  } catch (error) {
    return sendError(res, error);
  }
});

// POST /api/orders/:orderId/cancel
router.post(
  "/orders/:orderId/cancel",
  (req: Request, res: Response) => {
    try {
      const user = getAuthenticatedUser(res);
      const orderId = String(req.params.orderId);
      return res.json(cancelOrder(user, orderId));
    } catch (error) {
      return sendError(res, error);
    }
  }
);

export default router;
