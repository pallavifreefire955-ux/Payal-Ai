import type { ToolResultPayload } from "../types";

const cache = new Map<string, { expiresAt: number; payload: ToolResultPayload }>();
const CACHE_TTL_MS = 60_000;

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: {
        symbol?: string;
        shortName?: string;
        longName?: string;
        exchangeName?: string;
        currency?: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketDayHigh?: number;
        regularMarketDayLow?: number;
        fiftyTwoWeekHigh?: number;
        fiftyTwoWeekLow?: number;
        regularMarketVolume?: number;
      };
      indicators?: {
        quote?: Array<{
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
    error?: { description?: string };
  };
}

function normalizeSymbol(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[^A-Z0-9.\-^=]/g, "");
}

export async function getStockQuote(rawSymbol: string): Promise<ToolResultPayload> {
  const symbol = normalizeSymbol(rawSymbol);
  if (!symbol) {
    return {
      kind: "error",
      toolName: "get_stock_quote",
      error: "Please provide a valid ticker symbol (e.g., AAPL, NVDA, MSFT, RELIANCE.NS, TCS.NS).",
    };
  }

  const cached = cache.get(symbol);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol
    )}?interval=1d&range=1mo`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; PaayalAssistant/1.0)",
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Market data lookup failed for ${symbol} (HTTP ${res.status}).`);
    }

    const data = (await res.json()) as YahooChartResponse;
    const result = data.chart?.result?.[0];
    if (!result?.meta || typeof result.meta.regularMarketPrice !== "number") {
      throw new Error(
        data.chart?.error?.description ||
          `No quote found for "${symbol}". For Indian NSE stocks try adding .NS (e.g., RELIANCE.NS).`
      );
    }

    const meta = result.meta;
    const rawCloses = result.indicators?.quote?.[0]?.close || [];
    const closes = rawCloses.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    const volumes = (result.indicators?.quote?.[0]?.volume || []).filter(
      (v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0
    );

    const price = meta.regularMarketPrice ?? closes[closes.length - 1] ?? 0;
    const previousClose =
      closes.length >= 2
        ? closes[closes.length - 2]
        : meta.previousClose ?? meta.chartPreviousClose ?? price;
    const change = price - previousClose;
    const changePercent = previousClose > 0 ? (change / previousClose) * 100 : 0;

    const fiveDayRef = closes.length >= 6 ? closes[closes.length - 6] : closes[0] ?? previousClose;
    const fiveDayChangePercent = fiveDayRef > 0 ? ((price - fiveDayRef) / fiveDayRef) * 100 : undefined;

    const avgVolume =
      volumes.length > 0 ? Math.round(volumes.reduce((a, b) => a + b, 0) / volumes.length) : undefined;
    const volume = meta.regularMarketVolume ?? volumes[volumes.length - 1];

    const week52High = meta.fiftyTwoWeekHigh;
    const week52Low = meta.fiftyTwoWeekLow;
    let rangeNote = "";
    if (
      typeof week52High === "number" &&
      typeof week52Low === "number" &&
      week52High > week52Low
    ) {
      const pct = Math.max(0, Math.min(100, ((price - week52Low) / (week52High - week52Low)) * 100));
      rangeNote = `trading at ${pct.toFixed(0)}% of its 52-week range (${week52Low.toFixed(2)}–${week52High.toFixed(2)})`;
    }

    const sentiment: "bullish" | "bearish" | "neutral" =
      changePercent > 0.75 || (fiveDayChangePercent !== undefined && fiveDayChangePercent > 2.5)
        ? "bullish"
        : changePercent < -0.75 || (fiveDayChangePercent !== undefined && fiveDayChangePercent < -2.5)
          ? "bearish"
          : "neutral";

    const volRatio =
      volume && avgVolume && avgVolume > 0 ? volume / avgVolume : undefined;
    const parts: string[] = [
      `${change >= 0 ? "Up" : "Down"} ${Math.abs(changePercent).toFixed(2)}% on the session`,
    ];
    if (fiveDayChangePercent !== undefined) {
      parts.push(
        `5-day move of ${fiveDayChangePercent >= 0 ? "+" : ""}${fiveDayChangePercent.toFixed(2)}%`
      );
    }
    if (rangeNote) parts.push(rangeNote);
    if (volRatio !== undefined) {
      parts.push(
        volRatio > 1.3
          ? `volume running ${volRatio.toFixed(1)}x above the 1-month average`
          : volRatio < 0.7
            ? `lighter volume at ${volRatio.toFixed(1)}x average`
            : `volume near its 1-month average`
      );
    }

    const payload: ToolResultPayload = {
      kind: "stock_quote",
      symbol: meta.symbol || symbol,
      name: meta.shortName || meta.longName || symbol,
      exchange: meta.exchangeName || "Market",
      currency: meta.currency || "USD",
      price: Number(price.toFixed(2)),
      previousClose: Number(previousClose.toFixed(2)),
      change: Number(change.toFixed(2)),
      changePercent: Number(changePercent.toFixed(2)),
      dayHigh: meta.regularMarketDayHigh ? Number(meta.regularMarketDayHigh.toFixed(2)) : undefined,
      dayLow: meta.regularMarketDayLow ? Number(meta.regularMarketDayLow.toFixed(2)) : undefined,
      week52High: week52High ? Number(week52High.toFixed(2)) : undefined,
      week52Low: week52Low ? Number(week52Low.toFixed(2)) : undefined,
      volume,
      avgVolume,
      fiveDayChangePercent:
        fiveDayChangePercent !== undefined ? Number(fiveDayChangePercent.toFixed(2)) : undefined,
      sparkline: closes.slice(-20).map((n) => Number(n.toFixed(2))),
      sentiment,
      analysisSummary: `${parts.join(", ")}.`,
      disclaimer: "Informational market snapshot only — not financial or investment advice.",
      fetchedAt: new Date().toISOString(),
    };

    cache.set(symbol, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
    return payload;
  } catch (err) {
    return {
      kind: "error",
      toolName: "get_stock_quote",
      error: err instanceof Error ? err.message : `Could not fetch quote for ${symbol}.`,
      hint: "Use standard tickers like AAPL, NVDA, TSLA, MSFT, or append .NS for NSE India stocks (e.g. TCS.NS).",
    };
  }
}
