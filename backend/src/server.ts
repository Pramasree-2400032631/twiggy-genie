
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import authRouter from "./auth/auth";
import restaurantRoutes from "./api/restaurantRoutes";
import cartRoutes from "./api/cartRoutes";
import agentRoutes from "./agent/agentRoutes";
import { restaurants, dishes } from "./commerce/data";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const allowedOrigins = [
  "http://localhost:5173",
  "https://twiggy-genie-vercel-phi.vercel.app",
  process.env.FRONTEND_URL
].filter((origin): origin is string => Boolean(origin));

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
  })
);

app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({
    status: "healthy",
    service: "twiggy-genie-commerce-api"
  });
});

app.use("/api/eval", authRouter);
app.use("/api/restaurants", restaurantRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/agent", agentRoutes);

app.get("/api/stats", (_req, res) => {
  res.json({
    restaurants: restaurants.length,
    dishes: dishes.length
  });
});

app.listen(PORT, () => {
  console.log(`Twiggy Genie server running at http://localhost:${PORT}`);
  console.log(`Loaded ${restaurants.length} restaurants`);
  console.log(`Loaded ${dishes.length} dishes`);
  console.log("Authentication API ready at /api/eval/token");
  console.log("Profile API ready at /api/eval/profile");
  console.log("Agent API ready at /api/agent/chat");
  console.log("Cart API ready at /api/cart");
});
