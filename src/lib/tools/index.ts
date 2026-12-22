import {
  deleteMemoryByQuery,
  listMemories,
  upsertMemory,
} from "../memory-store";
import type { ToolResultPayload, UserConfig } from "../types";
import { createCalendarEvent, listCalendarEvents } from "./calendar";
import { getStockQuote } from "./stocks";
import {
  gatherYouTubeUploadIdeasContext,
  getYouTubeChannelStats,
  getYouTubeLatestComments,
} from "./youtube";

export const GEMINI_FUNCTION_DECLARATIONS = [
  {
    name: "get_youtube_channel_stats",
    description:
      "Fetch live YouTube channel statistics (subscribers, total views, video count) and recent uploaded videos with metrics.",
    parameters: {
      type: "OBJECT",
      properties: {
        channel: {
          type: "STRING",
          description:
            "Optional YouTube Channel ID (UC...) or @handle. Omit to use the user's configured channel.",
        },
        maxVideos: {
          type: "INTEGER",
          description: "Number of recent videos to include (1 to 10, default 5).",
        },
      },
    },
  },
  {
    name: "get_youtube_latest_comments",
    description:
      "Fetch the latest viewer comments across the user's YouTube channel videos.",
    parameters: {
      type: "OBJECT",
      properties: {
        channel: {
          type: "STRING",
          description: "Optional YouTube Channel ID or @handle. Omit to use the configured channel.",
        },
        maxResults: {
          type: "INTEGER",
          description: "Maximum number of comments to retrieve (1 to 25, default 10).",
        },
      },
    },
  },
  {
    name: "suggest_youtube_upload_ideas",
    description:
      "Gather the user's channel performance and recent audience comment signals so you can propose concrete, tailored next YouTube video upload ideas.",
    parameters: {
      type: "OBJECT",
      properties: {
        channel: {
          type: "STRING",
          description: "Optional YouTube Channel ID or @handle.",
        },
        niche: {
          type: "STRING",
          description: "Optional content niche, topic, or audience focus.",
        },
      },
    },
  },
  {
    name: "list_calendar_events",
    description:
      "List upcoming meetings and events from the user's Google Calendar.",
    parameters: {
      type: "OBJECT",
      properties: {
        calendarId: {
          type: "STRING",
          description: "Optional calendar ID. Omit to use configured calendar ID.",
        },
        timeMin: {
          type: "STRING",
          description: "Optional ISO-8601 start timestamp filter.",
        },
        timeMax: {
          type: "STRING",
          description: "Optional ISO-8601 end timestamp filter.",
        },
        maxResults: {
          type: "INTEGER",
          description: "Maximum number of events to return (default 10).",
        },
      },
    },
  },
  {
    name: "create_calendar_event",
    description:
      "Create a new meeting on Google Calendar. If direct OAuth write access isn't configured, generates a pre-filled quick-add link.",
    parameters: {
      type: "OBJECT",
      properties: {
        summary: {
          type: "STRING",
          description: "Meeting title.",
        },
        start: {
          type: "STRING",
          description: "ISO-8601 start date and time (including timezone offset if possible).",
        },
        end: {
          type: "STRING",
          description: "Optional ISO-8601 end date and time. Defaults to 30 minutes after start.",
        },
        description: {
          type: "STRING",
          description: "Optional meeting notes or agenda.",
        },
        location: {
          type: "STRING",
          description: "Optional location or meeting link.",
        },
      },
      required: ["summary", "start"],
    },
  },
  {
    name: "get_stock_quote",
    description:
      "Get a real-time/delayed stock quote, 1-month sparkline, 5-day trend, and concise informational market analysis. Always include a brief note that this is informational only, not financial advice.",
    parameters: {
      type: "OBJECT",
      properties: {
        symbol: {
          type: "STRING",
          description:
            "Ticker symbol such as AAPL, NVDA, TSLA, MSFT, GOOGL, or NSE symbols ending in .NS (e.g., RELIANCE.NS, TCS.NS, INFY.NS).",
        },
      },
      required: ["symbol"],
    },
  },
  {
    name: "remember_fact",
    description:
      "Save or update a persistent long-term fact about the user (preferences, goals, projects, schedule habits, favorite topics, YouTube niche, name, city, etc.) so Paayal remembers it in every future conversation.",
    parameters: {
      type: "OBJECT",
      properties: {
        key: {
          type: "STRING",
          description: "Short descriptive label, e.g., 'youtube_niche', 'favorite_language', 'name'.",
        },
        value: {
          type: "STRING",
          description: "The concrete fact to remember.",
        },
        category: {
          type: "STRING",
          enum: ["profile", "preference", "goal", "project", "schedule", "finance", "other"],
          description: "Category for organizing the memory.",
        },
      },
      required: ["key", "value"],
    },
  },
  {
    name: "forget_fact",
    description:
      "Remove a saved long-term memory fact about the user when they ask you to forget it.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: {
          type: "STRING",
          description: "Memory ID, key, or search phrase matching the fact to forget.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "list_memories",
    description: "List all saved long-term facts currently remembered about the user.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
];

export async function dispatchTool(
  name: string,
  args: Record<string, unknown>,
  config: UserConfig
): Promise<ToolResultPayload> {
  const defaultChannel = config.youtubeChannel || process.env.YOUTUBE_CHANNEL_ID || "";
  const defaultCalendar = config.calendarId || process.env.GOOGLE_CALENDAR_ID || "primary";

  switch (name) {
    case "get_youtube_channel_stats": {
      const channel = typeof args.channel === "string" && args.channel.trim() ? args.channel : defaultChannel;
      const maxVideos = typeof args.maxVideos === "number" ? args.maxVideos : 5;
      return getYouTubeChannelStats(channel, maxVideos);
    }
    case "get_youtube_latest_comments": {
      const channel = typeof args.channel === "string" && args.channel.trim() ? args.channel : defaultChannel;
      const maxResults = typeof args.maxResults === "number" ? args.maxResults : 10;
      return getYouTubeLatestComments(channel, maxResults);
    }
    case "suggest_youtube_upload_ideas": {
      const channel = typeof args.channel === "string" && args.channel.trim() ? args.channel : defaultChannel;
      const niche = typeof args.niche === "string" ? args.niche : undefined;
      return gatherYouTubeUploadIdeasContext(channel, niche);
    }
    case "list_calendar_events": {
      return listCalendarEvents({
        calendarId: typeof args.calendarId === "string" && args.calendarId.trim() ? args.calendarId : defaultCalendar,
        timeMin: typeof args.timeMin === "string" ? args.timeMin : undefined,
        timeMax: typeof args.timeMax === "string" ? args.timeMax : undefined,
        maxResults: typeof args.maxResults === "number" ? args.maxResults : 10,
      });
    }
    case "create_calendar_event": {
      return createCalendarEvent({
        summary: String(args.summary || ""),
        start: String(args.start || ""),
        end: typeof args.end === "string" ? args.end : undefined,
        description: typeof args.description === "string" ? args.description : undefined,
        location: typeof args.location === "string" ? args.location : undefined,
        calendarId: defaultCalendar,
        timezone: config.timezone,
      });
    }
    case "get_stock_quote": {
      return getStockQuote(String(args.symbol || ""));
    }
    case "remember_fact": {
      try {
        const fact = await upsertMemory({
          key: String(args.key || ""),
          value: String(args.value || ""),
          category: typeof args.category === "string" ? args.category : "other",
          source: "assistant",
        });
        return {
          kind: "memory_update",
          action: "saved",
          fact,
          message: `Remembered "${fact.key}": ${fact.value}`,
        };
      } catch (err) {
        return {
          kind: "error",
          toolName: "remember_fact",
          error: err instanceof Error ? err.message : "Failed to save memory.",
        };
      }
    }
    case "forget_fact": {
      const removed = await deleteMemoryByQuery(String(args.query || ""));
      if (!removed) {
        return {
          kind: "memory_update",
          action: "forgotten",
          message: `No memory matched "${String(args.query || "")}".`,
        };
      }
      return {
        kind: "memory_update",
        action: "forgotten",
        fact: removed,
        message: `Forgot "${removed.key}": ${removed.value}`,
      };
    }
    case "list_memories": {
      const facts = await listMemories();
      return {
        kind: "memory_update",
        action: "listed",
        facts,
        message: `Retrieved ${facts.length} stored memory fact(s).`,
      };
    }
    default:
      return {
        kind: "error",
        toolName: name,
        error: `Unknown tool "${name}".`,
      };
  }
}
