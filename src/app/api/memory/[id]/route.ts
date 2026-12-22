import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteMemoryById,
  listMemories,
  updateMemoryById,
} from "@/lib/memory-store";

const updateSchema = z.object({
  key: z.string().trim().min(1).max(100).optional(),
  value: z.string().trim().min(1).max(600).optional(),
  category: z
    .enum(["profile", "preference", "goal", "project", "schedule", "finance", "other"])
    .optional(),
});

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload.", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const updated = await updateMemoryById(id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "Memory not found." }, { status: 404 });
    }
    const memories = await listMemories();
    return NextResponse.json({ fact: updated, memories });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update memory." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const removed = await deleteMemoryById(id);
  if (!removed) {
    return NextResponse.json({ error: "Memory not found." }, { status: 404 });
  }
  const memories = await listMemories();
  return NextResponse.json({ removed, memories });
}
