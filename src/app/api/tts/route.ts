import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserConfig } from "@/lib/config-store";
import { toSpokenText } from "@/lib/sanitize";

const ttsSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  voiceId: z.string().trim().max(80).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ttsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid TTS request.", fallback: true },
        { status: 400 }
      );
    }

    const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "ELEVENLABS_API_KEY is not configured.", fallback: true },
        { status: 503 }
      );
    }

    const config = await getUserConfig();
    const voiceId = (
      parsed.data.voiceId ||
      config.voiceIdOverride ||
      process.env.ELEVENLABS_VOICE_ID ||
      ""
    ).trim();

    if (!voiceId) {
      return NextResponse.json(
        { error: "ELEVENLABS_VOICE_ID is not configured.", fallback: true },
        { status: 503 }
      );
    }

    const modelId = process.env.ELEVENLABS_MODEL_ID?.trim() || "eleven_multilingual_v2";
    const spoken = toSpokenText(parsed.data.text, 1000);

    const elevenRes = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: spoken,
          model_id: modelId,
          voice_settings: {
            stability: 0.45,
            similarity_boost: 0.8,
            style: 0.25,
            use_speaker_boost: true,
          },
        }),
        cache: "no-store",
      }
    );

    if (!elevenRes.ok) {
      let msg = `ElevenLabs TTS returned HTTP ${elevenRes.status}`;
      try {
        const errJson = (await elevenRes.json()) as { detail?: { message?: string } | string };
        if (typeof errJson.detail === "string") msg = errJson.detail;
        else if (errJson.detail?.message) msg = errJson.detail.message;
      } catch {
        // ignore
      }
      return NextResponse.json(
        { error: msg, fallback: true },
        { status: elevenRes.status >= 400 && elevenRes.status < 500 ? 502 : elevenRes.status }
      );
    }

    const audioBuffer = await elevenRes.arrayBuffer();
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
        "X-Voice-Provider": "elevenlabs",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to synthesize speech.",
        fallback: true,
      },
      { status: 500 }
    );
  }
}
