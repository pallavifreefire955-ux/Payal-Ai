"use client";

import { MessageSquareText, Trash2, Volume2, X } from "lucide-react";
import type { ChatMessage } from "@/lib/types";
import { ToolCard } from "./ToolCard";

interface ConversationDrawerProps {
  open: boolean;
  messages: ChatMessage[];
  onClose: () => void;
  onReplay: (text: string) => void;
  onClear: () => void;
}

export function ConversationDrawer({
  open,
  messages,
  onClose,
  onReplay,
  onClear,
}: ConversationDrawerProps) {
  if (!open) return null;

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" aria-label="Conversation Log">
        <div className="drawer-header">
          <div className="drawer-title">
            <MessageSquareText size={17} color="#ff4d67" />
            <span>Conversation Log</span>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {messages.length > 0 && (
              <button
                type="button"
                className="btn-ghost"
                onClick={onClear}
                title="Clear conversation history"
              >
                <Trash2 size={13} />
                <span>Clear</span>
              </button>
            )}
            <button type="button" className="close-btn" onClick={onClose} aria-label="Close drawer">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          {messages.length === 0 ? (
            <div className="empty-state">
              No messages yet. Say <strong>&ldquo;Hey Paayal&rdquo;</strong>, hold{" "}
              <strong>Space</strong>, or type a command to begin.
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="msg-item">
                <div className="msg-meta">
                  <span>{m.role === "user" ? "You" : `Paayal${m.model ? ` · ${m.model}` : ""}`}</span>
                  <span>
                    {new Intl.DateTimeFormat("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(m.timestamp))}
                  </span>
                </div>
                <div
                  className={`msg-bubble ${
                    m.error
                      ? "msg-bubble-error"
                      : m.role === "user"
                        ? "msg-bubble-user"
                        : "msg-bubble-assistant"
                  }`}
                >
                  {m.content}
                </div>
                {m.toolCalls && m.toolCalls.length > 0 && (
                  <div className="list-stack" style={{ marginTop: 4 }}>
                    {m.toolCalls.map((tc) => (
                      <ToolCard key={tc.id} payload={tc.result} />
                    ))}
                  </div>
                )}
                {m.role === "assistant" && !m.error && (
                  <div className="msg-actions">
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => onReplay(m.spokenText || m.content)}
                    >
                      <Volume2 size={12} />
                      <span>Speak again</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </aside>
    </>
  );
}
