import { NextRequest, NextResponse } from "next/server";
import { getStockQuote } from "@/lib/tools/stocks";

export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get("symbol")?.trim() || "AAPL";
  const quote = await getStockQuote(symbol);
  return NextResponse.json({ quote });
}
