import crypto from "crypto";
import { mkdir, readFile, rename, writeFile } from "fs/promises";
import path from "path";
import type { MemoryCategory, MemoryFact } from "./types";

const MEMORY_KEY = "paayal:memories:v1";

export type MemoryBackend = "file" | "upstash" | "ephemeral-tmp";

function getUpstashCreds(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) return { url: url.replace(/\/$/, ""), token };
  return null;
}

export function getMemoryBackend(): MemoryBackend {
  if (getUpstashCreds()) return "upstash";
  if (process.env.VERCEL === "1") return "ephemeral-tmp";
  return "file";
}

function getMemoryFilePath(): string {
  if (process.env.MEMORY_FILE_PATH) return process.env.MEMORY_FILE_PATH;
  if (process.env.VERCEL === "1") return path.join("/tmp", "paayal-memory.json");
  return path.join(process.cwd(), "data", "memory.json");
}

function normalizeCategory(cat?: string): MemoryCategory {
  const allowed: MemoryCategory[] = [
    "profile",
    "preference",
    "goal",
    "project",
    "schedule",
    "finance",
    "other",
  ];
  if (cat && allowed.includes(cat as MemoryCategory)) return cat as MemoryCategory;
  return "other";
}

function slugKey(key: string): string {
  return key
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
}

export async function listMemories(): Promise<MemoryFact[]> {
  const upstash = getUpstashCreds();
  if (upstash) {
    try {
      const res = await fetch(`${upstash.url}/get/${encodeURIComponent(MEMORY_KEY)}`, {
        headers: { Authorization: `Bearer ${upstash.token}` },
        cache: "no-store",
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { result?: string | null };
      if (!data.result) return [];
      const parsed = JSON.parse(data.result);
      return Array.isArray(parsed) ? (parsed as MemoryFact[]) : [];
    } catch {
      return [];
    }
  }

  try {
    const raw = await readFile(/*turbopackIgnore: true*/ getMemoryFilePath(), "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MemoryFact[]) : [];
  } catch {
    return [];
  }
}

async function persistMemories(items: MemoryFact[]): Promise<void> {
  const sorted = [...items].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
  const upstash = getUpstashCreds();
  if (upstash) {
    const res = await fetch(`${upstash.url}/set/${encodeURIComponent(MEMORY_KEY)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${upstash.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(sorted),
    });
    if (!res.ok) {
      throw new Error(`Upstash memory write failed (${res.status})`);
    }
    return;
  }

  const filePath = getMemoryFilePath();
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  await writeFile(tmpPath, JSON.stringify(sorted, null, 2), "utf-8");
  await rename(tmpPath, filePath);
}

export async function upsertMemory(input: {
  key: string;
  value: string;
  category?: string;
  source?: "user" | "assistant";
}): Promise<MemoryFact> {
  const key = input.key.trim().slice(0, 100);
  const value = input.value.trim().slice(0, 600);
  if (!key || !value) {
    throw new Error("Both memory key and value are required.");
  }

  const items = await listMemories();
  const normalized = slugKey(key);
  const now = new Date().toISOString();
  const existingIdx = items.findIndex((m) => slugKey(m.key) === normalized);

  let saved: MemoryFact;
  if (existingIdx >= 0) {
    saved = {
      ...items[existingIdx],
      key,
      value,
      category: input.category ? normalizeCategory(input.category) : items[existingIdx].category,
      source: input.source || items[existingIdx].source,
      updatedAt: now,
    };
    items[existingIdx] = saved;
  } else {
    saved = {
      id: crypto.randomUUID(),
      key,
      value,
      category: normalizeCategory(input.category),
      source: input.source || "user",
      createdAt: now,
      updatedAt: now,
    };
    items.unshift(saved);
  }

  await persistMemories(items);
  return saved;
}

export async function updateMemoryById(
  id: string,
  patch: { key?: string; value?: string; category?: string }
): Promise<MemoryFact | null> {
  const items = await listMemories();
  const idx = items.findIndex((m) => m.id === id);
  if (idx < 0) return null;

  const updated: MemoryFact = {
    ...items[idx],
    key: patch.key ? patch.key.trim().slice(0, 100) : items[idx].key,
    value: patch.value ? patch.value.trim().slice(0, 600) : items[idx].value,
    category: patch.category ? normalizeCategory(patch.category) : items[idx].category,
    updatedAt: new Date().toISOString(),
  };
  items[idx] = updated;
  await persistMemories(items);
  return updated;
}

export async function deleteMemoryById(id: string): Promise<MemoryFact | null> {
  const items = await listMemories();
  const idx = items.findIndex((m) => m.id === id);
  if (idx < 0) return null;
  const [removed] = items.splice(idx, 1);
  await persistMemories(items);
  return removed;
}

export async function deleteMemoryByQuery(query: string): Promise<MemoryFact | null> {
  const q = query.toLowerCase().trim();
  if (!q) return null;
  const items = await listMemories();
  const idx = items.findIndex(
    (m) =>
      m.id === query ||
      m.key.toLowerCase() === q ||
      slugKey(m.key) === slugKey(q) ||
      m.key.toLowerCase().includes(q) ||
      m.value.toLowerCase().includes(q)
  );
  if (idx < 0) return null;
  const [removed] = items.splice(idx, 1);
  await persistMemories(items);
  return removed;
}

/**
 * Merge client-mirrored memories when running on ephemeral serverless storage
 * so facts survive Vercel cold starts without duplicating entries.
 */
export async function mergeClientMemories(clientFacts: unknown): Promise<MemoryFact[]> {
  const serverFacts = await listMemories();
  if (!Array.isArray(clientFacts) || clientFacts.length === 0) return serverFacts;
  if (getMemoryBackend() !== "ephemeral-tmp") return serverFacts;

  const map = new Map<string, MemoryFact>();
  for (const f of serverFacts) map.set(slugKey(f.key), f);
  let changed = false;

  for (const raw of clientFacts) {
    if (!raw || typeof raw !== "object") continue;
    const f = raw as Partial<MemoryFact>;
    if (!f.key || !f.value || typeof f.key !== "string" || typeof f.value !== "string") continue;
    const k = slugKey(f.key);
    const existing = map.get(k);
    if (!existing) {
      map.set(k, {
        id: typeof f.id === "string" && f.id ? f.id : crypto.randomUUID(),
        key: f.key.slice(0, 100),
        value: f.value.slice(0, 600),
        category: normalizeCategory(f.category),
        source: f.source === "assistant" ? "assistant" : "user",
        createdAt: typeof f.createdAt === "string" ? f.createdAt : new Date().toISOString(),
        updatedAt: typeof f.updatedAt === "string" ? f.updatedAt : new Date().toISOString(),
      });
      changed = true;
    }
  }

  const merged = Array.from(map.values());
  if (changed) {
    try {
      await persistMemories(merged);
    } catch {
      // non-fatal on read-only environments
    }
  }
  return merged;
}

export function formatMemoriesForPrompt(memories: MemoryFact[]): string {
  if (memories.length === 0) {
    return "No long-term facts about the user have been saved yet.";
  }
  const lines = memories
    .slice(0, 80)
    .map((m) => `- [${m.category}] ${m.key}: ${m.value}`);
  return lines.join("\n");
}
