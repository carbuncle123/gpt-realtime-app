import { Router } from "express";
import { createRealtimeClientSecret } from "../services/realtime.js";
import type { SessionConfigRequest } from "../types/openai.js";

function normalizeConfig(input: Partial<SessionConfigRequest>): SessionConfigRequest {
  return {
    instructions: input.instructions?.trim() || "You are a helpful voice assistant.",
    voice: input.voice || "marin",
    model: input.model || "gpt-realtime-2",
    transcriptModel: input.transcriptModel || "gpt-4o-transcribe",
    turnDetectionMode: input.turnDetectionMode || "normal",
    threshold: typeof input.threshold === "number" ? input.threshold : 0.5,
    prefixPaddingMs: typeof input.prefixPaddingMs === "number" ? input.prefixPaddingMs : 300,
    silenceDurationMs: typeof input.silenceDurationMs === "number" ? input.silenceDurationMs : 500,
    idleTimeoutEnabled: Boolean(input.idleTimeoutEnabled),
    idleTimeoutMs: typeof input.idleTimeoutMs === "number" ? input.idleTimeoutMs : 6000,
    noiseReduction: input.noiseReduction || "far_field",
    maxResponseOutputTokens:
      typeof input.maxResponseOutputTokens === "number" ? input.maxResponseOutputTokens : null,
  };
}

export function createRealtimeRouter() {
  const router = Router();

  router.post("/session", async (req, res) => {
    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
      res.status(500).json({ error: "OPENAI_API_KEY is not configured." });
      return;
    }

    try {
      const config = normalizeConfig((req.body ?? {}) as Partial<SessionConfigRequest>);
      const data = await createRealtimeClientSecret(
        config,
        apiKey,
        process.env.OPENAI_SAFETY_IDENTIFIER,
      );

      res.json({
        sessionId: data.id ?? null,
        clientSecret: data.client_secret?.value ?? data.value ?? null,
        expiresAt:
          data.client_secret?.expires_at != null
            ? new Date(data.client_secret.expires_at * 1000).toISOString()
            : data.expires_at != null
              ? new Date(data.expires_at * 1000).toISOString()
              : null,
        raw: data,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown OpenAI error";
      res.status(500).json({ error: message });
    }
  });

  return router;
}
