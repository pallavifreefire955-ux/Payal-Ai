export type AssistantState =
  | "idle"
  | "wake-listening"
  | "listening"
  | "thinking"
  | "speaking"
  | "error";

export type MemoryCategory =
  | "profile"
  | "preference"
  | "goal"
  | "project"
  | "schedule"
  | "finance"
  | "other";

export interface MemoryFact {
  id: string;
  key: string;
  value: string;
  category: MemoryCategory;
  source: "user" | "assistant";
  createdAt: string;
  updatedAt: string;
}

export interface UserConfig {
  userName: string;
  youtubeChannel: string; // Channel ID (UC...) or @handle
  calendarId: string;
  timezone: string;
  voiceIdOverride: string;
  autoSpeak: boolean;
  wakePhrase: string;
}

export interface ToolCallRecord {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result: ToolResultPayload;
  durationMs: number;
}

export type ToolResultPayload =
  | {
      kind: "youtube_stats";
      channelTitle: string;
      channelId: string;
      customUrl?: string;
      thumbnailUrl?: string;
      subscribers: number;
      hiddenSubscribers?: boolean;
      totalViews: number;
      videoCount: number;
      recentVideos: Array<{
        id: string;
        title: string;
        publishedAt: string;
        views: number;
        likes: number;
        comments: number;
        thumbnailUrl?: string;
        url: string;
      }>;
    }
  | {
      kind: "youtube_comments";
      channelTitle: string;
      comments: Array<{
        id: string;
        author: string;
        text: string;
        likeCount: number;
        publishedAt: string;
        videoId?: string;
        videoTitle?: string;
        url?: string;
      }>;
    }
  | {
      kind: "youtube_ideas";
      channelTitle: string;
      topThemes: string[];
      audienceSignals: string[];
      recentTitles: string[];
      note: string;
    }
  | {
      kind: "calendar_list";
      calendarId: string;
      mode: "oauth" | "api_key";
      events: Array<{
        id: string;
        summary: string;
        start: string;
        end: string;
        location?: string;
        description?: string;
        htmlLink?: string;
      }>;
    }
  | {
      kind: "calendar_create";
      created: boolean;
      summary: string;
      start: string;
      end: string;
      location?: string;
      description?: string;
      htmlLink?: string;
      quickAddUrl: string;
      note?: string;
    }
  | {
      kind: "stock_quote";
      symbol: string;
      name: string;
      exchange: string;
      currency: string;
      price: number;
      previousClose: number;
      change: number;
      changePercent: number;
      dayHigh?: number;
      dayLow?: number;
      week52High?: number;
      week52Low?: number;
      volume?: number;
      avgVolume?: number;
      fiveDayChangePercent?: number;
      sparkline: number[];
      sentiment: "bullish" | "bearish" | "neutral";
      analysisSummary: string;
      disclaimer: string;
      fetchedAt: string;
    }
  | {
      kind: "memory_update";
      action: "saved" | "forgotten" | "listed";
      fact?: MemoryFact;
      facts?: MemoryFact[];
      message: string;
    }
  | {
      kind: "error";
      toolName: string;
      error: string;
      hint?: string;
    };

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  spokenText?: string;
  timestamp: string;
  toolCalls?: ToolCallRecord[];
  model?: string;
  memoriesUpdated?: number;
  error?: boolean;
}

export interface IntegrationStatus {
  gemini: { configured: boolean; model: string; keyFormat: "ai_studio" | "aq_token" | "unknown" | "none" };
  elevenlabs: { configured: boolean; voiceIdConfigured: boolean; voiceIdMasked: string | null; modelId: string };
  youtube: { configured: boolean; channelConfigured: boolean; channelValue: string };
  calendar: { apiKeyConfigured: boolean; oauthConfigured: boolean; calendarId: string; canCreateDirectly: boolean };
  memory: { backend: "file" | "upstash" | "ephemeral-tmp"; count: number };
  runtime: { isVercel: boolean; timezone: string };
}
