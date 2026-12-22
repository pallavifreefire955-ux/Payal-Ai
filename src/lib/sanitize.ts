/**
 * Clean assistant text so ElevenLabs TTS sounds natural and never reads
 * raw markdown symbols, code ticks, or full URLs aloud.
 */
export function toSpokenText(input: string, maxChars = 750): string {
  let out = input
    // Strip fenced code blocks
    .replace(/```[\s\S]*?```/g, " ")
    // Replace markdown links [label](url) with label
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1")
    // Remove bare URLs
    .replace(/https?:\/\/\S+/g, "")
    // Strip bold/italic/heading/code markdown markers
    .replace(/[#*_~`>]+/g, "")
    // Convert bullet markers to pauses
    .replace(/^\s*[-•]\s+/gm, ". ")
    // Strip common symbol clutter
    .replace(/[|]/g, ", ")
    // Collapse whitespace
    .replace(/\s+/g, " ")
    .trim();

  if (out.length > maxChars) {
    const sliced = out.slice(0, maxChars);
    const lastStop = Math.max(
      sliced.lastIndexOf(". "),
      sliced.lastIndexOf("! "),
      sliced.lastIndexOf("? ")
    );
    out = lastStop > maxChars * 0.5 ? sliced.slice(0, lastStop + 1) : sliced.trimEnd() + "...";
  }

  return out;
}

export function maskTail(value: string | undefined | null, visible = 4): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length <= visible) return "••••";
  return `••••${trimmed.slice(-visible)}`;
}

export function formatCompactNumber(n: number): string {
  if (!Number.isFinite(n)) return "0";
  if (Math.abs(n) >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}
