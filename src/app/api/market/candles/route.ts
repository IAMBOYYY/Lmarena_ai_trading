import { NextResponse } from "next/server";
import { getSymbolInfo, TIMEFRAME_MAP } from "@/lib/symbols";
import { resolveServerKeys } from "@/lib/key-headers";
import { resolveCandles } from "@/lib/market-providers";
import type { MarketProviderId, Timeframe } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_PROVIDERS: MarketProviderId[] = [
  "combined",
  "auto",
  "binance",
  "coingecko",
  "finnhub",
  "alphavantage",
  "twelvedata",
  "demo",
];

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const symbolParam = searchParams.get("symbol") || "BTCUSDT";
  const tfParam = (searchParams.get("timeframe") || "1h") as Timeframe;
  const providerParam = (searchParams.get("provider") || "combined") as MarketProviderId;

  const info = getSymbolInfo(symbolParam);
  const timeframe: Timeframe = TIMEFRAME_MAP[tfParam] ? tfParam : "1h";
  const provider: MarketProviderId = ALLOWED_PROVIDERS.includes(providerParam) ? providerParam : "combined";
  const keys = resolveServerKeys(req);

  const data = await resolveCandles(info, timeframe, provider, keys);
  return NextResponse.json(data);
}
