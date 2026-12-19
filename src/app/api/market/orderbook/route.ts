import { NextResponse } from "next/server";
import { getSymbolInfo } from "@/lib/symbols";
import { resolveOrderBook } from "@/lib/market-providers";
import type { MarketProviderId } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const symbolParam = searchParams.get("symbol") || "BTCUSDT";
  const provider = (searchParams.get("provider") || "auto") as MarketProviderId;
  const priceParam = Number(searchParams.get("price"));
  const midPrice = Number.isFinite(priceParam) && priceParam > 0 ? priceParam : undefined;

  const info = getSymbolInfo(symbolParam);
  const book = await resolveOrderBook(info, provider, midPrice);
  return NextResponse.json(book);
}
