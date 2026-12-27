import { Router, Request, Response, NextFunction } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";

const router = Router();

const profileSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).optional(),
  city: z.string().trim().min(1).optional(),
  budget: z.number().positive().optional()
});

export type UserProfile = z.infer<typeof profileSchema>;

export interface User {
  id: string;
  profile: UserProfile;
  token: string;
}

const users = new Map<string, User>();
const tokens = new Map<string, string>();

export function getUserFromToken(token: string): User | undefined {
  const userId = tokens.get(token);

  if (!userId) return undefined;

  return users.get(userId);
}

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Missing or invalid bearer token"
    });
  }

  const token = authorization.slice("Bearer ".length).trim();
  const user = getUserFromToken(token);

  if (!user) {
    return res.status(401).json({
      error: "Invalid or expired token"
    });
  }

  res.locals.user = user;
  next();
}

// GET /api/eval/profile
router.get("/profile", requireAuth, (req, res) => {
  const user = res.locals.user as User;

  return res.json({
    user_id: user.id,
    profile: user.profile,
    missing_fields: getMissingFields(user.profile)
  });
});

// PATCH /api/eval/profile
// Update preferences during conversation.
router.patch("/profile", requireAuth, (req, res) => {
  const user = res.locals.user as User;

  const result = profileSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: "Invalid profile information",
      details: result.error.issues
    });
  }

  user.profile = {
    ...user.profile,
    ...result.data
  };

  return res.json({
    message: "Profile updated successfully",
    profile: user.profile,
    missing_fields: getMissingFields(user.profile)
  });
});

function getMissingFields(profile: UserProfile): string[] {
  const missing: string[] = [];

  if (!profile.city) missing.push("city");
  if (!profile.diet) missing.push("diet");
  if (profile.allergens === undefined) missing.push("allergens");
  if (!profile.budget) missing.push("budget");

  return missing;
}

// POST /api/eval/token
// Create a user even when no preferences are provided.
router.post("/token", (req: Request, res: Response) => {
  const submittedProfile = req.body?.profile ?? {};

  const result = profileSchema.safeParse(submittedProfile);

  if (!result.success) {
    return res.status(400).json({
      error: "Invalid user profile",
      details: result.error.issues
    });
  }

  const userId = randomUUID();
  const token = randomUUID();

  const user: User = {
    id: userId,
    profile: result.data,
    token
  };

  users.set(userId, user);
  tokens.set(token, userId);

  return res.status(201).json({
    user_id: userId,
    token,
    token_type: "Bearer",
    profile: user.profile,
    missing_fields: getMissingFields(user.profile)
  });
});

export default router;