import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserConfig } from "@/lib/config-store";
import { runPaayalChat } from "@/lib/gemini";
import { listMemories, mergeClientMemories } from "@/lib/memory-store";

const requestSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(4000),
      })
    )
    .optional()
    .default([]),
  clientMemories: z.array(z.unknown()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid chat request.", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const config = await getUserConfig();
    const memories =
      parsed.data.clientMemories && parsed.data.clientMemories.length > 0
        ? await mergeClientMemories(parsed.data.clientMemories)
        : await listMemories();

    const turn = await runPaayalChat({
      message: parsed.data.message,
      history: parsed.data.history,
      config,
      memories,
    });

    const latestMemories = await listMemories();

    return NextResponse.json({
      reply: turn.reply,
      spokenText: turn.spokenText,
      toolCalls: turn.toolCalls,
      modelUsed: turn.modelUsed,
      memoriesUpdated: turn.memoriesUpdated,
      memories: latestMemories,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error in Paayal chat API.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
