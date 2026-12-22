"use client";

import { useState } from "react";
import { RefreshCw, Save, SlidersHorizontal, X } from "lucide-react";
import type { IntegrationStatus, ToolResultPayload, UserConfig } from "@/lib/types";
import { ToolCard } from "./ToolCard";

interface ToolsDrawerProps {
  open: boolean;
  config: UserConfig;
  status: IntegrationStatus | null;
  onClose: () => void;
  onSaveConfig: (patch: Partial<UserConfig>) => Promise<void>;
  onRefreshStatus: () => Promise<void>;
}

export function ToolsDrawer(props: ToolsDrawerProps) {
  if (!props.open) return null;
  const resetKey = `${props.config.userName}|${props.config.youtubeChannel}|${props.config.calendarId}|${props.config.timezone}|${props.config.voiceIdOverride}|${props.config.wakePhrase}`;
  return <ToolsDrawerInner key={resetKey} {...props} />;
}

function ToolsDrawerInner({
  config,
  status,
  onClose,
  onSaveConfig,
  onRefreshStatus,
}: ToolsDrawerProps) {
  const [draft, setDraft] = useState<UserConfig>(config);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [stockSymbol, setStockSymbol] = useState("NVDA");
  const [previewResult, setPreviewResult] = useState<ToolResultPayload | null>(null);
  const [testingTool, setTestingTool] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await onSaveConfig(draft);
      await onRefreshStatus();
      setSavedMsg("Settings saved.");
      setTimeout(() => setSavedMsg(null), 2500);
    } finally {
      setSaving(false);
    }
  };

  const runPreview = async (kind: "youtube" | "calendar" | "stock") => {
    setTestingTool(kind);
    setPreviewResult(null);
    try {
      if (kind === "stock") {
        const res = await fetch(`/api/stock?symbol=${encodeURIComponent(stockSymbol)}`);
        const json = (await res.json()) as { quote: ToolResultPayload };
        setPreviewResult(json.quote);
      } else if (kind === "youtube") {
        const res = await fetch(
          `/api/youtube/overview?channel=${encodeURIComponent(draft.youtubeChannel)}`
        );
        const json = (await res.json()) as { stats: ToolResultPayload };
        setPreviewResult(json.stats);
      } else {
        const res = await fetch(
          `/api/calendar/events?calendarId=${encodeURIComponent(draft.calendarId)}`
        );
        const json = (await res.json()) as { result: ToolResultPayload };
        setPreviewResult(json.result);
      }
    } finally {
      setTestingTool(null);
    }
  };

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" aria-label="Tools and Settings">
        <div className="drawer-header">
          <div className="drawer-title">
            <SlidersHorizontal size={17} color="#ff4d67" />
            <span>Tools &amp; Settings</span>
          </div>
          <button type="button" className="close-btn" onClick={onClose} aria-label="Close drawer">
            <X size={16} />
          </button>
        </div>

        <div className="drawer-body">
          {/* Live Integration Status */}
          <div className="panel-section" style={{ gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
              <div className="section-label">Connected Services</div>
              <button
                type="button"
                className="link-btn"
                onClick={onRefreshStatus}
                title="Refresh status"
              >
                <RefreshCw size={12} />
                <span>Refresh</span>
              </button>
            </div>

            <div className="status-row">
              <span>Gemini Brain</span>
              <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                <span>{status?.gemini.model || "—"}</span>
                <span className={`status-dot ${status?.gemini.configured ? "status-dot-ok" : "status-dot-off"}`} />
              </span>
            </div>

            <div className="status-row">
              <span>ElevenLabs Voice</span>
              <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                <span>{status?.elevenlabs.voiceIdMasked || "unset"}</span>
                <span className={`status-dot ${status?.elevenlabs.configured && status?.elevenlabs.voiceIdConfigured ? "status-dot-ok" : "status-dot-warn"}`} />
              </span>
            </div>

            <div className="status-row">
              <span>YouTube Data API</span>
              <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                <span>
                  {!status?.youtube.configured
                    ? "Key missing"
                    : status.youtube.channelConfigured
                      ? "Ready"
                      : "Add channel below"}
                </span>
                <span
                  className={`status-dot ${
                    status?.youtube.configured && status.youtube.channelConfigured
                      ? "status-dot-ok"
                      : status?.youtube.configured
                        ? "status-dot-warn"
                        : "status-dot-off"
                  }`}
                />
              </span>
            </div>

            <div className="status-row">
              <span>Google Calendar</span>
              <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                <span>
                  {status?.calendar.oauthConfigured
                    ? "Read + Write (OAuth)"
                    : status?.calendar.apiKeyConfigured
                      ? "API Key (Public Read)"
                      : "Not configured"}
                </span>
                <span
                  className={`status-dot ${
                    status?.calendar.oauthConfigured
                      ? "status-dot-ok"
                      : status?.calendar.apiKeyConfigured
                        ? "status-dot-warn"
                        : "status-dot-off"
                  }`}
                />
              </span>
            </div>

            <div className="status-row">
              <span>Memory Store</span>
              <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                <span>
                  {status?.memory.backend || "file"} ({status?.memory.count ?? 0})
                </span>
                <span className="status-dot status-dot-ok" />
              </span>
            </div>
          </div>

          {/* Non-secret Configuration */}
          <form className="panel-section" onSubmit={handleSave}>
            <div className="section-label">Assistant Preferences</div>
            <div className="row-2">
              <div className="field">
                <label htmlFor="cfg-name">Your Name</label>
                <input
                  id="cfg-name"
                  className="input"
                  placeholder="Optional"
                  value={draft.userName}
                  onChange={(e) => setDraft({ ...draft, userName: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="cfg-wake">Wake Phrase</label>
                <input
                  id="cfg-wake"
                  className="input"
                  value={draft.wakePhrase}
                  onChange={(e) => setDraft({ ...draft, wakePhrase: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="cfg-yt">YouTube Channel (@handle or UC... ID)</label>
              <input
                id="cfg-yt"
                className="input"
                placeholder="@yourhandle or UCxxxxxxxxxxxxxx"
                value={draft.youtubeChannel}
                onChange={(e) => setDraft({ ...draft, youtubeChannel: e.target.value })}
              />
            </div>

            <div className="row-2">
              <div className="field">
                <label htmlFor="cfg-cal">Google Calendar ID</label>
                <input
                  id="cfg-cal"
                  className="input"
                  placeholder="primary or calendar email"
                  value={draft.calendarId}
                  onChange={(e) => setDraft({ ...draft, calendarId: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="cfg-tz">Timezone</label>
                <input
                  id="cfg-tz"
                  className="input"
                  placeholder="Asia/Kolkata"
                  value={draft.timezone}
                  onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="cfg-voice">ElevenLabs Voice ID Override (optional)</label>
              <input
                id="cfg-voice"
                className="input"
                placeholder="Uses ELEVENLABS_VOICE_ID env var if blank"
                value={draft.voiceIdOverride}
                onChange={(e) => setDraft({ ...draft, voiceIdOverride: e.target.value })}
              />
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button type="submit" className="btn-primary" disabled={saving}>
                <Save size={14} />
                <span>{saving ? "Saving..." : "Save Settings"}</span>
              </button>
              {savedMsg && (
                <span style={{ fontSize: "0.78rem", color: "var(--positive)" }}>{savedMsg}</span>
              )}
            </div>
          </form>

          {/* Direct Tool Quick Testers */}
          <div className="panel-section">
            <div className="section-label">Live Tool Tester</div>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                className="input"
                style={{ flex: 1 }}
                value={stockSymbol}
                onChange={(e) => setStockSymbol(e.target.value.toUpperCase())}
                placeholder="NVDA, AAPL, RELIANCE.NS"
              />
              <button
                type="button"
                className="btn-ghost"
                disabled={testingTool !== null}
                onClick={() => runPreview("stock")}
              >
                {testingTool === "stock" ? "..." : "Stock"}
              </button>
            </div>
            <div className="row-2">
              <button
                type="button"
                className="btn-ghost"
                disabled={testingTool !== null}
                onClick={() => runPreview("youtube")}
              >
                {testingTool === "youtube" ? "Loading..." : "Test YouTube"}
              </button>
              <button
                type="button"
                className="btn-ghost"
                disabled={testingTool !== null}
                onClick={() => runPreview("calendar")}
              >
                {testingTool === "calendar" ? "Loading..." : "Test Calendar"}
              </button>
            </div>
            {previewResult && <ToolCard payload={previewResult} />}
          </div>
        </div>
      </aside>
    </>
  );
}
