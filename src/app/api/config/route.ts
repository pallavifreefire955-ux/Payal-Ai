import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserConfig, saveUserConfig } from "@/lib/config-store";

const configSchema = z.object({
  userName: z.string().max(80).optional(),
  youtubeChannel: z.string().max(120).optional(),
  calendarId: z.string().max(160).optional(),
  timezone: z.string().max(64).optional(),
  voiceIdOverride: z.string().max(80).optional(),
  autoSpeak: z.boolean().optional(),
  wakePhrase: z.string().max(48).optional(),
});

export async function GET() {
  const config = await getUserConfig();
  return NextResponse.json({ config });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = configSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid configuration.", details: parsed.error.issues },
        { status: 400 }
      );
    }
    const config = await saveUserConfig(parsed.data);
    return NextResponse.json({ config });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save configuration." },
      { status: 500 }
    );
  }
}
