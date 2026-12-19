import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveServerKeys } from "@/lib/key-headers";
import { computeTechnicalSignal } from "@/lib/indicators";
import type { AiProviderId, Candle, TechnicalSignal } from "@/lib/types";

export const dynamic = "force-dynamic";

const analyzeSchema = z.object({
  symbol: z.string().min(1).max(20),
  timeframe: z.string().min(1).max(6),
  provider: z.enum(["builtin", "gemini", "groq", "openrouter", "openai"]).default("builtin"),
  candles: z
    .array(
      z.object({
        time: z.number(),
        open: z.number(),
        high: z.number(),
        low: z.number(),
        close: z.number(),
        volume: z.number().default(0),
      })
    )
    .min(2)
    .max(300),
});

function buildBuiltinSummary(symbol: string, timeframe: string, tech: TechnicalSignal, lastPrice: number): string {
  const parts: string[] = [
    `${symbol} (${timeframe}) shows a ${tech.trend.toLowerCase()} bias with a ${tech.signal} rating (score ${tech.score >= 0 ? "+" : ""}${tech.score}/100, ${tech.confidence}% confidence).`,
  ];
  if (tech.rsi14 !== null) {
    parts.push(`RSI(14) is ${tech.rsi14.toFixed(1)}.`);
  }
  parts.push(
    `Key structure sits between support $${tech.support.toFixed(2)} and resistance $${tech.resistance.toFixed(2)} vs current $${lastPrice.toFixed(2)}.`
  );
  if (tech.atr14 !== null) {
    parts.push(`Suggested ATR(14) risk buffer is ~$${(tech.atr14 * 1.5).toFixed(2)}.`);
  }
  parts.push("Educational signal only — always apply position sizing and paper-test first.");
  return parts.join(" ");
}

function buildLlmPrompt(symbol: string, timeframe: string, tech: TechnicalSignal, candles: Candle[]): string {
  const last = candles[candles.length - 1];
  const recent = candles.slice(-10).map((c) => `O:${c.open} H:${c.high} L:${c.low} C:${c.close}`).join(" | ");
  return `You are a concise, risk-aware quantitative trading analyst inside a paper trading dashboard.
Analyze ${symbol} on the ${timeframe} timeframe using these computed indicators and recent candles:
- Current price: ${last.close}
- Technical score: ${tech.score}/100 (${tech.signal}, ${tech.confidence}% confidence)
- Trend: ${tech.trend}
- RSI(14): ${tech.rsi14?.toFixed(2) ?? "n/a"}
- EMA(9): ${tech.ema9?.toFixed(2) ?? "n/a"}, EMA(21): ${tech.ema21?.toFixed(2) ?? "n/a"}, SMA(50): ${tech.sma50?.toFixed(2) ?? "n/a"}
- MACD histogram: ${tech.macd?.histogram.toFixed(4) ?? "n/a"}
- Support (30-bar): ${tech.support.toFixed(4)}, Resistance (30-bar): ${tech.resistance.toFixed(4)}
- ATR(14): ${tech.atr14?.toFixed(4) ?? "n/a"}
- Last 10 bars: ${recent}

Respond in 4 concise sentences max:
1) Bias & conviction
2) Key trigger level / invalidation level
3) Suggested paper-trade setup (entry zone & risk)
4) One brief risk note.`;
}

async function callOpenAiCompatible(
  url: string,
  apiKey: string,
  model: string,
  prompt: string,
  extraHeaders?: Record<string, string>
): Promise<string> {
  const res = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(9000),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...(extraHeaders ?? {}),
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: "You provide concise technical trading commentary for paper trading." },
        { role: "user", content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 260,
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("Empty LLM response");
  return text;
}

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const parsed = analyzeSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid analysis payload" }, { status: 400 });
    }

    const { symbol, timeframe, provider, candles } = parsed.data;
    const keys = resolveServerKeys(req);
    const technical = computeTechnicalSignal(candles);
    const lastPrice = candles[candles.length - 1].close;
    const fallbackSummary = buildBuiltinSummary(symbol, timeframe, technical, lastPrice);

    const tryLlm = async (p: AiProviderId): Promise<{ providerLabel: string; summary: string } | null> => {
      const prompt = buildLlmPrompt(symbol, timeframe, technical, candles);
      if (p === "gemini" && keys.geminiApiKey) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(keys.geminiApiKey)}`,
          {
            method: "POST",
            signal: AbortSignal.timeout(9000),
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.3, maxOutputTokens: 260 },
            }),
          }
        );
        if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
        const data = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (!text) throw new Error("Empty Gemini response");
        return { providerLabel: "Google Gemini", summary: text };
      }

      if (p === "groq" && keys.groqApiKey) {
        const summary = await callOpenAiCompatible(
          "https://api.groq.com/openai/v1/chat/completions",
          keys.groqApiKey,
          "llama-3.3-70b-versatile",
          prompt
        );
        return { providerLabel: "Groq (Llama 3.3)", summary };
      }

      if (p === "openrouter" && keys.openrouterApiKey) {
        const summary = await callOpenAiCompatible(
          "https://openrouter.ai/api/v1/chat/completions",
          keys.openrouterApiKey,
          "meta-llama/llama-3.3-70b-instruct:free",
          prompt,
          { "X-Title": "Apex AI Trading Dashboard" }
        );
        return { providerLabel: "OpenRouter (Free)", summary };
      }

      if (p === "openai" && keys.openaiApiKey) {
        const summary = await callOpenAiCompatible(
          "https://api.openai.com/v1/chat/completions",
          keys.openaiApiKey,
          "gpt-4o-mini",
          prompt
        );
        return { providerLabel: "OpenAI (gpt-4o-mini)", summary };
      }

      return null;
    };

    if (provider !== "builtin") {
      try {
        const llm = await tryLlm(provider);
        if (llm) {
          return NextResponse.json({
            technical,
            summary: llm.summary,
            providerLabel: llm.providerLabel,
            usedLlm: true,
            updatedAt: Date.now(),
          });
        }
        return NextResponse.json({
          technical,
          summary: fallbackSummary,
          providerLabel: "Built-in Quant Engine",
          usedLlm: false,
          notice: `Add a ${provider.toUpperCase()} API key in Settings to enable LLM commentary.`,
          updatedAt: Date.now(),
        });
      } catch (err) {
        return NextResponse.json({
          technical,
          summary: fallbackSummary,
          providerLabel: "Built-in Quant Engine",
          usedLlm: false,
          notice: `LLM request failed (${err instanceof Error ? err.message : "error"}) — showing built-in quantitative analysis.`,
          updatedAt: Date.now(),
        });
      }
    }

    return NextResponse.json({
      technical,
      summary: fallbackSummary,
      providerLabel: "Built-in Quant Engine",
      usedLlm: false,
      updatedAt: Date.now(),
    });
  } catch {
    return NextResponse.json({ error: "Analysis failed" }, { status: 500 });
  }
}
