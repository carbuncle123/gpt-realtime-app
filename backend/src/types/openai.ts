export type TurnDetectionMode = "normal" | "semantic" | "disabled";

export type SessionConfigRequest = {
  instructions: string;
  voice: string;
  model: string;
  transcriptModel: string;
  turnDetectionMode: TurnDetectionMode;
  threshold: number;
  prefixPaddingMs: number;
  silenceDurationMs: number;
  idleTimeoutEnabled: boolean;
  idleTimeoutMs: number;
  noiseReduction: "near_field" | "far_field" | "null";
  maxResponseOutputTokens?: number | null;
};

export type OpenAIClientSecretResponse = {
  id?: string;
  client_secret?: {
    value?: string;
    expires_at?: number;
  };
  value?: string;
  expires_at?: number;
};
