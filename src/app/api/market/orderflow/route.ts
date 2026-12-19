import { NextResponse } from "next/server";
import { getSymbolInfo } from "@/lib/symbols";
import { resolveOrderFlow } from "@/lib/orderflow";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const symbol = searchParams.get("symbol") || "BTCUSDT";
  const provider = searchParams.get("provider") || "combined";
  const px = Number(searchParams.get("price"));
  const midPrice = Number.isFinite(px) && px > 0 ? px : undefined;

  const info = getSymbolInfo(symbol);
  const flow = await resolveOrderFlow(info, provider === "demo", midPrice);
  return NextResponse.json(flow);
}
