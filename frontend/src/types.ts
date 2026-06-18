export type TurnDetectionMode = "normal" | "semantic" | "disabled";
export type AppStatus = "idle" | "starting" | "active" | "stopping" | "stopped" | "error";

export type SessionSettings = {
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
  maxResponseOutputTokens: number | null;
};

export type UsageSummary = {
  input_tokens: number;
  input_token_details: {
    text_tokens: number;
    audio_tokens: number;
    cached_tokens: number;
    cached_tokens_details: {
      text_tokens: number;
      audio_tokens: number;
    };
  };
  output_tokens: number;
  output_token_details: {
    text_tokens: number;
    audio_tokens: number;
  };
  total_tokens: number;
};

export type SessionSummary = {
  startedAt: string | null;
  endedAt: string | null;
  userSpeechSeconds: number;
  assistantSpeechSeconds: number;
  usage: UsageSummary;
};

export type ConversationMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
};

export type RealtimeServerEvent = {
  type: string;
  event_id?: string;
  response?: {
    id?: string;
    usage?: Partial<UsageSummary>;
  };
  item_id?: string;
  response_id?: string;
  output_index?: number;
  content_index?: number;
  transcript?: string;
  text?: string;
  delta?: string;
};
