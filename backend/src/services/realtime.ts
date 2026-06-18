import type { OpenAIClientSecretResponse, SessionConfigRequest } from "../types/openai.js";

const OPENAI_REALTIME_CLIENT_SECRETS_URL = "https://api.openai.com/v1/realtime/client_secrets";

function buildTurnDetection(config: SessionConfigRequest) {
  if (config.turnDetectionMode === "disabled") {
    return null;
  }

  const base =
    config.turnDetectionMode === "semantic"
      ? {
          type: "semantic_vad",
          create_response: true,
          interrupt_response: true,
        }
      : {
          type: "server_vad",
          threshold: config.threshold,
          prefix_padding_ms: config.prefixPaddingMs,
          silence_duration_ms: config.silenceDurationMs,
          create_response: true,
          interrupt_response: true,
        };

  if (!config.idleTimeoutEnabled) {
    return base;
  }

  return {
    ...base,
    idle_timeout_ms: config.idleTimeoutMs,
  };
}

function buildSessionPayload(config: SessionConfigRequest) {
  const turnDetection = buildTurnDetection(config);

  return {
    session: {
      type: "realtime",
      model: config.model,
      instructions: config.instructions,
      output_modalities: ["audio"],
      audio: {
        input: {
          noise_reduction:
            config.noiseReduction === "null" ? null : { type: config.noiseReduction },
          transcription: config.transcriptModel ? { model: config.transcriptModel } : undefined,
          turn_detection: turnDetection,
        },
        output: {
          voice: config.voice,
        },
      },
      max_response_output_tokens: config.maxResponseOutputTokens ?? undefined,
    },
  };
}

export async function createRealtimeClientSecret(
  config: SessionConfigRequest,
  apiKey: string,
  safetyIdentifier?: string,
): Promise<OpenAIClientSecretResponse> {
  const response = await fetch(OPENAI_REALTIME_CLIENT_SECRETS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(safetyIdentifier ? { "OpenAI-Safety-Identifier": safetyIdentifier } : {}),
    },
    body: JSON.stringify(buildSessionPayload(config)),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`OpenAI client secret request failed (${response.status}): ${message}`);
  }

  return (await response.json()) as OpenAIClientSecretResponse;
}
