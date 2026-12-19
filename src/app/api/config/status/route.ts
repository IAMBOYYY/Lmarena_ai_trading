import { NextResponse } from "next/server";
import type { EnvStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const status: EnvStatus = {
    alphaVantage: Boolean(process.env.ALPHA_VANTAGE_API_KEY?.trim()),
    finnhub: Boolean(process.env.FINNHUB_API_KEY?.trim()),
    twelveData: Boolean(process.env.TWELVE_DATA_API_KEY?.trim()),
    coingecko: Boolean(process.env.COINGECKO_API_KEY?.trim()),
    alpaca: Boolean(process.env.ALPACA_API_KEY?.trim() && process.env.ALPACA_API_SECRET?.trim()),
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    groq: Boolean(process.env.GROQ_API_KEY?.trim()),
    openrouter: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
    openai: Boolean(process.env.OPENAI_API_KEY?.trim()),
    newsApi: Boolean(process.env.NEWS_API_KEY?.trim()),
    gnews: Boolean(process.env.GNEWS_API_KEY?.trim()),
    cryptocompare: Boolean(process.env.CRYPTOCOMPARE_API_KEY?.trim()),
    runtime: process.env.VERCEL ? `Vercel (${process.env.VERCEL_REGION || "global"})` : "Local / Sandbox",
  };
  return NextResponse.json(status);
}
