import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getMemoryBackend,
  listMemories,
  upsertMemory,
} from "@/lib/memory-store";

const createSchema = z.object({
  key: z.string().trim().min(1).max(100),
  value: z.string().trim().min(1).max(600),
  category: z
    .enum(["profile", "preference", "goal", "project", "schedule", "finance", "other"])
    .optional(),
});

export async function GET() {
  const memories = await listMemories();
  return NextResponse.json({
    memories,
    backend: getMemoryBackend(),
    count: memories.length,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid key and value.", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const fact = await upsertMemory({
      key: parsed.data.key,
      value: parsed.data.value,
      category: parsed.data.category,
      source: "user",
    });
    const memories = await listMemories();
    return NextResponse.json({ fact, memories, backend: getMemoryBackend() }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save memory." },
      { status: 500 }
    );
  }
}
