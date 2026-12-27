
import fs from "node:fs";
import path from "node:path";

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

function loadJson<T>(filename: string): T {
  const filePath = path.join(
    process.cwd(),
    "data",
    filename
  );

  if (!fs.existsSync(filePath)) {
    throw new Error(`Dataset not found: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, "utf-8");

  return JSON.parse(content) as T;
}

export const restaurants =
  loadJson<Restaurant[]>("restaurants.json");

export const dishes =
  loadJson<Dish[]>("dishes.json");

export function getRestaurantById(id: string) {
  return restaurants.find(
    (restaurant) => restaurant.id === id
  );
}

export function getDishesByRestaurant(id: string) {
  return dishes.filter(
    (dish) => dish.restaurant_id === id
  );
}
