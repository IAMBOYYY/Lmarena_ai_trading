import { NextResponse } from "next/server";
import { getSymbolInfo } from "@/lib/symbols";
import { resolveServerKeys } from "@/lib/key-headers";
import { resolveMarketNews } from "@/lib/news-providers";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const symbol = searchParams.get("symbol") || "BTCUSDT";
  const info = getSymbolInfo(symbol);
  const keys = resolveServerKeys(req);
  const news = await resolveMarketNews(info, keys);
  return NextResponse.json(news);
}
