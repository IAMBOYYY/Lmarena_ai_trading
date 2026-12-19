"use client";

import { useMemo, useState } from "react";
import { Sparkles, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { computeTechnicalSignal } from "@/lib/indicators";
import type { Candle, Timeframe } from "@/lib/types";
import { useApp } from "@/lib/store";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "./Badge";

export function AiSignalPanel({
  symbol,
  decimals,
  timeframe,
  candles,
}: {
  symbol: string;
  decimals: number;
  timeframe: Timeframe;
  candles: Candle[];
}) {
  const { settings, keyHeaders, addAiLog, pushToast } = useApp();
  const [loading, setLoading] = useState(false);
  const [analysisText, setAnalysisText] = useState<string | null>(null);
  const [analysisMeta, setAnalysisMeta] = useState<{ provider: string; usedLlm: boolean; notice?: string } | null>(null);

  const tech = useMemo(() => computeTechnicalSignal(candles), [candles]);

  const tone =
    tech.signal.includes("BUY") ? "bull" : tech.signal.includes("SELL") ? "bear" : "amber";
  const gaugePct = ((tech.score + 100) / 200) * 100;

  const runAnalysis = async () => {
    if (candles.length < 2) return;
    setLoading(true);
    try {
      const res = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...keyHeaders,
        },
        body: JSON.stringify({
          symbol,
          timeframe,
          provider: settings.preferredAiProvider,
          candles: candles.slice(-120),
        }),
      });
      const data = (await res.json()) as {
        summary?: string;
        providerLabel?: string;
        usedLlm?: boolean;
        notice?: string;
        error?: string;
      };
      if (data.error || !data.summary) {
        pushToast(data.error || "Analysis failed", "error");
        return;
      }
      setAnalysisText(data.summary);
      setAnalysisMeta({
        provider: data.providerLabel || "Built-in Quant Engine",
        usedLlm: Boolean(data.usedLlm),
        notice: data.notice,
      });
      addAiLog({
        symbol,
        timeframe,
        signal: tech.signal,
        confidence: tech.confidence,
        price: candles.at(-1)?.close ?? 0,
        provider: data.providerLabel || "Built-in Quant Engine",
        summary: data.summary,
      });
    } catch {
      pushToast("Failed to run AI analysis", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-3 space-y-3">
      {/* Signal Score Card */}
      <div className="rounded-lg border border-[#1d2533] bg-[#090d14] p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#78869e]">
            Technical AI Signal
          </span>
          <Badge tone={tone}>{tech.signal}</Badge>
        </div>

        <div className="flex items-end justify-between font-mono tabular-nums">
          <div>
            <div className="text-xl font-bold text-white">
              {tech.score >= 0 ? "+" : ""}
              {tech.score}
              <span className="text-xs font-normal text-[#64748b]"> / 100</span>
            </div>
            <div className="text-[11px] font-sans text-[#8b98ae]">
              Trend: <span className="text-white font-medium">{tech.trend}</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs font-semibold text-sky-400">{tech.confidence}%</div>
            <div className="text-[10px] font-sans text-[#64748b]">Confidence</div>
          </div>
        </div>

        {/* Sentiment Gauge Bar */}
        <div className="space-y-1">
          <div className="relative h-2 rounded-full bg-gradient-to-r from-rose-500/70 via-amber-400/60 to-emerald-500/70 overflow-hidden">
            <div
              className="absolute top-1/2 -translate-y-1/2 h-3.5 w-1.5 rounded-full bg-white shadow-md shadow-black transition-all duration-300"
              style={{ left: `calc(${gaugePct}% - 3px)` }}
            />
          </div>
          <div className="flex justify-between text-[9px] uppercase tracking-wider text-[#64748b]">
            <span>Strong Sell</span>
            <span>Neutral</span>
            <span>Strong Buy</span>
          </div>
        </div>
      </div>

      {/* Key Levels */}
      <div className="grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
        <div className="rounded-lg border border-[#18202e] bg-[#0d121b] p-2">
          <div className="text-[10px] font-sans text-[#78869e]">Support (30b)</div>
          <div className="font-semibold text-emerald-400">${formatPrice(tech.support, decimals)}</div>
        </div>
        <div className="rounded-lg border border-[#18202e] bg-[#0d121b] p-2">
          <div className="text-[10px] font-sans text-[#78869e]">Resistance (30b)</div>
          <div className="font-semibold text-rose-400">${formatPrice(tech.resistance, decimals)}</div>
        </div>
      </div>

      {/* Factor Breakdown */}
      <div className="space-y-1.5">
        {tech.reasons.slice(0, 5).map((r) => (
          <div
            key={r.label}
            className="flex items-start gap-2 rounded-md border border-[#161e2b] bg-[#0c1119] px-2.5 py-1.5 text-[11px]"
          >
            {r.impact === "bullish" ? (
              <TrendingUp className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5" />
            ) : r.impact === "bearish" ? (
              <TrendingDown className="h-3.5 w-3.5 shrink-0 text-rose-400 mt-0.5" />
            ) : (
              <Minus className="h-3.5 w-3.5 shrink-0 text-amber-400 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="font-semibold text-slate-200 leading-tight">{r.label}</div>
              <div className="text-[10px] text-[#78869e] leading-snug">{r.detail}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Run LLM / AI Analyst Button */}
      <button
        onClick={runAnalysis}
        disabled={loading || candles.length < 2}
        className="w-full flex items-center justify-center gap-2 rounded-lg border border-sky-500/35 bg-sky-500/15 hover:bg-sky-500/25 px-3 py-2 text-xs font-semibold text-sky-300 transition-colors disabled:opacity-40"
      >
        <Sparkles className={cn("h-3.5 w-3.5", loading && "animate-pulse")} />
        {loading
          ? "Analyzing candles..."
          : settings.preferredAiProvider === "builtin"
          ? "Generate AI Summary"
          : `Analyze with ${settings.preferredAiProvider.toUpperCase()}`}
      </button>

      {analysisText && (
        <div className="rounded-lg border border-sky-500/25 bg-[#09131e] p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-semibold text-sky-300">{analysisMeta?.provider}</span>
            <Badge tone={analysisMeta?.usedLlm ? "accent" : "neutral"}>
              {analysisMeta?.usedLlm ? "LLM" : "QUANT"}
            </Badge>
          </div>
          {analysisMeta?.notice && (
            <p className="text-[10px] text-amber-300/90 leading-snug">{analysisMeta.notice}</p>
          )}
          <p className="text-[11px] leading-relaxed text-slate-200">{analysisText}</p>
        </div>
      )}
    </div>
  );
}
