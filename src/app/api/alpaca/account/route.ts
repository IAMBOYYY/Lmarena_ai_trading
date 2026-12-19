import { NextResponse } from "next/server";
import { resolveServerKeys } from "@/lib/key-headers";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const keys = resolveServerKeys(req);
  if (!keys.alpacaApiKey || !keys.alpacaApiSecret) {
    return NextResponse.json({
      connected: false,
      message: "Alpaca API key & secret not configured.",
    });
  }

  try {
    const base = (keys.alpacaBaseUrl || "https://paper-api.alpaca.markets").replace(/\/$/, "");
    const res = await fetch(`${base}/v2/account`, {
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
      headers: {
        "APCA-API-KEY-ID": keys.alpacaApiKey,
        "APCA-API-SECRET-KEY": keys.alpacaApiSecret,
      },
    });
    if (!res.ok) {
      return NextResponse.json({ connected: false, message: `Alpaca HTTP ${res.status}` });
    }
    const account = (await res.json()) as {
      id: string;
      status: string;
      currency: string;
      cash: string;
      equity: string;
      buying_power: string;
      portfolio_value: string;
    };
    return NextResponse.json({
      connected: true,
      account: {
        status: account.status,
        currency: account.currency,
        cash: Number(account.cash),
        equity: Number(account.equity),
        buyingPower: Number(account.buying_power),
        portfolioValue: Number(account.portfolio_value),
      },
    });
  } catch (err) {
    return NextResponse.json({
      connected: false,
      message: err instanceof Error ? err.message : "Failed to reach Alpaca API",
    });
  }
}
