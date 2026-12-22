import { NextResponse } from "next/server";
import { getUserConfig } from "@/lib/config-store";
import { getMemoryBackend, listMemories } from "@/lib/memory-store";
import { maskTail } from "@/lib/sanitize";
import type { IntegrationStatus } from "@/lib/types";

export async function GET() {
  const config = await getUserConfig();
  const memories = await listMemories();
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const voiceId = (config.voiceIdOverride || process.env.ELEVENLABS_VOICE_ID || "").trim();

  const keyFormat: IntegrationStatus["gemini"]["keyFormat"] = !geminiKey
    ? "none"
    : geminiKey.startsWith("AIza")
      ? "ai_studio"
      : geminiKey.startsWith("AQ.")
        ? "aq_token"
        : "unknown";

  const status: IntegrationStatus = {
    gemini: {
      configured: Boolean(geminiKey),
      model: process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite",
      keyFormat,
    },
    elevenlabs: {
      configured: Boolean(process.env.ELEVENLABS_API_KEY?.trim()),
      voiceIdConfigured: Boolean(voiceId),
      voiceIdMasked: maskTail(voiceId, 4),
      modelId: process.env.ELEVENLABS_MODEL_ID?.trim() || "eleven_multilingual_v2",
    },
    youtube: {
      configured: Boolean(process.env.YOUTUBE_API_KEY?.trim()),
      channelConfigured: Boolean(config.youtubeChannel || process.env.YOUTUBE_CHANNEL_ID?.trim()),
      channelValue: config.youtubeChannel || process.env.YOUTUBE_CHANNEL_ID?.trim() || "",
    },
    calendar: {
      apiKeyConfigured: Boolean(process.env.GOOGLE_CALENDAR_API_KEY?.trim()),
      oauthConfigured: Boolean(process.env.GOOGLE_CALENDAR_ACCESS_TOKEN?.trim()),
      calendarId: config.calendarId || process.env.GOOGLE_CALENDAR_ID?.trim() || "primary",
      canCreateDirectly: Boolean(process.env.GOOGLE_CALENDAR_ACCESS_TOKEN?.trim()),
    },
    memory: {
      backend: getMemoryBackend(),
      count: memories.length,
    },
    runtime: {
      isVercel: process.env.VERCEL === "1",
      timezone: config.timezone,
    },
  };

  return NextResponse.json(status);
}
