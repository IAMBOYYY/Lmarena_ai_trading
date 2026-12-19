import { NextResponse } from "next/server";
import { SYMBOLS, getSymbolInfo } from "@/lib/symbols";
import { resolveServerKeys } from "@/lib/key-headers";
import { resolveQuotes } from "@/lib/market-providers";
import type { MarketProviderId } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const symbolsParam = searchParams.get("symbols");
  const provider = (searchParams.get("provider") || "auto") as MarketProviderId;
  const keys = resolveServerKeys(req);

  const targetSymbols = symbolsParam
    ? symbolsParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 24)
        .map((s) => getSymbolInfo(s))
    : SYMBOLS;

  const result = await resolveQuotes(targetSymbols, provider, keys);
  return NextResponse.json({
    ...result,
    updatedAt: Date.now(),
  });
}
