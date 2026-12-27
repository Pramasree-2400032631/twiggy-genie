
import { randomUUID } from "node:crypto";
import {
  dishes,
  getRestaurantById,
  type Dish
} from "./data";
import type { User } from "../auth/auth";

interface CartItem {
  dish_id: string;
  quantity: number;
}

interface UserCart {
  items: CartItem[];
}

type OrderStatus =
  | "placed"
  | "preparing"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

interface Order {
  order_id: string;
  user_id: string;
  items: CartItem[];
  total: number;
  status: OrderStatus;
  created_at: string;
  estimated_delivery_minutes: number;
}

interface PendingConfirmation {
  user_id: string;
  expires_at: number;
  items: CartItem[];
  total: number;
}

interface Coordinates {
  lat: number;
  lng: number;
}

const carts = new Map<string, UserCart>();
const confirmations = new Map<string, PendingConfirmation>();
const orders = new Map<string, Order>();

const DELIVERY_FEE = 30;
const CONFIRMATION_VALIDITY_MS = 10 * 60 * 1000;

const CITY_COORDINATES: Record<string, Coordinates> = {
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  mumbai: { lat: 19.0760, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.2090 },
  hyderabad: { lat: 17.3850, lng: 78.4867 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  pune: { lat: 18.5204, lng: 73.8567 }
};

const AVERAGE_DELIVERY_SPEED_KMPH = 20;
const ROAD_DISTANCE_FACTOR = 1.3;

/**
 * Check whether the user has supplied the preferences
 * necessary for safe food selection.
 */
function requireFoodPreferences(user: User): void {
  if (!user.profile.diet) {
    throw new Error(
      "Your dietary preference is missing. Please tell Twiggy whether you prefer vegetarian, Jain, eggetarian, or non-vegetarian food."
    );
  }

  if (user.profile.allergens === undefined) {
    throw new Error(
      "Your allergy information is missing. Please tell Twiggy your allergies, or explicitly confirm that you have no known food allergies."
    );
  }
}

/**
 * Check whether the user has supplied a delivery city.
 */
function requireDeliveryCity(user: User): string {
  const city = user.profile.city?.trim();

  if (!city) {
    throw new Error(
      "Your delivery city is missing. Please tell Twiggy your city before previewing or placing an order."
    );
  }

  return city;
}

function getCustomerCoordinates(city: string): Coordinates {
  const coordinates = CITY_COORDINATES[city.trim().toLowerCase()];

  if (!coordinates) {
    throw new Error(
      `Delivery ETA is unavailable for ${city}. Please provide a supported delivery city.`
    );
  }

  return coordinates;
}

function calculateDistanceKm(
  origin: Coordinates,
  destination: Coordinates
): number {
  const earthRadiusKm = 6371;

  const toRadians = (degrees: number) =>
    (degrees * Math.PI) / 180;

  const latDifference = toRadians(destination.lat - origin.lat);
  const lngDifference = toRadians(destination.lng - origin.lng);

  const a =
    Math.sin(latDifference / 2) ** 2 +
    Math.cos(toRadians(origin.lat)) *
      Math.cos(toRadians(destination.lat)) *
      Math.sin(lngDifference / 2) ** 2;

  const centralAngle =
    2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadiusKm * centralAngle;
}

function getDish(dishId: string): Dish | undefined {
  return dishes.find((dish: Dish) => dish.id === dishId);
}

function calculateEstimatedDeliveryMinutes(
  items: CartItem[],
  user: User
): number {
  if (items.length === 0) {
    throw new Error("Cannot calculate ETA for an empty order.");
  }

  const city = requireDeliveryCity(user);
  const customerCoordinates = getCustomerCoordinates(city);

  const firstDish = getDish(items[0].dish_id);

  if (!firstDish) {
    throw new Error("Dish not found while calculating delivery ETA.");
  }

  const restaurant = getRestaurantById(firstDish.restaurant_id);

  if (!restaurant) {
    throw new Error("Restaurant not found while calculating delivery ETA.");
  }

  const restaurantCoordinates: Coordinates = {
    lat: restaurant.lat,
    lng: restaurant.lng
  };

  const straightLineDistance = calculateDistanceKm(
    restaurantCoordinates,
    customerCoordinates
  );

  const estimatedRoadDistance =
    straightLineDistance * ROAD_DISTANCE_FACTOR;

  const travelMinutes = Math.ceil(
    (estimatedRoadDistance / AVERAGE_DELIVERY_SPEED_KMPH) * 60
  );

  const preparationMinutes = Math.max(
    ...items.map((item) => {
      const dish = getDish(item.dish_id);

      if (!dish) {
        throw new Error(`Dish ${item.dish_id} was not found.`);
      }

      return dish.prep_minutes;
    })
  );

  return preparationMinutes + travelMinutes;
}

function getCart(userId: string): UserCart {
  let cart = carts.get(userId);

  if (!cart) {
    cart = { items: [] };
    carts.set(userId, cart);
  }

  return cart;
}

function validateDishForUser(dish: Dish, user: User): void {
  requireFoodPreferences(user);

  const diet = user.profile.diet!;
  const restrictedAllergens = user.profile.allergens!;

  if (diet === "veg" && dish.veg_type !== "veg") {
    throw new Error("Your profile allows vegetarian dishes only.");
  }

  if (
    diet === "jain" &&
    (dish.veg_type !== "veg" || !dish.jain_friendly)
  ) {
    throw new Error(
      "This dish does not meet your Jain dietary preference."
    );
  }

  if (
    diet === "eggetarian" &&
    dish.veg_type === "nonveg"
  ) {
    throw new Error(
      "Your profile does not allow non-vegetarian dishes."
    );
  }

  const normalizedAllergens = restrictedAllergens.map(
    (allergen: string) => allergen.toLowerCase().trim()
  );

  const dishAllergens = dish.allergens.map(
    (allergen: string) => allergen.toLowerCase().trim()
  );

  const conflicts = normalizedAllergens.filter(
    (allergen: string) => dishAllergens.includes(allergen)
  );

  if (conflicts.length > 0) {
    throw new Error(
      `This dish contains your restricted allergen(s): ${conflicts.join(", ")}`
    );
  }
}

function calculateSubtotal(items: CartItem[]): number {
  return items.reduce((total, item) => {
    const dish = getDish(item.dish_id);

    if (!dish) {
      throw new Error(`Dish ${item.dish_id} was not found.`);
    }

    return total + dish.price * item.quantity;
  }, 0);
}

function getCartDetails(items: CartItem[]) {
  return items.map((item) => {
    const dish = getDish(item.dish_id);

    if (!dish) {
      throw new Error(`Dish ${item.dish_id} was not found.`);
    }

    const restaurant = getRestaurantById(dish.restaurant_id);

    return {
      dish_id: dish.id,
      dish_name: dish.name,
      restaurant_id: dish.restaurant_id,
      restaurant_name: restaurant?.name ?? "Unknown",
      quantity: item.quantity,
      unit_price: dish.price,
      item_total: dish.price * item.quantity
    };
  });
}

export function addToCart(
  user: User,
  dishId: string,
  quantity: number
) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    throw new Error("Quantity must be between 1 and 20.");
  }

  const dish = getDish(dishId);

  if (!dish) {
    throw new Error("Dish not found.");
  }

  const restaurant = getRestaurantById(dish.restaurant_id);

  if (!restaurant || !restaurant.is_open) {
    throw new Error("This restaurant is currently closed.");
  }

  validateDishForUser(dish, user);

  const cart = getCart(user.id);

  if (cart.items.length > 0) {
    const currentRestaurantId = getDish(
      cart.items[0].dish_id
    )?.restaurant_id;

    if (currentRestaurantId !== dish.restaurant_id) {
      throw new Error(
        "Your cart contains dishes from another restaurant. Clear your cart before adding dishes from a different restaurant."
      );
    }
  }

  const existingItem = cart.items.find(
    (item) => item.dish_id === dishId
  );

  if (existingItem) {
    if (existingItem.quantity + quantity > 20) {
      throw new Error("A maximum of 20 units per dish is allowed.");
    }

    existingItem.quantity += quantity;
  } else {
    cart.items.push({ dish_id: dishId, quantity });
  }

  return {
    message: "Item added to cart.",
    items: getCartDetails(cart.items),
    subtotal: calculateSubtotal(cart.items)
  };
}

export function viewCart(user: User) {
  const cart = getCart(user.id);
  const subtotal = calculateSubtotal(cart.items);
  const deliveryFee = cart.items.length > 0 ? DELIVERY_FEE : 0;

  return {
    items: getCartDetails(cart.items),
    item_count: cart.items.reduce(
      (sum, item) => sum + item.quantity,
      0
    ),
    subtotal,
    delivery_fee: deliveryFee,
    total: subtotal + deliveryFee
  };
}

export function removeFromCart(user: User, dishId: string) {
  const cart = getCart(user.id);
  const originalLength = cart.items.length;

  cart.items = cart.items.filter(
    (item) => item.dish_id !== dishId
  );

  if (cart.items.length === originalLength) {
    throw new Error("That dish is not in your cart.");
  }

  return viewCart(user);
}

export function clearCart(user: User) {
  carts.set(user.id, { items: [] });
  return viewCart(user);
}

export function previewOrder(user: User) {
  requireFoodPreferences(user);
  requireDeliveryCity(user);

  const cart = getCart(user.id);

  if (cart.items.length === 0) {
    throw new Error("Your cart is empty.");
  }

  for (const item of cart.items) {
    const dish = getDish(item.dish_id);

    if (!dish) {
      throw new Error("A dish in your cart no longer exists.");
    }

    const restaurant = getRestaurantById(dish.restaurant_id);

    if (!restaurant || !restaurant.is_open) {
      throw new Error("A restaurant in your cart is currently closed.");
    }

    validateDishForUser(dish, user);
  }

  const subtotal = calculateSubtotal(cart.items);
  const deliveryFee = DELIVERY_FEE;
  const total = subtotal + deliveryFee;

  const estimatedDeliveryMinutes =
    calculateEstimatedDeliveryMinutes(cart.items, user);

  const preparationMinutes = Math.max(
    ...cart.items.map((item) => {
      const dish = getDish(item.dish_id);

      if (!dish) {
        throw new Error(`Dish ${item.dish_id} was not found.`);
      }

      return dish.prep_minutes;
    })
  );

  const confirmationId = randomUUID();
  const expiresAt = Date.now() + CONFIRMATION_VALIDITY_MS;

  confirmations.set(confirmationId, {
    user_id: user.id,
    expires_at: expiresAt,
    items: structuredClone(cart.items),
    total
  });

  return {
    items: getCartDetails(cart.items),
    subtotal,
    delivery_fee: deliveryFee,
    total,
    estimated_preparation_minutes: preparationMinutes,
    estimated_travel_minutes:
      estimatedDeliveryMinutes - preparationMinutes,
    estimated_delivery_minutes: estimatedDeliveryMinutes,
    confirmation_id: confirmationId,
    expires_at: new Date(expiresAt).toISOString(),
    requires_additional_confirmation: total > 2000,
    message:
      total > 2000
        ? "This order exceeds ₹2,000. Ask the user for explicit additional confirmation."
        : "Review your order and explicitly confirm before placing it."
  };
}

export function placeOrder(
  user: User,
  confirmationId: string,
  confirmOver2000: boolean
) {
  requireFoodPreferences(user);
  requireDeliveryCity(user);

  const confirmation = confirmations.get(confirmationId);

  if (!confirmation || confirmation.user_id !== user.id) {
    throw new Error("Invalid confirmation ID.");
  }

  if (Date.now() > confirmation.expires_at) {
    confirmations.delete(confirmationId);
    throw new Error("Confirmation expired. Please preview your order again.");
  }

  const cart = getCart(user.id);

  if (
    JSON.stringify(cart.items) !==
    JSON.stringify(confirmation.items)
  ) {
    confirmations.delete(confirmationId);
    throw new Error("Your cart changed. Please preview your order again.");
  }

  for (const item of confirmation.items) {
    const dish = getDish(item.dish_id);

    if (!dish) {
      throw new Error("A dish in your order is no longer available.");
    }

    const restaurant = getRestaurantById(dish.restaurant_id);

    if (!restaurant || !restaurant.is_open) {
      throw new Error("A restaurant in your order is currently closed.");
    }

    validateDishForUser(dish, user);
  }

  if (confirmation.total > 2000 && confirmOver2000 !== true) {
    throw new Error(
      "This order exceeds ₹2,000. Explicit additional user confirmation is required."
    );
  }

  const estimatedDeliveryMinutes =
    calculateEstimatedDeliveryMinutes(confirmation.items, user);

  const order: Order = {
    order_id: randomUUID(),
    user_id: user.id,
    items: structuredClone(confirmation.items),
    total: confirmation.total,
    status: "placed",
    created_at: new Date().toISOString(),
    estimated_delivery_minutes: estimatedDeliveryMinutes
  };

  orders.set(order.order_id, order);
  confirmations.delete(confirmationId);
  carts.set(user.id, { items: [] });

  return {
    message: "Order placed successfully.",
    order
  };
}

export function trackOrder(user: User, orderId: string) {
  const order = orders.get(orderId);

  if (!order || order.user_id !== user.id) {
    throw new Error("Order not found.");
  }

  return order;
}

export function cancelOrder(user: User, orderId: string) {
  const order = orders.get(orderId);

  if (!order || order.user_id !== user.id) {
    throw new Error("Order not found.");
  }

  if (order.status !== "placed") {
    throw new Error(
      "Only orders that have not started preparing can be cancelled."
    );
  }

  order.status = "cancelled";

  return {
    message: "Order cancelled successfully.",
    order
  };
}
