import crypto from "crypto";
import { formatMemoriesForPrompt } from "./memory-store";
import { toSpokenText } from "./sanitize";
import { dispatchTool, GEMINI_FUNCTION_DECLARATIONS } from "./tools";
import type { MemoryFact, ToolCallRecord, UserConfig } from "./types";

interface GeminiPart {
  text?: string;
  functionCall?: {
    name: string;
    args?: Record<string, unknown>;
  };
  functionResponse?: {
    name: string;
    response: Record<string, unknown>;
  };
}

interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

interface GeminiApiResponse {
  candidates?: Array<{
    content?: {
      role?: "model";
      parts?: GeminiPart[];
    };
    finishReason?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface PaayalTurnResult {
  reply: string;
  spokenText: string;
  toolCalls: ToolCallRecord[];
  modelUsed: string;
  memoriesUpdated: number;
}

function buildSystemInstruction(config: UserConfig, memories: MemoryFact[]): string {
  const now = new Date();
  let localTime = now.toISOString();
  try {
    localTime = new Intl.DateTimeFormat("en-IN", {
      timeZone: config.timezone || "Asia/Kolkata",
      dateStyle: "full",
      timeStyle: "medium",
    }).format(now);
  } catch {
    // keep ISO fallback
  }

  return [
    `You are Paayal, a sharp, warm, futuristic personal voice AI assistant.`,
    config.userName ? `You are assisting ${config.userName}.` : "",
    `Current date & time (${config.timezone || "Asia/Kolkata"}): ${localTime}.`,
    ``,
    `STYLE & VOICE RULES:`,
    `- Speak naturally, concisely, and directly — your reply will be read aloud via ElevenLabs TTS.`,
    `- Aim for 2 to 4 crisp sentences for spoken clarity unless the user asks for deep detail or upload ideas.`,
    `- Avoid markdown tables, heavy formatting, or raw URLs in the spoken text.`,
    `- When presenting stock quotes or analysis, ALWAYS add a brief reminder that it is informational only and not financial advice.`,
    `- Never invent tool data. If a tool reports missing credentials or an error, explain it honestly in plain English and mention what setting needs attention.`,
    `- When the user shares a lasting personal fact (name, goal, preference, YouTube niche, project, city, schedule rule, watchlist), proactively call \`remember_fact\` to store it in long-term memory.`,
    `- When creating a calendar event without OAuth write access, clearly say you prepared a one-click Google Calendar quick-add link.`,
    `- For YouTube upload ideas, call \`suggest_youtube_upload_ideas\` first so ideas are grounded in real stats and audience comments when available, then deliver 3 punchy video concepts with titles & hooks.`,
    ``,
    `LONG-TERM MEMORY ABOUT THE USER (recall and use naturally whenever relevant):`,
    formatMemoriesForPrompt(memories),
  ]
    .filter(Boolean)
    .join("\n");
}

function candidateModels(): string[] {
  const preferred = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
  return Array.from(
    new Set([
      preferred,
      "gemini-3.1-flash-lite",
      "gemini-3-flash-preview",
      "gemini-flash-lite-latest",
      "gemini-flash-latest",
    ])
  );
}

async function callGeminiOnce(
  model: string,
  apiKey: string,
  body: Record<string, unknown>
): Promise<{ ok: true; data: GeminiApiResponse } | { ok: false; status: number; message: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!res.ok) {
    let msg = `Gemini API returned HTTP ${res.status}`;
    try {
      const err = (await res.json()) as GeminiApiResponse;
      if (err.error?.message) msg = err.error.message;
    } catch {
      // ignore
    }
    return { ok: false, status: res.status, message: msg };
  }

  const data = (await res.json()) as GeminiApiResponse;
  return { ok: true, data };
}

export async function runPaayalChat(params: {
  message: string;
  history: ChatHistoryItem[];
  config: UserConfig;
  memories: MemoryFact[];
}): Promise<PaayalTurnResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured. Add it to .env.local or Vercel environment variables.");
  }

  const systemText = buildSystemInstruction(params.config, params.memories);
  const contents: GeminiContent[] = params.history.slice(-12).map((h) => ({
    role: h.role === "assistant" ? "model" : "user",
    parts: [{ text: h.content }],
  }));
  contents.push({
    role: "user",
    parts: [{ text: params.message }],
  });

  const models = candidateModels();
  let activeModel = models[0];
  const toolCalls: ToolCallRecord[] = [];
  let memoriesUpdated = 0;

  for (let round = 0; round < 5; round++) {
    const requestBody = {
      systemInstruction: { parts: [{ text: systemText }] },
      contents,
      tools: [{ functionDeclarations: GEMINI_FUNCTION_DECLARATIONS }],
      generationConfig: {
        temperature: 0.65,
        maxOutputTokens: 1024,
      },
    };

    let result: Awaited<ReturnType<typeof callGeminiOnce>> | null = null;
    const tryModels = round === 0 ? models : Array.from(new Set([activeModel, ...models]));
    for (const m of tryModels) {
      result = await callGeminiOnce(m, apiKey, requestBody);
      if (result.ok) {
        activeModel = m;
        break;
      }
      const retryable =
        result.status === 404 ||
        result.status === 429 ||
        result.status === 500 ||
        result.status === 503 ||
        /model.*not found|not supported|high demand|overload|unavailable/i.test(result.message);
      if (!retryable) {
        break;
      }
    }

    if (!result || !result.ok) {
      const msg = result && !result.ok ? result.message : "Failed to reach Gemini API.";
      const isAuthIssue = result && !result.ok && (result.status === 400 || result.status === 401 || result.status === 403);
      throw new Error(
        isAuthIssue
          ? `${msg} (Verify that GEMINI_API_KEY is a valid Google AI Studio / Generative Language API key with the Generative Language API enabled.)`
          : msg
      );
    }

    const parts = result.data.candidates?.[0]?.content?.parts || [];
    const fnCalls = parts.filter((p) => p.functionCall && p.functionCall.name);

    if (fnCalls.length === 0) {
      const text = parts
        .map((p) => p.text || "")
        .join("\n")
        .trim();
      const reply = text || "I ran that check, let me know what you'd like to do next.";
      return {
        reply,
        spokenText: toSpokenText(reply),
        toolCalls,
        modelUsed: activeModel,
        memoriesUpdated,
      };
    }

    // Preserve exact model turn including functionCall parts
    contents.push({
      role: "model",
      parts,
    });

    const responseParts: GeminiPart[] = [];
    for (const part of fnCalls) {
      const fc = part.functionCall!;
      const args = (fc.args && typeof fc.args === "object" ? fc.args : {}) as Record<string, unknown>;
      const t0 = Date.now();
      const toolResult = await dispatchTool(fc.name, args, params.config);
      const durationMs = Date.now() - t0;

      if (
        toolResult.kind === "memory_update" &&
        (toolResult.action === "saved" || toolResult.action === "forgotten") &&
        toolResult.fact
      ) {
        memoriesUpdated += 1;
      }

      toolCalls.push({
        id: crypto.randomUUID(),
        name: fc.name,
        args,
        result: toolResult,
        durationMs,
      });

      responseParts.push({
        functionResponse: {
          name: fc.name,
          response: { result: toolResult },
        },
      });
    }

    contents.push({
      role: "user",
      parts: responseParts,
    });
  }

  const fallbackReply = "I completed the requested actions. Check the activity panel for full details.";
  return {
    reply: fallbackReply,
    spokenText: fallbackReply,
    toolCalls,
    modelUsed: activeModel,
    memoriesUpdated,
  };
}
