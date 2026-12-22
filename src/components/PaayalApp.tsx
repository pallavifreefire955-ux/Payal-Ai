"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUp,
  Brain,
  Calendar,
  Mic,
  Square,
  TrendingUp,
  Video,
} from "lucide-react";
import { useSoundFx } from "@/hooks/useSoundFx";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { useVoicePlayer } from "@/hooks/useVoicePlayer";
import type {
  AssistantState,
  ChatMessage,
  IntegrationStatus,
  MemoryCategory,
  MemoryFact,
  ToolCallRecord,
  UserConfig,
} from "@/lib/types";
import { ConversationDrawer } from "./ConversationDrawer";
import { MemoryDrawer } from "./MemoryDrawer";
import { PaayalCore } from "./PaayalCore";
import { ToolsDrawer } from "./ToolsDrawer";
import { TopBar, type ActiveDrawer } from "./TopBar";

const CHAT_STORAGE_KEY = "paayal:chat-history:v1";
const MEMORY_MIRROR_KEY = "paayal:memory-mirror:v1";

const DEFAULT_CONFIG: UserConfig = {
  userName: "",
  youtubeChannel: "",
  calendarId: "primary",
  timezone: "Asia/Kolkata",
  voiceIdOverride: "",
  autoSpeak: true,
  wakePhrase: "Hey Paayal",
};

const QUICK_PROMPTS = [
  "My YouTube channel stats",
  "Suggest 3 upload ideas",
  "Upcoming meetings",
  "NVDA stock analysis",
];

function createId(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function toolLabel(name: string): string {
  switch (name) {
    case "get_youtube_channel_stats":
      return "YouTube Stats";
    case "get_youtube_latest_comments":
      return "YT Comments";
    case "suggest_youtube_upload_ideas":
      return "Upload Ideas";
    case "list_calendar_events":
      return "Calendar";
    case "create_calendar_event":
      return "Book Meeting";
    case "get_stock_quote":
      return "Stock Quote";
    case "remember_fact":
      return "Memory Saved";
    case "forget_fact":
      return "Memory Removed";
    case "list_memories":
      return "Memories";
    default:
      return name;
  }
}

export function PaayalApp() {
  const [config, setConfig] = useState<UserConfig>(DEFAULT_CONFIG);
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [memories, setMemories] = useState<MemoryFact[]>([]);
  const [memoryBackend, setMemoryBackend] = useState<"file" | "upstash" | "ephemeral-tmp">("file");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [wakeEnabled, setWakeEnabled] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>("none");

  const messagesRef = useRef<ChatMessage[]>([]);
  const memoriesRef = useRef<MemoryFact[]>([]);
  const configRef = useRef<UserConfig>(config);
  const spaceHeldRef = useRef(false);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    memoriesRef.current = memories;
  }, [memories]);
  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const { playWake, playSend, playError } = useSoundFx();
  const voice = useVoicePlayer();

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/status", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as IntegrationStatus;
        setStatus(data);
      }
    } catch {
      // non-fatal
    }
  }, []);

  // Hydrate config, memories, status, and saved chat history on mount
  useEffect(() => {
    let active = true;
    (async () => {
      let mirrorMem: MemoryFact[] = [];
      let cachedChat: ChatMessage[] = [];
      try {
        const rawChat = localStorage.getItem(CHAT_STORAGE_KEY);
        if (rawChat) {
          const parsed = JSON.parse(rawChat) as ChatMessage[];
          if (Array.isArray(parsed)) cachedChat = parsed.slice(-40);
        }
        const rawMem = localStorage.getItem(MEMORY_MIRROR_KEY);
        if (rawMem) {
          const parsed = JSON.parse(rawMem) as MemoryFact[];
          if (Array.isArray(parsed)) mirrorMem = parsed;
        }
      } catch {
        // ignore storage errors
      }

      try {
        const [cfgRes, memRes] = await Promise.all([
          fetch("/api/config", { cache: "no-store" }),
          fetch("/api/memory", { cache: "no-store" }),
        ]);
        if (!active) return;
        if (cachedChat.length > 0) setMessages(cachedChat);
        if (cfgRes.ok) {
          const j = (await cfgRes.json()) as { config: UserConfig };
          setConfig(j.config);
        }
        if (memRes.ok) {
          const j = (await memRes.json()) as {
            memories: MemoryFact[];
            backend: "file" | "upstash" | "ephemeral-tmp";
          };
          setMemoryBackend(j.backend);
          if (j.memories.length > 0 || j.backend !== "ephemeral-tmp") {
            setMemories(j.memories);
            try {
              localStorage.setItem(MEMORY_MIRROR_KEY, JSON.stringify(j.memories));
            } catch {
              // ignore
            }
          } else if (mirrorMem.length > 0) {
            setMemories(mirrorMem);
          }
        } else if (mirrorMem.length > 0) {
          setMemories(mirrorMem);
        }
      } catch {
        if (!active) return;
        if (cachedChat.length > 0) setMessages(cachedChat);
        if (mirrorMem.length > 0) setMemories(mirrorMem);
      }
      if (active) fetchStatus();
    })();
    return () => {
      active = false;
    };
  }, [fetchStatus]);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore
    }
  }, [messages]);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isThinking) return;

      voice.stop();
      setLastError(null);
      setInputText("");
      playSend();

      const userMsg: ChatMessage = {
        id: createId(),
        role: "user",
        content: text,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsThinking(true);

      try {
        const history = messagesRef.current.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        }));

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history,
            clientMemories: memoriesRef.current,
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          spokenText?: string;
          toolCalls?: ToolCallRecord[];
          modelUsed?: string;
          memoriesUpdated?: number;
          memories?: MemoryFact[];
          error?: string;
        };

        if (!res.ok || data.error) {
          const errMsg = data.error || `Request failed (HTTP ${res.status})`;
          setLastError(errMsg);
          playError();
          setMessages((prev) => [
            ...prev,
            {
              id: createId(),
              role: "assistant",
              content: errMsg,
              timestamp: new Date().toISOString(),
              error: true,
            },
          ]);
          return;
        }

        const assistantMsg: ChatMessage = {
          id: createId(),
          role: "assistant",
          content: data.reply || "Done.",
          spokenText: data.spokenText,
          timestamp: new Date().toISOString(),
          toolCalls: data.toolCalls,
          model: data.modelUsed,
          memoriesUpdated: data.memoriesUpdated,
        };
        setMessages((prev) => [...prev, assistantMsg]);

        if (Array.isArray(data.memories)) {
          setMemories(data.memories);
          try {
            localStorage.setItem(MEMORY_MIRROR_KEY, JSON.stringify(data.memories));
          } catch {
            // ignore
          }
          if ((data.memoriesUpdated || 0) > 0) fetchStatus();
        }

        if (configRef.current.autoSpeak) {
          await voice.speak(
            data.spokenText || data.reply || "",
            configRef.current.voiceIdOverride || undefined
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Network error contacting Paayal.";
        setLastError(msg);
        playError();
        setMessages((prev) => [
          ...prev,
          {
            id: createId(),
            role: "assistant",
            content: msg,
            timestamp: new Date().toISOString(),
            error: true,
          },
        ]);
      } finally {
        setIsThinking(false);
      }
    },
    [fetchStatus, isThinking, playError, playSend, voice]
  );

  const speech = useSpeechRecognition({
    wakePhrase: config.wakePhrase,
    wakeEnabled,
    suspended: isThinking || voice.isSpeaking,
    onWakeDetected: (inlineCommand) => {
      playWake();
      if (inlineCommand) {
        sendMessage(inlineCommand);
      }
    },
    onCommandComplete: (transcript) => {
      sendMessage(transcript);
    },
  });

  const assistantState: AssistantState = useMemo(() => {
    if (isThinking) return "thinking";
    if (voice.isSpeaking) return "speaking";
    if (speech.isCapturingCommand) return "listening";
    if (lastError) return "error";
    if (wakeEnabled && speech.isWakeActive) return "wake-listening";
    return "idle";
  }, [isThinking, voice.isSpeaking, speech.isCapturingCommand, speech.isWakeActive, wakeEnabled, lastError]);

  const handleCoreActivate = useCallback(() => {
    if (voice.isSpeaking) {
      voice.stop();
      return;
    }
    if (isThinking) return;
    if (speech.isCapturingCommand) {
      speech.stopPushToTalk();
      return;
    }
    playWake();
    speech.startPushToTalk();
  }, [isThinking, playWake, speech, voice]);

  // Spacebar push-to-talk shortcut (ignored when typing inside inputs/drawers)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (voice.isSpeaking) voice.stop();
        else if (speech.isCapturingCommand) speech.cancelListening();
        else if (activeDrawer !== "none") setActiveDrawer("none");
        return;
      }

      if (e.code === "Space" && !isEditable && activeDrawer === "none" && !e.repeat) {
        e.preventDefault();
        if (voice.isSpeaking) {
          voice.stop();
          return;
        }
        if (!isThinking && speech.supported) {
          spaceHeldRef.current = true;
          playWake();
          speech.startPushToTalk();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" && spaceHeldRef.current) {
        e.preventDefault();
        spaceHeldRef.current = false;
        speech.stopPushToTalk();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [activeDrawer, isThinking, playWake, speech, voice]);

  const handleSaveConfig = async (patch: Partial<UserConfig>) => {
    const res = await fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const j = (await res.json()) as { config: UserConfig };
      setConfig(j.config);
    }
  };

  const handleAddMemory = async (fact: {
    key: string;
    value: string;
    category: MemoryCategory;
  }) => {
    const res = await fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fact),
    });
    if (!res.ok) {
      let msg = `Failed to save memory (HTTP ${res.status})`;
      try {
        const j = (await res.json()) as { error?: string };
        if (j.error) msg = j.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    const j = (await res.json()) as { memories: MemoryFact[] };
    setMemories(j.memories);
    try {
      localStorage.setItem(MEMORY_MIRROR_KEY, JSON.stringify(j.memories));
    } catch {
      // ignore
    }
    fetchStatus();
  };

  const handleDeleteMemory = async (id: string) => {
    const res = await fetch(`/api/memory/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) return;
    const j = (await res.json()) as { memories: MemoryFact[] };
    setMemories(j.memories);
    try {
      localStorage.setItem(MEMORY_MIRROR_KEY, JSON.stringify(j.memories));
    } catch {
      // ignore
    }
    fetchStatus();
  };

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");

  const statusText =
    assistantState === "thinking"
      ? "Thinking with Gemini..."
      : assistantState === "speaking"
        ? `Speaking · ${voice.provider === "elevenlabs" ? "ElevenLabs" : "Browser Voice"}`
        : assistantState === "listening"
          ? "Listening — speak now"
          : assistantState === "wake-listening"
            ? `Standby · Say "${config.wakePhrase}"`
            : assistantState === "error"
              ? "Attention needed"
              : "Standby";

  return (
    <div className="app-shell" data-state={assistantState}>
      <TopBar
        state={assistantState}
        wakeEnabled={wakeEnabled}
        wakeSupported={speech.supported}
        autoSpeak={config.autoSpeak}
        memoryCount={memories.length}
        messageCount={messages.length}
        activeDrawer={activeDrawer}
        onToggleWake={() => {
          if (!speech.supported) {
            speech.setMicError("Wake phrase requires Chrome, Edge, or Safari with Web Speech API.");
            return;
          }
          setWakeEnabled((v) => !v);
        }}
        onToggleSpeak={() => {
          const next = !config.autoSpeak;
          if (!next) voice.stop();
          handleSaveConfig({ autoSpeak: next });
        }}
        onOpenDrawer={setActiveDrawer}
      />

      <main className="stage">
        <PaayalCore
          state={assistantState}
          audioLevelRef={voice.audioLevelRef}
          onActivate={handleCoreActivate}
        />

        <div className="readout" aria-live="polite">
          <h1
            className="status-line"
            data-state={assistantState}
            style={{ fontSize: "0.72rem", margin: 0 }}
          >
            {statusText}
          </h1>

          {speech.isCapturingCommand ? (
            <p className="caption caption-interim">
              {speech.interimText || "Listening for your command..."}
            </p>
          ) : lastAssistant ? (
            <p className={`caption ${lastAssistant.error ? "" : ""}`}>
              {lastAssistant.content}
            </p>
          ) : (
            <p className="caption caption-muted">
              Ask about your YouTube channel, upcoming meetings, stock snapshots, or tell me
              something to remember forever.
            </p>
          )}

          {lastAssistant?.toolCalls && lastAssistant.toolCalls.length > 0 && !speech.isCapturingCommand && (
            <div className="tool-ribbon">
              {lastAssistant.toolCalls.map((tc) => (
                <button
                  key={tc.id}
                  type="button"
                  className="tool-chip"
                  onClick={() => setActiveDrawer("chat")}
                >
                  {tc.name.includes("youtube") ? (
                    <Video size={12} />
                  ) : tc.name.includes("calendar") ? (
                    <Calendar size={12} />
                  ) : tc.name.includes("stock") ? (
                    <TrendingUp size={12} />
                  ) : (
                    <Brain size={12} />
                  )}
                  <span>{toolLabel(tc.name)}</span>
                </button>
              ))}
            </div>
          )}

          {(speech.micError || voice.lastTtsWarning) && (
            <div className="banner-note">
              <AlertTriangle size={13} />
              <span>{speech.micError || voice.lastTtsWarning}</span>
            </div>
          )}
        </div>
      </main>

      <footer className="dock">
        <div className="quick-prompts">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="quick-chip"
              onClick={() => sendMessage(prompt)}
              disabled={isThinking}
            >
              {prompt}
            </button>
          ))}
        </div>

        <form
          className="command-bar"
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(inputText);
          }}
        >
          <input
            id="command-input"
            type="text"
            className="command-input"
            placeholder={`Type a command or say "${config.wakePhrase}"...`}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={isThinking}
          />
          <button
            id="send-btn"
            type="submit"
            className="send-btn"
            disabled={isThinking || !inputText.trim()}
            aria-label="Send message"
          >
            <ArrowUp size={17} />
          </button>
          <button
            id="ptt-btn"
            type="button"
            className="ptt-btn"
            data-recording={speech.isCapturingCommand}
            data-speaking={voice.isSpeaking}
            onClick={handleCoreActivate}
            disabled={isThinking}
          >
            {voice.isSpeaking ? (
              <>
                <Square size={13} fill="currentColor" />
                <span>Stop</span>
              </>
            ) : speech.isCapturingCommand ? (
              <>
                <Square size={13} fill="currentColor" />
                <span>Send</span>
              </>
            ) : (
              <>
                <Mic size={15} />
                <span>Talk</span>
              </>
            )}
          </button>
        </form>

        <div className="hint-row">
          Hold Space to talk · Esc to interrupt · Click Core to activate
        </div>
      </footer>

      <ConversationDrawer
        open={activeDrawer === "chat"}
        messages={messages}
        onClose={() => setActiveDrawer("none")}
        onReplay={(t) => voice.speak(t, config.voiceIdOverride || undefined)}
        onClear={() => {
          setMessages([]);
          setLastError(null);
          try {
            localStorage.removeItem(CHAT_STORAGE_KEY);
          } catch {
            // ignore
          }
        }}
      />

      <MemoryDrawer
        open={activeDrawer === "memory"}
        memories={memories}
        backend={memoryBackend}
        onClose={() => setActiveDrawer("none")}
        onAdd={handleAddMemory}
        onDelete={handleDeleteMemory}
      />

      <ToolsDrawer
        open={activeDrawer === "tools"}
        config={config}
        status={status}
        onClose={() => setActiveDrawer("none")}
        onSaveConfig={handleSaveConfig}
        onRefreshStatus={fetchStatus}
      />
    </div>
  );
}
