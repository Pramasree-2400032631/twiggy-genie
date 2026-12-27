
import { Router } from "express";

import {
  restaurants,
  getRestaurantById,
  getDishesByRestaurant
} from "../commerce/data";

const router = Router();

// GET /api/restaurants
// Search restaurants by city and cuisine.

router.get("/", (req, res) => {
  const city = String(req.query.city || "").toLowerCase();
  const cuisine = String(req.query.cuisine || "").toLowerCase();

  const openOnly = req.query.openOnly !== "false";

  const minRating = Number(req.query.minRating || 0);

  const results = restaurants.filter((restaurant) => {
    const cityMatches =
      !city || restaurant.city.toLowerCase().includes(city);

    const cuisineMatches =
      !cuisine ||
      restaurant.cuisine.toLowerCase().includes(cuisine);

    const openMatches =
      !openOnly || restaurant.is_open;

    const ratingMatches =
      restaurant.rating >= minRating;

    return (
      cityMatches &&
      cuisineMatches &&
      openMatches &&
      ratingMatches
    );
  });

  res.json({
    count: results.length,
    restaurants: results
  });
});


// GET /api/restaurants/:id/menu
// Retrieve dishes for a restaurant.

router.get("/:id/menu", (req, res) => {
  const restaurantId = req.params.id;

  const restaurant = getRestaurantById(restaurantId);

  if (!restaurant) {
    return res.status(404).json({
      error: "Restaurant not found"
    });
  }

  const diet = String(req.query.diet || "").toLowerCase();

  const jain = req.query.jain === "true";

  const maxPrice =
    req.query.maxPrice !== undefined
      ? Number(req.query.maxPrice)
      : Infinity;

  const maxSpice =
    req.query.maxSpice !== undefined
      ? Number(req.query.maxSpice)
      : Infinity;

  const excludedAllergens = String(
    req.query.excludeAllergens || ""
  )
    .toLowerCase()
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  const menu = getDishesByRestaurant(restaurantId).filter(
    (dish) => {
      const dietMatches =
        diet === "veg"
          ? dish.veg_type === "veg"
          : diet === "eggetarian"
            ? dish.veg_type === "veg" ||
              dish.veg_type === "egg"
            : true;

      const jainMatches =
        !jain || (
          dish.veg_type === "veg" &&
          dish.jain_friendly
        );

      const priceMatches = dish.price <= maxPrice;

      const spiceMatches =
        dish.spice_level <= maxSpice;

      const allergenMatches =
        !dish.allergens.some((allergen) =>
          excludedAllergens.includes(allergen.toLowerCase())
        );

      return (
        dietMatches &&
        jainMatches &&
        priceMatches &&
        spiceMatches &&
        allergenMatches
      );
    }
  );

  res.json({
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      is_open: restaurant.is_open
    },
    count: menu.length,
    dishes: menu
  });
});

export default router;
