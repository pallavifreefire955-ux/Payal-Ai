"use client";

import {
  Brain,
  Ear,
  EarOff,
  MessageSquareText,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AssistantState } from "@/lib/types";

export type ActiveDrawer = "none" | "chat" | "memory" | "tools";

interface TopBarProps {
  state: AssistantState;
  wakeEnabled: boolean;
  wakeSupported: boolean;
  autoSpeak: boolean;
  memoryCount: number;
  messageCount: number;
  activeDrawer: ActiveDrawer;
  onToggleWake: () => void;
  onToggleSpeak: () => void;
  onOpenDrawer: (drawer: ActiveDrawer) => void;
}

export function TopBar({
  state,
  wakeEnabled,
  wakeSupported,
  autoSpeak,
  memoryCount,
  messageCount,
  activeDrawer,
  onToggleWake,
  onToggleSpeak,
  onOpenDrawer,
}: TopBarProps) {
  const isHot = state === "listening" || state === "speaking" || state === "thinking";

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" data-active={isHot} aria-hidden="true" />
        <span className="brand-name">Paayal</span>
        <span className="brand-sub">Personal Voice AI</span>
      </div>

      <nav className="topbar-actions" aria-label="Assistant Controls">
        <button
          id="toggle-wake-btn"
          type="button"
          className="nav-pill"
          data-active={wakeEnabled && wakeSupported}
          onClick={onToggleWake}
          title={
            wakeSupported
              ? 'Toggle always-on "Hey Paayal" wake phrase'
              : "Web Speech API not supported in this browser"
          }
        >
          {wakeEnabled && wakeSupported ? <Ear size={15} /> : <EarOff size={15} />}
          <span className="nav-label-hide-sm">
            {wakeEnabled && wakeSupported ? "Wake On" : "Wake Off"}
          </span>
        </button>

        <button
          id="toggle-audio-btn"
          type="button"
          className="nav-pill nav-pill-icon"
          data-active={autoSpeak}
          onClick={onToggleSpeak}
          aria-label={autoSpeak ? "Mute voice replies" : "Enable voice replies"}
          title={autoSpeak ? "Voice replies enabled" : "Voice replies muted"}
        >
          {autoSpeak ? <Volume2 size={15} /> : <VolumeX size={15} />}
        </button>

        <button
          id="open-chat-btn"
          type="button"
          className="nav-pill"
          data-active={activeDrawer === "chat"}
          onClick={() => onOpenDrawer(activeDrawer === "chat" ? "none" : "chat")}
          title="Conversation & tool log"
        >
          <MessageSquareText size={15} />
          <span className="nav-label-hide-sm">Log</span>
          {messageCount > 0 && <span className="nav-count">{messageCount}</span>}
        </button>

        <button
          id="open-memory-btn"
          type="button"
          className="nav-pill"
          data-active={activeDrawer === "memory"}
          onClick={() => onOpenDrawer(activeDrawer === "memory" ? "none" : "memory")}
          title="Long-term memory vault"
        >
          <Brain size={15} />
          <span className="nav-label-hide-sm">Memory</span>
          {memoryCount > 0 && <span className="nav-count">{memoryCount}</span>}
        </button>

        <button
          id="open-tools-btn"
          type="button"
          className="nav-pill nav-pill-icon"
          data-active={activeDrawer === "tools"}
          onClick={() => onOpenDrawer(activeDrawer === "tools" ? "none" : "tools")}
          aria-label="Tools and settings"
          title="Tools, live status & settings"
        >
          <SlidersHorizontal size={15} />
        </button>
      </nav>
    </header>
  );
}
