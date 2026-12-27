
import { Router } from "express";
import { runAgent } from "./agent";
import { getMetrics } from "./metrics";

const router = Router();

router.post("/chat", async (req, res) => {
  try {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
    const { message, conversationId } = req.body;

    if (!token) {
      return res.status(401).json({
        error: "Authorization token is required."
      });
    }

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "A valid message is required."
      });
    }

    if (!conversationId || typeof conversationId !== "string") {
      return res.status(400).json({
        error: "Conversation ID is required."
      });
    }

    const reply = await runAgent(
      message.trim(),
      token,
      conversationId
    );

    const metrics = getMetrics(conversationId);

    return res.status(200).json({
      success: true,
      reply,
      conversationId,
      metrics
    });
  } catch (error) {
    console.error("Agent API error:", error);

    return res.status(500).json({
      success: false,
      error: "Twiggy Genie could not process your message."
    });
  }
});

export default router;
