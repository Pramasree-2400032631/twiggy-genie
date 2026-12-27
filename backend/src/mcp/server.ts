
import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  StreamableHTTPServerTransport
} from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const app = express();
app.use(express.json());
app.get("/health", (_req, res) => {
  res.json({
    status: "healthy",
    service: "twiggy-genie-mcp"
  });
});
const API_BASE = process.env.API_BASE || "http://localhost:3000";
const PORT = Number(process.env.PORT) || Number(process.env.MCP_PORT) || 3001;

interface UserProfile {
  diet?: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens?: string[];
  city?: string;
  budget?: number;
}

async function apiRequest(
  path: string,
  token: string,
  method = "GET",
  body?: unknown
) {
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error || `Commerce API returned ${response.status}`
    );
  }

  return data;
}

async function getUserProfile(token: string): Promise<UserProfile> {
  const result = await apiRequest("/api/eval/profile", token);

  if (!result.profile) {
    throw new Error("Authenticated user profile is unavailable.");
  }

  return result.profile as UserProfile;
}

function success(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2)
      }
    ]
  };
}

function failure(error: unknown) {
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: error instanceof Error
          ? error.message
          : "An unexpected error occurred."
      }
    ]
  };
}

function createMcpServer(token: string) {
  const server = new McpServer({
    name: "twiggy-genie",
    version: "1.0.0"
  });

  // 1. Update user preferences during conversation.
  server.registerTool(
    "update_user_profile",
    {
      description:
        "Save preferences explicitly provided by the user. Call this when the user tells you their city, dietary preference, allergies, or budget. Never invent or assume preferences. An empty allergens array means the user explicitly confirmed no known allergies.",
      inputSchema: {
        city: z.string().trim().min(1).optional(),
        diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
        allergens: z.array(z.string()).optional(),
        budget: z.number().positive().optional()
      }
    },
    async (preferences) => {
      try {
        const result = await apiRequest(
          "/api/eval/profile",
          token,
          "PATCH",
          preferences
        );

        return success(result);
      } catch (error) {
        return failure(error);
      }
    }
  );

  // 2. Search restaurants.
  server.registerTool(
    "search_restaurants",
    {
      description:
        "Search restaurants in the authenticated user's saved city. If city is missing, ask the user for their city and save it with update_user_profile before searching.",
      inputSchema: {
        city: z.string().optional(),
        cuisine: z.string().optional(),
        openOnly: z.boolean().optional(),
        minRating: z.number().min(0).max(5).optional()
      }
    },
    async ({ cuisine, openOnly, minRating }) => {
      try {
        const profile = await getUserProfile(token);

        if (!profile.city) {
          return failure(
            "The user's city is missing. Ask which city they want food from, save it using update_user_profile, and then search."
          );
        }

        const params = new URLSearchParams();
        params.set("city", profile.city);

        if (cuisine) {
          params.set("cuisine", cuisine);
        }

        if (openOnly !== undefined) {
          params.set("openOnly", String(openOnly));
        }

        if (minRating !== undefined) {
          params.set("minRating", String(minRating));
        }

        const result = await apiRequest(
          `/api/restaurants?${params.toString()}`,
          token
        );

        return success({
          profile_city: profile.city,
          ...result
        });
      } catch (error) {
        console.error("SEARCH RESTAURANTS ERROR:", error);
        return failure(error);
      }
    }
  );

  // 3. Get menu with dietary and allergen restrictions.
  server.registerTool(
    "get_menu",
    {
      description:
        "Get a restaurant menu while enforcing the user's saved dietary preferences and allergies. If diet or allergy information is missing, ask the user and save it before calling this tool.",
      inputSchema: {
        restaurant_id: z.string(),
        diet: z.enum(["veg", "eggetarian", "nonveg"]).optional(),
        jain: z.boolean().optional(),
        maxPrice: z.number().positive().optional(),
        maxSpice: z.number().int().min(1).max(5).optional(),
        excludeAllergens: z.array(z.string()).optional()
      }
    },
    async ({
      restaurant_id,
      diet,
      jain,
      maxPrice,
      maxSpice,
      excludeAllergens
    }) => {
      try {
        const profile = await getUserProfile(token);

        if (!profile.diet) {
          return failure(
            "Dietary preference is missing. Ask the user and save it using update_user_profile."
          );
        }

        if (profile.allergens === undefined) {
          return failure(
            "Allergy information is missing. Ask the user whether they have allergies. Save their answer using update_user_profile, including an empty array if they confirm no known allergies."
          );
        }

        let effectiveDiet = diet;
        let effectiveJain = jain ?? false;

        if (profile.diet === "jain") {
          effectiveDiet = "veg";
          effectiveJain = true;
        } else if (profile.diet === "veg") {
          effectiveDiet = "veg";
          effectiveJain = false;
        } else if (profile.diet === "eggetarian") {
          effectiveDiet = diet === "veg" ? "veg" : "eggetarian";
        } else if (profile.diet === "nonveg") {
          effectiveDiet = "nonveg";
        }

        const allergens = [
          ...new Set([
            ...profile.allergens,
            ...(excludeAllergens ?? [])
          ].map((item) => item.trim().toLowerCase()).filter(Boolean))
        ];

        const params = new URLSearchParams();

        if (effectiveDiet) {
          params.set("diet", effectiveDiet);
        }

        if (effectiveJain) {
          params.set("jain", "true");
        }

        if (maxPrice !== undefined) {
          params.set("maxPrice", String(maxPrice));
        }

        if (maxSpice !== undefined) {
          params.set("maxSpice", String(maxSpice));
        }

        if (allergens.length > 0) {
          params.set("excludeAllergens", allergens.join(","));
        }

        const result = await apiRequest(
          `/api/restaurants/${encodeURIComponent(restaurant_id)}/menu?${params.toString()}`,
          token
        );

        return success({
          enforced_profile: {
            diet: profile.diet,
            allergens,
            city: profile.city
          },
          ...result
        });
      } catch (error) {
        return failure(error);
      }
    }
  );

  // 4. Add to cart.
  server.registerTool(
    "add_to_cart",
    {
      description: "Add a dish to the authenticated user's cart.",
      inputSchema: {
        dish_id: z.string(),
        quantity: z.number().int().min(1).max(20)
      }
    },
    async ({ dish_id, quantity }) => {
      try {
        const result = await apiRequest(
          "/api/cart/items",
          token,
          "POST",
          { dish_id, quantity }
        );

        return success(result);
      } catch (error) {
        return failure(error);
      }
    }
  );

  // 5. View cart.
  server.registerTool(
    "view_cart",
    {
      description: "View the authenticated user's cart.",
      inputSchema: {}
    },
    async () => {
      try {
        return success(
          await apiRequest("/api/cart", token)
        );
      } catch (error) {
        return failure(error);
      }
    }
  );

  // 6. Preview order.
  server.registerTool(
    "preview_order",
    {
      description:
        "Preview the cart and generate a confirmation ID before placing an order. The user must explicitly approve the preview before placing the order.",
      inputSchema: {}
    },
    async () => {
      try {
        const result = await apiRequest(
          "/api/cart/orders/preview",
          token,
          "POST",
          {}
        );

        return success(result);
      } catch (error) {
        return failure(error);
      }
    }
  );

  // 7. Place order.
  server.registerTool(
    "place_order",
    {
      description:
        "Place an order using a valid confirmation ID. Only call after explicit user approval of the order preview. Orders above ₹2,000 require additional explicit confirmation.",
      inputSchema: {
        confirmation_id: z.string(),
        confirm_over_2000: z.boolean().default(false)
      }
    },
    async ({ confirmation_id, confirm_over_2000 }) => {
      try {
        const result = await apiRequest(
          "/api/cart/orders/place",
          token,
          "POST",
          {
            confirmation_id,
            confirm_over_2000
          }
        );

        return success(result);
      } catch (error) {
        return failure(error);
      }
    }
  );

  // 8. Track order.
  server.registerTool(
    "track_order",
    {
      description: "Track an order belonging to the authenticated user.",
      inputSchema: {
        order_id: z.string()
      }
    },
    async ({ order_id }) => {
      try {
        const result = await apiRequest(
          `/api/cart/orders/${encodeURIComponent(order_id)}`,
          token
        );

        return success(result);
      } catch (error) {
        return failure(error);
      }
    }
  );

  // 9. Cancel order.
  server.registerTool(
    "cancel_order",
    {
      description:
        "Cancel an eligible order belonging to the authenticated user.",
      inputSchema: {
        order_id: z.string()
      }
    },
    async ({ order_id }) => {
      try {
        const result = await apiRequest(
          `/api/cart/orders/${encodeURIComponent(order_id)}/cancel`,
          token,
          "POST",
          {}
        );

        return success(result);
      } catch (error) {
        return failure(error);
      }
    }
  );

  return server;
}

// MCP Streamable HTTP endpoint.
app.all("/mcp", async (req, res) => {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Missing or invalid bearer token."
    });
  }

  const token = authorization.slice("Bearer ".length).trim();

  if (!token) {
    return res.status(401).json({
      error: "Bearer token is empty."
    });
  }

  try {
    await getUserProfile(token);
  } catch {
    return res.status(401).json({
      error: "Invalid token or unavailable user profile."
    });
  }

  const server = createMcpServer(token);

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("MCP request failed:", error);

    if (!res.headersSent) {
      res.status(500).json({
        error: "MCP server request failed."
      });
    }
  } finally {
    await transport.close();
    await server.close();
  }
});

app.listen(PORT, () => {
  console.log(
    `Twiggy Genie MCP server running at http://localhost:${PORT}/mcp`
  );
  console.log(`Commerce API: ${API_BASE}`);
});
