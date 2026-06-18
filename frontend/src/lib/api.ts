import type { SessionSettings } from "../types";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3001";

export async function createRealtimeSession(settings: SessionSettings) {
  const response = await fetch(`${API_BASE_URL}/api/realtime/session`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(settings),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || "Failed to create a realtime session.");
  }

  const data = await response.json();

  if (!data.clientSecret) {
    throw new Error("Realtime client secret was not returned.");
  }

  return data as {
    sessionId: string | null;
    clientSecret: string;
    expiresAt: string | null;
  };
}
