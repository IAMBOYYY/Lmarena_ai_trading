import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveServerKeys } from "@/lib/key-headers";

export const dynamic = "force-dynamic";

const testSchema = z.object({
  provider: z.enum([
    "binance",
    "coingecko",
    "finnhub",
    "alphavantage",
    "twelvedata",
    "alpaca",
    "gemini",
    "groq",
    "openrouter",
    "openai",
    "newsapi",
    "gnews",
    "cryptocompare",
  ]),
  key: z.string().optional(),
  secret: z.string().optional(),
  baseUrl: z.string().optional(),
});

async function safeFetch(url: string, init?: RequestInit): Promise<Response> {
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(5000),
    cache: "no-store",
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = testSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, message: "Invalid test request." }, { status: 400 });
    }

    const { provider, key: overrideKey, secret: overrideSecret, baseUrl: overrideBase } = parsed.data;
    const serverKeys = resolveServerKeys(req);
    const start = Date.now();

    if (provider === "binance") {
      const res = await safeFetch("https://data-api.binance.vision/api/v3/ticker/price?symbol=BTCUSDT");
      if (!res.ok) return NextResponse.json({ ok: false, message: `Binance HTTP ${res.status}` });
      const data = (await res.json()) as { price?: string };
      return NextResponse.json({
        ok: true,
        latencyMs: Date.now() - start,
        message: `Connected to Binance Public! Live BTC price: $${Number(data.price).toLocaleString()}`,
      });
    }

    if (provider === "coingecko") {
      const k = overrideKey?.trim() || serverKeys.coingeckoApiKey;
      const headers: Record<string, string> = {};
      if (k) headers["x-cg-demo-api-key"] = k;
      const res = await safeFetch("https://api.coingecko.com/api/v3/ping", { headers });
      if (!res.ok) return NextResponse.json({ ok: false, message: `CoinGecko HTTP ${res.status}` });
      return NextResponse.json({
        ok: true,
        latencyMs: Date.now() - start,
        message: k ? "CoinGecko Demo API key is valid and reachable." : "CoinGecko public endpoint is reachable.",
      });
    }

    if (provider === "finnhub") {
      const k = overrideKey?.trim() || serverKeys.finnhubApiKey;
      if (!k) return NextResponse.json({ ok: false, message: "Please enter a Finnhub API key first." });
      const res = await safeFetch(`https://finnhub.io/api/v1/quote?symbol=AAPL&token=${encodeURIComponent(k)}`);
      if (res.status === 401 || res.status === 403) {
        return NextResponse.json({ ok: false, message: "Invalid Finnhub API key." });
      }
      if (!res.ok) return NextResponse.json({ ok: false, message: `Finnhub HTTP ${res.status}` });
      const data = (await res.json()) as { c?: number };
      return NextResponse.json({
        ok: true,
        latencyMs: Date.now() - start,
        message: `Finnhub connected! AAPL quote: $${Number(data.c ?? 0).toFixed(2)}`,
      });
    }

    if (provider === "alphavantage") {
      const k = overrideKey?.trim() || serverKeys.alphaVantageApiKey;
      if (!k) return NextResponse.json({ ok: false, message: "Please enter an Alpha Vantage API key first." });
      const res = await safeFetch(
        `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=IBM&apikey=${encodeURIComponent(k)}`
      );
      if (!res.ok) return NextResponse.json({ ok: false, message: `Alpha Vantage HTTP ${res.status}` });
      const data = (await res.json()) as Record<string, unknown>;
      if (typeof data["Error Message"] === "string") {
        return NextResponse.json({ ok: false, message: data["Error Message"] });
      }
      if (typeof data["Information"] === "string") {
        return NextResponse.json({ ok: false, message: data["Information"] });
      }
      return NextResponse.json({
        ok: true,
        latencyMs: Date.now() - start,
        message: "Alpha Vantage API key verified!",
      });
    }

    if (provider === "twelvedata") {
      const k = overrideKey?.trim() || serverKeys.twelveDataApiKey;
      if (!k) return NextResponse.json({ ok: false, message: "Please enter a Twelve Data API key first." });
      const res = await safeFetch(
        `https://api.twelvedata.com/price?symbol=AAPL&apikey=${encodeURIComponent(k)}`
      );
      const data = (await res.json()) as { status?: string; message?: string; price?: string };
      if (data.status === "error" || !data.price) {
        return NextResponse.json({ ok: false, message: data.message || "Invalid Twelve Data API key." });
      }
      return NextResponse.json({
        ok: true,
        latencyMs: Date.now() - start,
        message: `Twelve Data connected! AAPL price: $${Number(data.price).toFixed(2)}`,
      });
    }

    if (provider === "alpaca") {
      const k = overrideKey?.trim() || serverKeys.alpacaApiKey;
      const s = overrideSecret?.trim() || serverKeys.alpacaApiSecret;
      const base = (overrideBase?.trim() || serverKeys.alpacaBaseUrl || "https://paper-api.alpaca.markets").replace(
        /\/$/,
        ""
      );
      if (!k || !s) {
        return NextResponse.json({ ok: false, message: "Enter both Alpaca API Key and Secret Key." });
      }
      const res = await safeFetch(`${base}/v2/account`, {
        headers: {
          "APCA-API-KEY-ID": k,
          "APCA-API-SECRET-KEY": s,
        },
      });
      if (!res.ok) return NextResponse.json({ ok: false, message: `Alpaca HTTP ${res.status} — check key/secret.` });
      const acc = (await res.json()) as { equity?: string; buying_power?: string; status?: string };
      return NextResponse.json({
        ok: true,
        latencyMs: Date.now() - start,
        message: `Alpaca connected (${acc.status})! Equity: $${Number(acc.equity ?? 0).toLocaleString()}`,
      });
    }

    if (provider === "gemini") {
      const k = overrideKey?.trim() || serverKeys.geminiApiKey;
      if (!k) return NextResponse.json({ ok: false, message: "Please enter a Gemini API key first." });
      const res = await safeFetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(k)}`
      );
      if (!res.ok) return NextResponse.json({ ok: false, message: `Gemini HTTP ${res.status} — check key.` });
      return NextResponse.json({
        ok: true,
        latencyMs: Date.now() - start,
        message: "Google Gemini API key verified!",
      });
    }

    if (provider === "groq") {
      const k = overrideKey?.trim() || serverKeys.groqApiKey;
      if (!k) return NextResponse.json({ ok: false, message: "Please enter a Groq API key first." });
      const res = await safeFetch("https://api.groq.com/openai/v1/models", {
        headers: { Authorization: `Bearer ${k}` },
      });
      if (!res.ok) return NextResponse.json({ ok: false, message: `Groq HTTP ${res.status} — check key.` });
      return NextResponse.json({
        ok: true,
        latencyMs: Date.now() - start,
        message: "Groq API key verified!",
      });
    }

    if (provider === "openrouter") {
      const k = overrideKey?.trim() || serverKeys.openrouterApiKey;
      if (!k) return NextResponse.json({ ok: false, message: "Please enter an OpenRouter API key first." });
      const res = await safeFetch("https://openrouter.ai/api/v1/models", {
        headers: { Authorization: `Bearer ${k}` },
      });
      if (!res.ok) return NextResponse.json({ ok: false, message: `OpenRouter HTTP ${res.status} — check key.` });
      return NextResponse.json({
        ok: true,
        latencyMs: Date.now() - start,
        message: "OpenRouter API key verified!",
      });
    }

    if (provider === "openai") {
      const k = overrideKey?.trim() || serverKeys.openaiApiKey;
      if (!k) return NextResponse.json({ ok: false, message: "Please enter an OpenAI API key first." });
      const res = await safeFetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${k}` },
      });
      if (!res.ok) return NextResponse.json({ ok: false, message: `OpenAI HTTP ${res.status} — check key.` });
      return NextResponse.json({
        ok: true,
        latencyMs: Date.now() - start,
        message: "OpenAI API key verified!",
      });
    }

    if (provider === "newsapi") {
      const k = overrideKey?.trim() || serverKeys.newsApiKey;
      if (!k) return NextResponse.json({ ok: false, message: "Please enter a NewsAPI key first." });
      const res = await safeFetch(`https://newsapi.org/v2/top-headlines?category=business&pageSize=1&apiKey=${encodeURIComponent(k)}`);
      if (!res.ok) return NextResponse.json({ ok: false, message: `NewsAPI HTTP ${res.status} — check key.` });
      return NextResponse.json({ ok: true, latencyMs: Date.now() - start, message: "NewsAPI key verified!" });
    }

    if (provider === "gnews") {
      const k = overrideKey?.trim() || serverKeys.gnewsApiKey;
      if (!k) return NextResponse.json({ ok: false, message: "Please enter a GNews API key first." });
      const res = await safeFetch(`https://gnews.io/api/v4/top-headlines?category=business&max=1&apikey=${encodeURIComponent(k)}`);
      if (!res.ok) return NextResponse.json({ ok: false, message: `GNews HTTP ${res.status} — check key.` });
      return NextResponse.json({ ok: true, latencyMs: Date.now() - start, message: "GNews API key verified!" });
    }

    if (provider === "cryptocompare") {
      const k = overrideKey?.trim() || serverKeys.cryptocompareApiKey;
      const headers: Record<string, string> = k ? { authorization: `Apikey ${k}` } : {};
      const res = await safeFetch("https://min-api.cryptocompare.com/data/v2/news/?lang=EN", { headers });
      if (!res.ok) return NextResponse.json({ ok: false, message: `CryptoCompare HTTP ${res.status}` });
      return NextResponse.json({
        ok: true,
        latencyMs: Date.now() - start,
        message: k ? "CryptoCompare API key verified!" : "CryptoCompare public news endpoint reachable!",
      });
    }

    return NextResponse.json({ ok: false, message: "Unknown provider." }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    return NextResponse.json({
      ok: false,
      message: `Unable to reach upstream API from this environment (${msg}). On Vercel deployment this will connect directly.`,
    });
  }
}
