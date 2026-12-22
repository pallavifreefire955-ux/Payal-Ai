import type { ToolResultPayload } from "../types";

const CAL_API_BASE = "https://www.googleapis.com/calendar/v3";

interface GoogleCalEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

interface GoogleError {
  error?: { message?: string; code?: number };
}

function buildQuickAddUrl(params: {
  summary: string;
  start: string;
  end: string;
  description?: string;
  location?: string;
}): string {
  const fmt = (iso: string) =>
    new Date(iso)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");
  const url = new URL("https://calendar.google.com/calendar/render");
  url.searchParams.set("action", "TEMPLATE");
  url.searchParams.set("text", params.summary);
  if (!Number.isNaN(Date.parse(params.start)) && !Number.isNaN(Date.parse(params.end))) {
    url.searchParams.set("dates", `${fmt(params.start)}/${fmt(params.end)}`);
  }
  if (params.description) url.searchParams.set("details", params.description);
  if (params.location) url.searchParams.set("location", params.location);
  return url.toString();
}

export async function listCalendarEvents(options: {
  calendarId?: string;
  maxResults?: number;
  timeMin?: string;
  timeMax?: string;
}): Promise<ToolResultPayload> {
  const apiKey = process.env.GOOGLE_CALENDAR_API_KEY?.trim();
  const oauthToken = process.env.GOOGLE_CALENDAR_ACCESS_TOKEN?.trim();
  const calendarId = (options.calendarId || process.env.GOOGLE_CALENDAR_ID || "primary").trim();

  if (!apiKey && !oauthToken) {
    return {
      kind: "error",
      toolName: "list_calendar_events",
      error: "Google Calendar credentials are not configured.",
      hint: "Add GOOGLE_CALENDAR_API_KEY (for public calendars) or GOOGLE_CALENDAR_ACCESS_TOKEN (OAuth for private calendars) in .env.local.",
    };
  }

  const now = new Date();
  const timeMin = options.timeMin && !Number.isNaN(Date.parse(options.timeMin))
    ? new Date(options.timeMin).toISOString()
    : now.toISOString();
  const defaultMax = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const timeMax = options.timeMax && !Number.isNaN(Date.parse(options.timeMax))
    ? new Date(options.timeMax).toISOString()
    : defaultMax;

  const url = new URL(`${CAL_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events`);
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("timeMin", timeMin);
  url.searchParams.set("timeMax", timeMax);
  url.searchParams.set("maxResults", String(Math.min(Math.max(options.maxResults || 10, 1), 25)));

  const headers: Record<string, string> = {};
  if (oauthToken) {
    headers.Authorization = `Bearer ${oauthToken}`;
  } else if (apiKey) {
    url.searchParams.set("key", apiKey);
  }

  try {
    const res = await fetch(url.toString(), { headers, cache: "no-store" });
    if (!res.ok) {
      let msg = `Google Calendar API returned HTTP ${res.status}`;
      try {
        const err = (await res.json()) as GoogleError;
        if (err.error?.message) msg = err.error.message;
      } catch {
        // ignore
      }
      const isPrimaryApiKeyError =
        !oauthToken && (calendarId === "primary" || res.status === 401 || res.status === 403 || res.status === 404);
      return {
        kind: "error",
        toolName: "list_calendar_events",
        error: msg,
        hint: isPrimaryApiKeyError
          ? "Google Calendar API keys can only read PUBLIC calendars (using the calendar's email/ID, not 'primary'). To access your private calendar or create events directly, set GOOGLE_CALENDAR_ACCESS_TOKEN with an OAuth 2.0 token."
          : "Verify the Calendar ID and that Google Calendar API is enabled in Google Cloud Console.",
      };
    }

    const json = (await res.json()) as { items?: GoogleCalEvent[] };
    const events = (json.items || []).map((ev) => ({
      id: ev.id,
      summary: ev.summary || "(Untitled event)",
      start: ev.start?.dateTime || ev.start?.date || "",
      end: ev.end?.dateTime || ev.end?.date || "",
      location: ev.location,
      description: ev.description,
      htmlLink: ev.htmlLink,
    }));

    return {
      kind: "calendar_list",
      calendarId,
      mode: oauthToken ? "oauth" : "api_key",
      events,
    };
  } catch (err) {
    return {
      kind: "error",
      toolName: "list_calendar_events",
      error: err instanceof Error ? err.message : "Failed to reach Google Calendar API.",
    };
  }
}

export async function createCalendarEvent(params: {
  summary: string;
  start: string;
  end?: string;
  description?: string;
  location?: string;
  calendarId?: string;
  timezone?: string;
}): Promise<ToolResultPayload> {
  const summary = params.summary.trim();
  const parsedStart = new Date(params.start);
  if (!summary || Number.isNaN(parsedStart.getTime())) {
    return {
      kind: "error",
      toolName: "create_calendar_event",
      error: "Please provide a valid meeting title and ISO start date/time.",
    };
  }

  const parsedEnd =
    params.end && !Number.isNaN(Date.parse(params.end))
      ? new Date(params.end)
      : new Date(parsedStart.getTime() + 30 * 60 * 1000);

  const startIso = parsedStart.toISOString();
  const endIso = parsedEnd.toISOString();
  const quickAddUrl = buildQuickAddUrl({
    summary,
    start: startIso,
    end: endIso,
    description: params.description,
    location: params.location,
  });

  const oauthToken = process.env.GOOGLE_CALENDAR_ACCESS_TOKEN?.trim();
  const calendarId = (params.calendarId || process.env.GOOGLE_CALENDAR_ID || "primary").trim();

  if (!oauthToken) {
    return {
      kind: "calendar_create",
      created: false,
      summary,
      start: startIso,
      end: endIso,
      location: params.location,
      description: params.description,
      quickAddUrl,
      note: "Google Calendar API keys cannot create private events — OAuth 2.0 is required. I prepared a one-click Google Calendar link for you. Add GOOGLE_CALENDAR_ACCESS_TOKEN to enable direct booking.",
    };
  }

  try {
    const res = await fetch(`${CAL_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${oauthToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary,
        description: params.description || "",
        location: params.location || "",
        start: { dateTime: startIso, timeZone: params.timezone || "Asia/Kolkata" },
        end: { dateTime: endIso, timeZone: params.timezone || "Asia/Kolkata" },
      }),
    });

    if (!res.ok) {
      let msg = `Google Calendar insert failed (HTTP ${res.status})`;
      try {
        const err = (await res.json()) as GoogleError;
        if (err.error?.message) msg = err.error.message;
      } catch {
        // ignore
      }
      return {
        kind: "calendar_create",
        created: false,
        summary,
        start: startIso,
        end: endIso,
        location: params.location,
        description: params.description,
        quickAddUrl,
        note: `Direct creation failed (${msg}). Use the quick-add link instead.`,
      };
    }

    const created = (await res.json()) as GoogleCalEvent;
    return {
      kind: "calendar_create",
      created: true,
      summary: created.summary || summary,
      start: created.start?.dateTime || startIso,
      end: created.end?.dateTime || endIso,
      location: created.location || params.location,
      description: created.description || params.description,
      htmlLink: created.htmlLink,
      quickAddUrl,
    };
  } catch (err) {
    return {
      kind: "calendar_create",
      created: false,
      summary,
      start: startIso,
      end: endIso,
      quickAddUrl,
      note: `Network error creating event (${err instanceof Error ? err.message : "unknown"}). Use the quick-add link below.`,
    };
  }
}
