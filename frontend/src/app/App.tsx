import { useMemo, useRef, useState } from "react";
import { RealtimeSessionManager } from "../lib/realtimeSession";
import type {
  AppStatus,
  ConversationMessage,
  RealtimeServerEvent,
  SessionSettings,
  SessionSummary,
  UsageSummary,
} from "../types";

const defaultSettings: SessionSettings = {
  instructions: "You are a helpful assistant. Keep your answers clear and concise.",
  voice: "marin",
  model: "gpt-realtime-2",
  transcriptModel: "gpt-4o-transcribe",
  turnDetectionMode: "normal",
  threshold: 0.5,
  prefixPaddingMs: 300,
  silenceDurationMs: 500,
  idleTimeoutEnabled: false,
  idleTimeoutMs: 6000,
  noiseReduction: "far_field",
  maxResponseOutputTokens: null,
};

const emptyUsage: UsageSummary = {
  input_tokens: 0,
  input_token_details: {
    text_tokens: 0,
    audio_tokens: 0,
    cached_tokens: 0,
    cached_tokens_details: {
      text_tokens: 0,
      audio_tokens: 0,
    },
  },
  output_tokens: 0,
  output_token_details: {
    text_tokens: 0,
    audio_tokens: 0,
  },
  total_tokens: 0,
};

function mergeUsage(current: UsageSummary, incoming?: Partial<UsageSummary>) {
  if (!incoming) {
    return current;
  }

  return {
    input_tokens: current.input_tokens + (incoming.input_tokens ?? 0),
    input_token_details: {
      text_tokens:
        current.input_token_details.text_tokens + (incoming.input_token_details?.text_tokens ?? 0),
      audio_tokens:
        current.input_token_details.audio_tokens + (incoming.input_token_details?.audio_tokens ?? 0),
      cached_tokens:
        current.input_token_details.cached_tokens +
        (incoming.input_token_details?.cached_tokens ?? 0),
      cached_tokens_details: {
        text_tokens:
          current.input_token_details.cached_tokens_details.text_tokens +
          (incoming.input_token_details?.cached_tokens_details?.text_tokens ?? 0),
        audio_tokens:
          current.input_token_details.cached_tokens_details.audio_tokens +
          (incoming.input_token_details?.cached_tokens_details?.audio_tokens ?? 0),
      },
    },
    output_tokens: current.output_tokens + (incoming.output_tokens ?? 0),
    output_token_details: {
      text_tokens:
        current.output_token_details.text_tokens + (incoming.output_token_details?.text_tokens ?? 0),
      audio_tokens:
        current.output_token_details.audio_tokens + (incoming.output_token_details?.audio_tokens ?? 0),
    },
    total_tokens: current.total_tokens + (incoming.total_tokens ?? 0),
  };
}

function formatDateTime(value: string | null) {
  if (!value) {
    return "--";
  }

  return new Date(value).toLocaleString("ja-JP");
}

function formatSeconds(value: number) {
  return `${value.toFixed(1)} sec`;
}

export function App() {
  const managerRef = useRef<RealtimeSessionManager | null>(null);
  const assistantDraftRef = useRef("");
  const usageRef = useRef<UsageSummary>(emptyUsage);
  const startedAtRef = useRef<string | null>(null);
  const [settings, setSettings] = useState(defaultSettings);
  const [status, setStatus] = useState<AppStatus>("idle");
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [assistantDraft, setAssistantDraft] = useState("");
  const [usage, setUsage] = useState<UsageSummary>(emptyUsage);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [endedAt, setEndedAt] = useState<string | null>(null);

  const sessionLabel = useMemo(() => {
    if (status === "active") {
      return "Session live";
    }
    if (status === "starting") {
      return "Connecting";
    }
    if (status === "stopping") {
      return "Finishing";
    }
    if (status === "error") {
      return "Error";
    }
    return "Idle";
  }, [status]);

  const applyServerEvent = (event: RealtimeServerEvent) => {
    if (event.type === "conversation.item.input_audio_transcription.completed" && event.transcript) {
      setMessages((current) => [
        ...current,
        {
          id: event.item_id || `${Date.now()}-user`,
          role: "user",
          text: event.transcript || "",
        },
      ]);
      return;
    }

    if (
      event.type === "response.audio_transcript.delta" ||
      event.type === "response.text.delta" ||
      event.type === "response.output_text.delta"
    ) {
      const fragment = event.delta || event.text || "";
      if (!fragment) {
        return;
      }
      setAssistantDraft((current) => {
        const next = current + fragment;
        assistantDraftRef.current = next;
        return next;
      });
      return;
    }

    if (
      event.type === "response.audio_transcript.done" ||
      event.type === "response.text.done" ||
      event.type === "response.output_text.done"
    ) {
      const finalText = event.transcript || event.text || assistantDraftRef.current;
      if (!finalText) {
        return;
      }
      setMessages((current) => [
        ...current,
        {
          id: event.item_id || event.response_id || `${Date.now()}-assistant`,
          role: "assistant",
          text: finalText,
        },
      ]);
      assistantDraftRef.current = "";
      setAssistantDraft("");
      return;
    }

    if (event.type === "response.done") {
      setUsage((current) => {
        const next = mergeUsage(current, event.response?.usage);
        usageRef.current = next;
        return next;
      });

      if (assistantDraftRef.current.trim()) {
        setMessages((current) => [
          ...current,
          {
            id: event.response?.id || `${Date.now()}-assistant`,
            role: "assistant",
            text: assistantDraftRef.current,
          },
        ]);
        assistantDraftRef.current = "";
        setAssistantDraft("");
      }
    }
  };

  const handleStartSession = async () => {
    setErrorMessage(null);
    setSummary(null);
    setEndedAt(null);
    setStatus("starting");
    setMessages([]);
    assistantDraftRef.current = "";
    setAssistantDraft("");
    usageRef.current = emptyUsage;
    setUsage(emptyUsage);

    const manager = new RealtimeSessionManager({
      onEvent: applyServerEvent,
      onError: (message) => {
        setErrorMessage(message);
        setStatus("error");
      },
    });

    managerRef.current = manager;

    try {
      await manager.start(settings);
      const now = new Date().toISOString();
      startedAtRef.current = now;
      setStartedAt(now);
      setStatus("active");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to start session.";
      setErrorMessage(message);
      manager.stop();
      managerRef.current = null;
      setStatus("error");
    }
  };

  const handleStopSession = () => {
    if (!managerRef.current) {
      return;
    }

    setStatus("stopping");
    const ended = new Date().toISOString();
    const durations = managerRef.current.stop();
    managerRef.current = null;
    setEndedAt(ended);
    setSummary({
      startedAt: startedAtRef.current,
      endedAt: ended,
      userSpeechSeconds: durations.userSpeechSeconds,
      assistantSpeechSeconds: durations.assistantSpeechSeconds,
      usage: usageRef.current,
    });
    setStatus("stopped");
  };

  const updateSetting = <K extends keyof SessionSettings>(key: K, value: SessionSettings[K]) => {
    setSettings((current) => ({
      ...current,
      [key]: value,
    }));
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar__title-group">
          <button className="topbar__back-button" type="button" aria-label="Back">
            ‹
          </button>
          <div>
            <h1>New audio prompt</h1>
            <p className="draft-chip">Draft</p>
          </div>
        </div>
        <div className="topbar__actions">
          <button className="ghost-chip" type="button">
            Logs
          </button>
          <button className="solid-chip" type="button">
            Code
          </button>
        </div>
      </header>

      <main className="workspace">
        <section className="conversation-panel">
          <div className="conversation-scroll">
            {messages.length === 0 && !assistantDraft ? (
              <div className="conversation-placeholder">
                <div className="conversation-placeholder__icon">⋮</div>
                <p>Conversation will appear here</p>
              </div>
            ) : (
              <div className="conversation-thread">
                {messages.map((message) => (
                  <article
                    key={message.id}
                    className={`message-bubble message-bubble--${message.role}`}
                  >
                    <span className="message-bubble__role">
                      {message.role === "user" ? "User" : "Assistant"}
                    </span>
                    <p>{message.text}</p>
                  </article>
                ))}
                {assistantDraft ? (
                  <article className="message-bubble message-bubble--assistant">
                    <span className="message-bubble__role">Assistant</span>
                    <p>{assistantDraft}</p>
                  </article>
                ) : null}
              </div>
            )}
          </div>

          <div className="session-dock">
            <button
              className="session-dock__primary"
              type="button"
              onClick={status === "active" ? handleStopSession : handleStartSession}
              disabled={status === "starting" || status === "stopping"}
            >
              {status === "active" ? "Stop session" : "Start session"}
            </button>
            <div className="session-dock__meta">
              <span className={`status-pill status-pill--${status}`}>{sessionLabel}</span>
              <span>MIC</span>
              <span>WEB CAM</span>
            </div>
          </div>
        </section>

        <aside className="sidebar">
          {summary ? (
            <section className="sidebar-section">
              <div className="sidebar-section__header">
                <h2>Session summary</h2>
              </div>
              <div className="summary-grid">
                <div className="summary-row">
                  <span>Started</span>
                  <strong>{formatDateTime(summary.startedAt)}</strong>
                </div>
                <div className="summary-row">
                  <span>Ended</span>
                  <strong>{formatDateTime(summary.endedAt)}</strong>
                </div>
                <div className="summary-row">
                  <span>User speech</span>
                  <strong>{formatSeconds(summary.userSpeechSeconds)}</strong>
                </div>
                <div className="summary-row">
                  <span>Assistant speech</span>
                  <strong>{formatSeconds(summary.assistantSpeechSeconds)}</strong>
                </div>
                <div className="summary-row">
                  <span>Total tokens</span>
                  <strong>{summary.usage.total_tokens}</strong>
                </div>
                <div className="summary-row">
                  <span>Input tokens</span>
                  <strong>{summary.usage.input_tokens}</strong>
                </div>
                <div className="summary-row">
                  <span>Input text tokens</span>
                  <strong>{summary.usage.input_token_details.text_tokens}</strong>
                </div>
                <div className="summary-row">
                  <span>Input audio tokens</span>
                  <strong>{summary.usage.input_token_details.audio_tokens}</strong>
                </div>
                <div className="summary-row">
                  <span>Cached tokens</span>
                  <strong>{summary.usage.input_token_details.cached_tokens}</strong>
                </div>
                <div className="summary-row">
                  <span>Cached text tokens</span>
                  <strong>{summary.usage.input_token_details.cached_tokens_details.text_tokens}</strong>
                </div>
                <div className="summary-row">
                  <span>Cached audio tokens</span>
                  <strong>
                    {summary.usage.input_token_details.cached_tokens_details.audio_tokens}
                  </strong>
                </div>
                <div className="summary-row">
                  <span>Output tokens</span>
                  <strong>{summary.usage.output_tokens}</strong>
                </div>
                <div className="summary-row">
                  <span>Output text tokens</span>
                  <strong>{summary.usage.output_token_details.text_tokens}</strong>
                </div>
                <div className="summary-row">
                  <span>Output audio tokens</span>
                  <strong>{summary.usage.output_token_details.audio_tokens}</strong>
                </div>
              </div>
            </section>
          ) : null}

          <section className="sidebar-section">
            <div className="sidebar-section__header">
              <h2>System instructions</h2>
            </div>
            <textarea
              value={settings.instructions}
              onChange={(event) => updateSetting("instructions", event.target.value)}
              rows={5}
            />
          </section>

          <section className="sidebar-section">
            <div className="sidebar-section__header">
              <h2>Voice</h2>
            </div>
            <select value={settings.voice} onChange={(event) => updateSetting("voice", event.target.value)}>
              <option value="marin">Marin</option>
              <option value="cedar">Cedar</option>
              <option value="alloy">Alloy</option>
            </select>
          </section>

          <section className="sidebar-section">
            <div className="sidebar-section__header">
              <h2>Automatic turn detection</h2>
            </div>
            <div className="segmented-control">
              {[
                ["normal", "Normal"],
                ["semantic", "Semantic"],
                ["disabled", "Disabled"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={settings.turnDetectionMode === value ? "is-active" : ""}
                  onClick={() =>
                    updateSetting("turnDetectionMode", value as SessionSettings["turnDetectionMode"])
                  }
                >
                  {label}
                </button>
              ))}
            </div>

            <label className="range-field">
              <span>
                Threshold <strong>{settings.threshold.toFixed(2)}</strong>
              </span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={settings.threshold}
                onChange={(event) => updateSetting("threshold", Number(event.target.value))}
              />
            </label>

            <label className="range-field">
              <span>
                Prefix padding <strong>{settings.prefixPaddingMs} ms</strong>
              </span>
              <input
                type="range"
                min="0"
                max="1000"
                step="10"
                value={settings.prefixPaddingMs}
                onChange={(event) => updateSetting("prefixPaddingMs", Number(event.target.value))}
              />
            </label>

            <label className="range-field">
              <span>
                Silence duration <strong>{settings.silenceDurationMs} ms</strong>
              </span>
              <input
                type="range"
                min="100"
                max="1500"
                step="10"
                value={settings.silenceDurationMs}
                onChange={(event) => updateSetting("silenceDurationMs", Number(event.target.value))}
              />
            </label>

            <label className="toggle-field">
              <span>Idle timeout</span>
              <input
                type="checkbox"
                checked={settings.idleTimeoutEnabled}
                onChange={(event) => updateSetting("idleTimeoutEnabled", event.target.checked)}
              />
            </label>
          </section>

          <section className="sidebar-section">
            <div className="sidebar-section__header">
              <h2>Functions</h2>
            </div>
            <button className="wide-secondary" type="button" disabled>
              + Add
            </button>
          </section>

          <section className="sidebar-section">
            <div className="sidebar-section__header">
              <h2>MCP servers</h2>
            </div>
            <button className="wide-secondary" type="button" disabled>
              + Add
            </button>
          </section>

          <section className="sidebar-section">
            <div className="sidebar-section__header">
              <h2>Model</h2>
            </div>
            <select value={settings.model} onChange={(event) => updateSetting("model", event.target.value)}>
              <option value="gpt-realtime-2">gpt-realtime-2</option>
            </select>
          </section>

          <section className="sidebar-section">
            <div className="sidebar-section__header">
              <h2>User transcript model</h2>
            </div>
            <select
              value={settings.transcriptModel}
              onChange={(event) => updateSetting("transcriptModel", event.target.value)}
            >
              <option value="gpt-4o-transcribe">gpt-4o-transcribe</option>
              <option value="whisper-1">whisper-1</option>
            </select>
          </section>

          <section className="sidebar-section">
            <div className="sidebar-section__header">
              <h2>Noise reduction</h2>
            </div>
            <select
              value={settings.noiseReduction}
              onChange={(event) =>
                updateSetting("noiseReduction", event.target.value as SessionSettings["noiseReduction"])
              }
            >
              <option value="far_field">Far field</option>
              <option value="near_field">Near field</option>
              <option value="null">Off</option>
            </select>
          </section>

          <section className="sidebar-section">
            <div className="sidebar-section__header">
              <h2>Model configuration</h2>
            </div>
            <div className="segmented-control segmented-control--wide">
              <button
                type="button"
                className={settings.maxResponseOutputTokens !== null ? "is-active" : ""}
                onClick={() => updateSetting("maxResponseOutputTokens", 1024)}
              >
                Custom
              </button>
              <button
                type="button"
                className={settings.maxResponseOutputTokens === null ? "is-active" : ""}
                onClick={() => updateSetting("maxResponseOutputTokens", null)}
              >
                Unlimited
              </button>
            </div>
          </section>

          <section className="sidebar-section sidebar-section--compact">
            <div className="summary-row">
              <span>Connected</span>
              <strong>{sessionLabel}</strong>
            </div>
            <div className="summary-row">
              <span>Started</span>
              <strong>{formatDateTime(startedAt)}</strong>
            </div>
            <div className="summary-row">
              <span>Ended</span>
              <strong>{formatDateTime(endedAt)}</strong>
            </div>
            {errorMessage ? <p className="error-text">{errorMessage}</p> : null}
          </section>
        </aside>
      </main>
    </div>
  );
}
