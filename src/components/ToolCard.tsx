"use client";

import {
  AlertTriangle,
  Brain,
  Calendar,
  ExternalLink,
  Lightbulb,
  MessageCircle,
  TrendingDown,
  TrendingUp,
  Video,
} from "lucide-react";
import { formatCompactNumber } from "@/lib/sanitize";
import type { ToolResultPayload } from "@/lib/types";

function Sparkline({ data, positive }: { data: number[]; positive: boolean }) {
  if (data.length < 2) return null;
  const w = 132;
  const h = 40;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - 4 - ((v - min) / span) * (h - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const stroke = positive ? "#34d399" : "#ff556c";

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}

function formatDateShort(raw: string): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat("en-IN", {
    month: "short",
    day: "numeric",
    hour: raw.includes("T") ? "2-digit" : undefined,
    minute: raw.includes("T") ? "2-digit" : undefined,
  }).format(d);
}

export function ToolCard({ payload }: { payload: ToolResultPayload }) {
  if (payload.kind === "error") {
    return (
      <div className="tool-card">
        <div className="tool-card-head">
          <div className="tool-card-title" style={{ color: "var(--warn)" }}>
            <AlertTriangle size={15} />
            <span>{payload.toolName}</span>
          </div>
          <span className="tool-tag tool-tag-warn">Notice</span>
        </div>
        <p style={{ fontSize: "0.8rem", color: "var(--text-secondary)", lineHeight: 1.45 }}>
          {payload.error}
        </p>
        {payload.hint && (
          <p className="disclaimer" style={{ fontStyle: "normal" }}>
            Tip: {payload.hint}
          </p>
        )}
      </div>
    );
  }

  if (payload.kind === "youtube_stats") {
    return (
      <div className="tool-card">
        <div className="tool-card-head">
          <div className="tool-card-title">
            <Video size={16} color="#ff4d67" />
            <span>{payload.channelTitle}</span>
          </div>
          {payload.customUrl && <span className="tool-tag">{payload.customUrl}</span>}
        </div>
        <div className="stat-grid">
          <div className="stat-cell">
            <div className="stat-label">Subscribers</div>
            <div className="stat-value">
              {payload.hiddenSubscribers ? "Hidden" : formatCompactNumber(payload.subscribers)}
            </div>
          </div>
          <div className="stat-cell">
            <div className="stat-label">Total Views</div>
            <div className="stat-value">{formatCompactNumber(payload.totalViews)}</div>
          </div>
          <div className="stat-cell">
            <div className="stat-label">Videos</div>
            <div className="stat-value">{payload.videoCount}</div>
          </div>
        </div>
        {payload.recentVideos.length > 0 && (
          <div className="list-stack">
            {payload.recentVideos.slice(0, 4).map((v) => (
              <a
                key={v.id}
                href={v.url}
                target="_blank"
                rel="noreferrer"
                className="list-row"
                style={{ textDecoration: "none" }}
              >
                <div>
                  <div className="list-row-title">{v.title}</div>
                  <div className="list-row-sub">
                    {formatCompactNumber(v.views)} views · {formatCompactNumber(v.likes)} likes ·{" "}
                    {v.comments} comments
                  </div>
                </div>
                <ExternalLink size={13} color="#8a6e74" />
              </a>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (payload.kind === "youtube_comments") {
    return (
      <div className="tool-card">
        <div className="tool-card-head">
          <div className="tool-card-title">
            <MessageCircle size={15} color="#ff4d67" />
            <span>Latest Comments · {payload.channelTitle}</span>
          </div>
          <span className="tool-tag">{payload.comments.length}</span>
        </div>
        {payload.comments.length === 0 ? (
          <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>No recent comments found.</p>
        ) : (
          <div className="list-stack">
            {payload.comments.slice(0, 6).map((c) => (
              <div key={c.id} className="list-row">
                <div style={{ minWidth: 0 }}>
                  <div className="list-row-title" style={{ fontSize: "0.76rem" }}>
                    {c.author}
                    {c.videoTitle ? (
                      <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>
                        {" "}
                        on {c.videoTitle}
                      </span>
                    ) : null}
                  </div>
                  <div className="list-row-sub" style={{ color: "var(--text-secondary)" }}>
                    {c.text}
                  </div>
                </div>
                {c.url && (
                  <a href={c.url} target="_blank" rel="noreferrer" aria-label="Open comment">
                    <ExternalLink size={13} color="#8a6e74" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (payload.kind === "youtube_ideas") {
    return (
      <div className="tool-card">
        <div className="tool-card-head">
          <div className="tool-card-title">
            <Lightbulb size={15} color="#ff7a8c" />
            <span>Upload Idea Signals · {payload.channelTitle}</span>
          </div>
          <span className="tool-tag">YouTube</span>
        </div>
        <p style={{ fontSize: "0.78rem", color: "var(--text-secondary)", lineHeight: 1.45 }}>
          {payload.note}
        </p>
        {payload.topThemes.length > 0 && (
          <div className="list-stack">
            <div className="stat-label">Top Performing Titles</div>
            {payload.topThemes.map((t, i) => (
              <div key={i} className="list-row">
                <div className="list-row-title">{t}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (payload.kind === "calendar_list") {
    return (
      <div className="tool-card">
        <div className="tool-card-head">
          <div className="tool-card-title">
            <Calendar size={15} color="#ff7a8c" />
            <span>Upcoming Events</span>
          </div>
          <span className="tool-tag">{payload.mode === "oauth" ? "OAuth" : "Public API"}</span>
        </div>
        {payload.events.length === 0 ? (
          <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
            No events scheduled in the next 14 days.
          </p>
        ) : (
          <div className="list-stack">
            {payload.events.map((ev) => (
              <div key={ev.id} className="list-row">
                <div>
                  <div className="list-row-title">{ev.summary}</div>
                  <div className="list-row-sub">
                    {formatDateShort(ev.start)}
                    {ev.location ? ` · ${ev.location}` : ""}
                  </div>
                </div>
                {ev.htmlLink && (
                  <a href={ev.htmlLink} target="_blank" rel="noreferrer" aria-label="Open event">
                    <ExternalLink size={13} color="#8a6e74" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (payload.kind === "calendar_create") {
    return (
      <div className="tool-card">
        <div className="tool-card-head">
          <div className="tool-card-title">
            <Calendar size={15} color={payload.created ? "#34d399" : "#f5b963"} />
            <span>{payload.summary}</span>
          </div>
          <span className={`tool-tag ${payload.created ? "tool-tag-positive" : "tool-tag-warn"}`}>
            {payload.created ? "Booked" : "Quick-Add Ready"}
          </span>
        </div>
        <div className="list-row-sub" style={{ color: "var(--text-secondary)" }}>
          {formatDateShort(payload.start)} → {formatDateShort(payload.end)}
          {payload.location ? ` · ${payload.location}` : ""}
        </div>
        {payload.note && (
          <p style={{ fontSize: "0.76rem", color: "var(--text-muted)", lineHeight: 1.45 }}>
            {payload.note}
          </p>
        )}
        <a
          href={payload.htmlLink || payload.quickAddUrl}
          target="_blank"
          rel="noreferrer"
          className="btn-ghost"
          style={{ width: "fit-content", textDecoration: "none" }}
        >
          <ExternalLink size={13} />
          <span>{payload.created ? "Open in Google Calendar" : "Add to Google Calendar"}</span>
        </a>
      </div>
    );
  }

  if (payload.kind === "stock_quote") {
    const up = payload.change >= 0;
    return (
      <div className="tool-card">
        <div className="tool-card-head">
          <div className="tool-card-title">
            {up ? <TrendingUp size={15} color="#34d399" /> : <TrendingDown size={15} color="#ff556c" />}
            <span>
              {payload.symbol} · {payload.name}
            </span>
          </div>
          <span
            className={`tool-tag ${
              payload.sentiment === "bullish"
                ? "tool-tag-positive"
                : payload.sentiment === "bearish"
                  ? "tool-tag-negative"
                  : ""
            }`}
          >
            {payload.sentiment}
          </span>
        </div>

        <div className="stock-price-row">
          <div>
            <div className="stock-price">
              {payload.currency} {payload.price.toLocaleString()}
            </div>
            <div
              className="stock-delta"
              style={{ color: up ? "var(--positive)" : "var(--negative)" }}
            >
              {up ? "+" : ""}
              {payload.change.toFixed(2)} ({up ? "+" : ""}
              {payload.changePercent.toFixed(2)}%)
              {payload.fiveDayChangePercent !== undefined && (
                <span style={{ color: "var(--text-muted)" }}>
                  {" "}
                  · 5D {payload.fiveDayChangePercent >= 0 ? "+" : ""}
                  {payload.fiveDayChangePercent.toFixed(2)}%
                </span>
              )}
            </div>
          </div>
          <Sparkline data={payload.sparkline} positive={up} />
        </div>

        <p style={{ fontSize: "0.78rem", color: "var(--text-secondary)", lineHeight: 1.45 }}>
          {payload.analysisSummary}
        </p>
        <p className="disclaimer">{payload.disclaimer}</p>
      </div>
    );
  }

  // memory_update
  return (
    <div className="tool-card">
      <div className="tool-card-head">
        <div className="tool-card-title">
          <Brain size={15} color="#ff7a8c" />
          <span>Memory {payload.action}</span>
        </div>
        <span className="tool-tag tool-tag-positive">{payload.action}</span>
      </div>
      <p style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{payload.message}</p>
    </div>
  );
}
