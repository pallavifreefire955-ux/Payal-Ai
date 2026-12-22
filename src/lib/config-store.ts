import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import type { UserConfig } from "./types";

const CONFIG_KEY = "paayal:config:v1";

function getConfigFilePath(): string {
  if (process.env.CONFIG_FILE_PATH) return process.env.CONFIG_FILE_PATH;
  if (process.env.VERCEL === "1") return path.join("/tmp", "paayal-config.json");
  return path.join(process.cwd(), "data", "config.json");
}

function getUpstashCreds(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) return { url: url.replace(/\/$/, ""), token };
  return null;
}

export function defaultConfig(): UserConfig {
  return {
    userName: process.env.USER_NAME || "",
    youtubeChannel: process.env.YOUTUBE_CHANNEL_ID || "",
    calendarId: process.env.GOOGLE_CALENDAR_ID || "primary",
    timezone: process.env.USER_TIMEZONE || "Asia/Kolkata",
    voiceIdOverride: "",
    autoSpeak: true,
    wakePhrase: "Hey Paayal",
  };
}

export async function getUserConfig(): Promise<UserConfig> {
  const base = defaultConfig();
  const upstash = getUpstashCreds();

  if (upstash) {
    try {
      const res = await fetch(`${upstash.url}/get/${encodeURIComponent(CONFIG_KEY)}`, {
        headers: { Authorization: `Bearer ${upstash.token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as { result?: string | null };
        if (json.result) {
          return { ...base, ...(JSON.parse(json.result) as Partial<UserConfig>) };
        }
      }
    } catch {
      // fall through to defaults
    }
    return base;
  }

  try {
    const raw = await readFile(/*turbopackIgnore: true*/ getConfigFilePath(), "utf-8");
    const parsed = JSON.parse(raw) as Partial<UserConfig>;
    return { ...base, ...parsed };
  } catch {
    return base;
  }
}

export async function saveUserConfig(patch: Partial<UserConfig>): Promise<UserConfig> {
  const current = await getUserConfig();
  const next: UserConfig = {
    userName: typeof patch.userName === "string" ? patch.userName.trim().slice(0, 80) : current.userName,
    youtubeChannel:
      typeof patch.youtubeChannel === "string"
        ? patch.youtubeChannel.trim().slice(0, 120)
        : current.youtubeChannel,
    calendarId:
      typeof patch.calendarId === "string" && patch.calendarId.trim()
        ? patch.calendarId.trim().slice(0, 160)
        : current.calendarId || "primary",
    timezone:
      typeof patch.timezone === "string" && patch.timezone.trim()
        ? patch.timezone.trim().slice(0, 64)
        : current.timezone || "Asia/Kolkata",
    voiceIdOverride:
      typeof patch.voiceIdOverride === "string"
        ? patch.voiceIdOverride.trim().slice(0, 80)
        : current.voiceIdOverride,
    autoSpeak: typeof patch.autoSpeak === "boolean" ? patch.autoSpeak : current.autoSpeak,
    wakePhrase:
      typeof patch.wakePhrase === "string" && patch.wakePhrase.trim()
        ? patch.wakePhrase.trim().slice(0, 48)
        : current.wakePhrase || "Hey Paayal",
  };

  const upstash = getUpstashCreds();
  if (upstash) {
    await fetch(`${upstash.url}/set/${encodeURIComponent(CONFIG_KEY)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${upstash.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(next),
    });
    return next;
  }

  const filePath = getConfigFilePath();
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(next, null, 2), "utf-8");
  return next;
}
