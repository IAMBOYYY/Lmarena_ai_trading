import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveServerKeys } from "@/lib/key-headers";
import { getSymbolInfo } from "@/lib/symbols";
import { computeTechnicalSignal } from "@/lib/indicators";
import { resolveOrderFlow } from "@/lib/orderflow";
import { resolveMarketNews } from "@/lib/news-providers";
import type { AiChatTurnResponse, AiProviderId, Candle, TechnicalSignal } from "@/lib/types";

export const dynamic = "force-dynamic";

const DEFAULT_MODEL: Record<AiProviderId, string> = {
  builtin: "apex-quant-v2",
  gemini: "gemini-2.0-flash",
  groq: "llama-3.3-70b-versatile",
  openrouter: "meta-llama/llama-3.3-70b-instruct:free",
  openai: "gpt-4o-mini",
};

const chatSchema = z.object({
  message: z.string().min(1).max(2000),
  symbol: z.string().min(1).max(20),
  timeframe: z.string().min(1).max(8),
  mode: z.enum(["single", "parallel", "debate"]).default("parallel"),
  providers: z.array(z.enum(["builtin", "gemini", "groq", "openrouter", "openai"])).min(1).max(5),
  models: z.record(z.string(), z.string()).optional(),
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
    .optional(),
});

function inferVerdict(text: string, fallbackScore: number): "BUY" | "SELL" | "HOLD" {
  const upper = text.toUpperCase();
  const buyHits = (upper.match(/\b(STRONG BUY|BUY|LONG|BULLISH|ACCUMULATE)\b/g) ?? []).length;
  const sellHits = (upper.match(/\b(STRONG SELL|SELL|SHORT|BEARISH|EXIT)\b/g) ?? []).length;
  if (upper.includes("VERDICT: BUY") || upper.includes("SIGNAL: BUY")) return "BUY";
  if (upper.includes("VERDICT: SELL") || upper.includes("SIGNAL: SELL")) return "SELL";
  if (upper.includes("VERDICT: HOLD") || upper.includes("SIGNAL: HOLD")) return "HOLD";
  if (buyHits > sellHits + 1) return "BUY";
  if (sellHits > buyHits + 1) return "SELL";
  return fallbackScore >= 18 ? "BUY" : fallbackScore <= -18 ? "SELL" : "HOLD";
}

function buildQuantReply(
  label: string,
  symbol: string,
  tf: string,
  tech: TechnicalSignal,
  buyRatio: number,
  imbalance: number,
  newsScore: number,
  newsLabel: string,
  question: string,
  isDebateRound2 = false,
  peerSummary?: string
): AiChatTurnResponse {
  const combinedScore =
    tech.score * 0.55 +
    (buyRatio - 0.5) * 80 +
    imbalance * 22 +
    newsScore * 25;
  const verdict: "BUY" | "SELL" | "HOLD" =
    combinedScore >= 18 ? "BUY" : combinedScore <= -18 ? "SELL" : "HOLD";

  const lines = isDebateRound2
    ? [
        `After reviewing peer perspectives (${peerSummary?.slice(0, 110) ?? "mixed desk views"}), I maintain a **${verdict}** stance on ${symbol} (${tf}).`,
        `Order flow confirms ${(buyRatio * 100).toFixed(1)}% aggressive buy volume (book skew ${imbalance >= 0 ? "+" : ""}${(imbalance * 100).toFixed(0)}%), while news sentiment reads ${newsLabel} (${newsScore >= 0 ? "+" : ""}${newsScore.toFixed(2)}).`,
        `Key levels: Support $${tech.support.toFixed(2)} | Resistance $${tech.resistance.toFixed(2)}. Verdict: ${verdict}.`,
      ]
    : [
        `Answering: "${question.slice(0, 80)}${question.length > 80 ? "..." : ""}"`,
        `• **Technicals (${tf})**: ${tech.signal} (${tech.score >= 0 ? "+" : ""}${tech.score}/100), RSI(14) ${tech.rsi14?.toFixed(1) ?? "n/a"}, Trend ${tech.trend}.`,
        `• **Order Flow**: ${(buyRatio * 100).toFixed(1)}% taker buys, Book Imbalance ${imbalance >= 0 ? "+" : ""}${(imbalance * 100).toFixed(0)}%.`,
        `• **News Wire**: ${newsLabel} (${newsScore >= 0 ? "+" : ""}${newsScore.toFixed(2)}).`,
        `• **Levels**: Support $${tech.support.toFixed(2)} / Resistance $${tech.resistance.toFixed(2)}. **Verdict: ${verdict}** (Paper mode only).`,
      ];

  return {
    provider: "builtin",
    providerLabel: label,
    model: "apex-quant-v2",
    reply: lines.join("\n"),
    verdict,
    usedLlm: false,
  };
}

async function callProvider(params: {
  provider: AiProviderId;
  model: string;
  apiKey: string;
  prompt: string;
  fallbackScore: number;
  quantFallback: () => AiChatTurnResponse;
}): Promise<AiChatTurnResponse> {
  const { provider, model, apiKey, prompt, fallbackScore, quantFallback } = params;
  const labelMap: Record<AiProviderId, string> = {
    builtin: "Built-in Quant AI",
    gemini: "Google Gemini",
    groq: "Groq Cloud",
    openrouter: "OpenRouter",
    openai: "OpenAI",
  };

  if (provider === "builtin" || !apiKey) {
    return {
      ...quantFallback(),
      provider,
      providerLabel: labelMap[provider],
      model: provider === "builtin" ? "apex-quant-v2" : model,
      error: provider !== "builtin" && !apiKey ? "API key not set — answered via Built-in Quant Engine." : undefined,
    };
  }

  try {
    let text = "";
    if (provider === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          signal: AbortSignal.timeout(12000),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.35, maxOutputTokens: 320 },
          }),
        }
      );
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const d = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      text = d.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
    } else {
      const url =
        provider === "groq"
          ? "https://api.groq.com/openai/v1/chat/completions"
          : provider === "openrouter"
          ? "https://openrouter.ai/api/v1/chat/completions"
          : "https://api.openai.com/v1/chat/completions";
      const extra: Record<string, string> =
        provider === "openrouter" ? { "X-Title": "ApexTrade AI War Room" } : {};
      const res = await fetch(url, {
        method: "POST",
        signal: AbortSignal.timeout(12000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          ...extra,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              content:
                "You are an institutional quantitative trading analyst in a multi-AI trading desk. Answer concisely (4-5 crisp lines max) using the provided live technicals, order flow, and news. Always end with `Verdict: BUY`, `Verdict: SELL`, or `Verdict: HOLD`.",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.35,
          max_tokens: 320,
        }),
      });
      if (!res.ok) throw new Error(`${labelMap[provider]} HTTP ${res.status}`);
      const d = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      text = d.choices?.[0]?.message?.content?.trim() || "";
    }

    if (!text) throw new Error("Empty model response");

    return {
      provider,
      providerLabel: labelMap[provider],
      model,
      reply: text,
      verdict: inferVerdict(text, fallbackScore),
      usedLlm: true,
    };
  } catch (err) {
    return {
      ...quantFallback(),
      provider,
      providerLabel: labelMap[provider],
      model,
      error: `Upstream unreachable (${err instanceof Error ? err.message : "error"}) — fallback to Built-in Quant.`,
    };
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = chatSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid chat request." }, { status: 400 });
    }

    const { message, symbol, timeframe, mode, providers, models = {}, candles = [] } = parsed.data;
    const keys = resolveServerKeys(req);
    const info = getSymbolInfo(symbol);

    // Fetch live/fallback order flow + news in parallel so AI sees EVERYTHING
    const [flow, news] = await Promise.all([
      resolveOrderFlow(info, false, candles.at(-1)?.close),
      resolveMarketNews(info, keys),
    ]);

    const tech = computeTechnicalSignal((candles as Candle[]).slice(-120));
    const topHeadlines = news.articles
      .slice(0, 5)
      .map((a) => `- [${a.sentiment.toUpperCase()}] ${a.title} (${a.source})`)
      .join("\n");

    const contextBlock = `
LIVE MARKET CONTEXT (${info.display} · ${timeframe}):
- Price: $${candles.at(-1)?.close ?? info.basePrice}
- Technical Score: ${tech.score}/100 (${tech.signal}, ${tech.confidence}% conf, Trend: ${tech.trend})
- RSI(14): ${tech.rsi14?.toFixed(1) ?? "n/a"} | EMA9: ${tech.ema9?.toFixed(2) ?? "n/a"} | EMA21: ${tech.ema21?.toFixed(2) ?? "n/a"} | SMA50: ${tech.sma50?.toFixed(2) ?? "n/a"}
- MACD Hist: ${tech.macd?.histogram.toFixed(4) ?? "n/a"} | Support: $${tech.support.toFixed(2)} | Resistance: $${tech.resistance.toFixed(2)}
- Order Flow: Taker Buy Ratio ${(flow.buyVolumeRatio * 100).toFixed(1)}%, Book Imbalance ${(flow.imbalance * 100).toFixed(0)}%, CVD Slope ${flow.cvdSlope.toFixed(2)} (${flow.isLive ? "LIVE" : "DEMO"})
- Free News Sentiment: ${news.sentimentLabel} (${news.sentimentScore.toFixed(2)}) from ${news.sourcesUsed.join(", ")}
Recent Headlines:
${topHeadlines}
`;

    const keyFor = (p: AiProviderId) => {
      if (p === "gemini") return keys.geminiApiKey;
      if (p === "groq") return keys.groqApiKey;
      if (p === "openrouter") return keys.openrouterApiKey;
      if (p === "openai") return keys.openaiApiKey;
      return "";
    };

    const round1Targets = mode === "single" ? [providers[0]] : providers;

    // Round 1 — parallel execution across all selected providers
    const round1Prompt = `${contextBlock}\nUSER QUESTION: ${message}\nGive your sharp, actionable paper-trading view ending with Verdict: BUY, SELL, or HOLD.`;
    const responses = await Promise.all(
      round1Targets.map((p) => {
        const model = models[p]?.trim() || DEFAULT_MODEL[p];
        return callProvider({
          provider: p,
          model,
          apiKey: keyFor(p),
          prompt: round1Prompt,
          fallbackScore: tech.score,
          quantFallback: () =>
            buildQuantReply(
              p === "builtin" ? "Built-in Quant AI" : p.toUpperCase(),
              info.display,
              timeframe,
              tech,
              flow.buyVolumeRatio,
              flow.imbalance,
              news.sentimentScore,
              news.sentimentLabel,
              message
            ),
        });
      })
    );

    // Round 2 — AI-to-AI Debate Mode (each AI reads the others' responses & responds!)
    let debateRound2: AiChatTurnResponse[] | undefined;
    if (mode === "debate" && responses.length >= 2) {
      const peerTranscript = responses
        .map((r) => `[${r.providerLabel} · ${r.model}] Verdict=${r.verdict}: ${r.reply.slice(0, 260)}`)
        .join("\n\n");

      debateRound2 = await Promise.all(
        round1Targets.map((p) => {
          const model = models[p]?.trim() || DEFAULT_MODEL[p];
          const debatePrompt = `${contextBlock}\nROUND 1 PEER OPINIONS:\n${peerTranscript}\n\nYou are ${p.toUpperCase()}. Briefly critique or agree with the other AI desks above in 3 crisp sentences, note any risk they missed, and confirm your final Verdict: BUY, SELL, or HOLD.`;
          return callProvider({
            provider: p,
            model,
            apiKey: keyFor(p),
            prompt: debatePrompt,
            fallbackScore: tech.score,
            quantFallback: () =>
              buildQuantReply(
                `${p.toUpperCase()} (Debate)`,
                info.display,
                timeframe,
                tech,
                flow.buyVolumeRatio,
                flow.imbalance,
                news.sentimentScore,
                news.sentimentLabel,
                message,
                true,
                responses.map((x) => `${x.providerLabel}:${x.verdict}`).join(", ")
              ),
          });
        })
      );
    }

    // Consensus synthesis across final round
    const finalTurns = debateRound2 ?? responses;
    const tally = { BUY: 0, SELL: 0, HOLD: 0 };
    for (const t of finalTurns) tally[t.verdict]++;
    const verdict: "BUY" | "SELL" | "HOLD" =
      tally.BUY > tally.SELL && tally.BUY >= tally.HOLD
        ? "BUY"
        : tally.SELL > tally.BUY && tally.SELL >= tally.HOLD
        ? "SELL"
        : "HOLD";
    const agreeing = tally[verdict];
    const confidence = Math.round(50 + (agreeing / Math.max(1, finalTurns.length)) * 42);
    const summary = `${agreeing}/${finalTurns.length} AI desk${finalTurns.length > 1 ? "s" : ""} align on ${verdict} (BUY:${tally.BUY} · HOLD:${tally.HOLD} · SELL:${tally.SELL}). News: ${news.sentimentLabel} · Order Flow: ${(flow.buyVolumeRatio * 100).toFixed(0)}% buys.`;

    return NextResponse.json({
      mode,
      responses,
      debateRound2,
      consensus: { verdict, confidence, summary },
      contextMeta: {
        newsLabel: news.sentimentLabel,
        newsCount: news.articles.length,
        buyVolumeRatio: flow.buyVolumeRatio,
        imbalance: flow.imbalance,
        isFlowLive: flow.isLive,
        isNewsLive: news.isLive,
      },
      updatedAt: Date.now(),
    });
  } catch {
    return NextResponse.json({ error: "Chat desk error." }, { status: 500 });
  }
}
