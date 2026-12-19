"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Bot,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { SYMBOLS } from "@/lib/symbols";
import { computeTechnicalSignal } from "@/lib/indicators";
import type { CandlesResponse, TechnicalSignal, Timeframe } from "@/lib/types";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/Badge";

interface ScanResult {
  symbol: string;
  display: string;
  name: string;
  price: number;
  decimals: number;
  isLive: boolean;
  technical: TechnicalSignal;
}

const STRATEGIES = [
  {
    id: "quant",
    name: "Multi-Factor Quant",
    desc: "Combines EMA 9/21 crossover, SMA 50 trend filter, RSI(14), MACD histogram, and Bollinger position.",
    risk: "Balanced",
  },
  {
    id: "momentum",
    name: "EMA Breakout Momentum",
    desc: "Focuses on strong directional trend alignment with expanding MACD histogram momentum.",
    risk: "Aggressive",
  },
  {
    id: "reversion",
    name: "RSI Mean Reversion",
    desc: "Looks for oversold RSI < 30 near lower Bollinger Bands or overbought pullbacks above 70.",
    risk: "Conservative",
  },
];

export default function AiBotPage() {
  const router = useRouter();
  const { settings, keyHeaders, paper, placeOrder, addAiLog, setActiveSymbol, pushToast } = useApp();
  const [timeframe, setTimeframe] = useState<Timeframe>("1h");
  const [strategy, setStrategy] = useState("quant");
  const [tradeSizeUsd, setTradeSizeUsd] = useState(1000);
  const [scanning, setScanning] = useState(false);
  const [results, setResults] = useState<ScanResult[]>([]);

  const scanTargets = SYMBOLS.slice(0, 8);

  const runScanner = useCallback(async () => {
    setScanning(true);
    try {
      const settled = await Promise.all(
        scanTargets.map(async (info) => {
          const res = await fetch(
            `/api/market/candles?symbol=${encodeURIComponent(info.symbol)}&timeframe=${timeframe}&provider=${settings.preferredMarketProvider}`,
            { cache: "no-store", headers: keyHeaders }
          );
          if (!res.ok) return null;
          const data = (await res.json()) as CandlesResponse;
          const technical = computeTechnicalSignal(data.candles);
          return {
            symbol: info.symbol,
            display: info.display,
            name: info.name,
            price: data.candles.at(-1)?.close ?? info.basePrice,
            decimals: info.decimals,
            isLive: data.isLive,
            technical,
          } satisfies ScanResult;
        })
      );
      setResults(
        settled
          .filter((x): x is ScanResult => x !== null)
          .sort((a, b) => Math.abs(b.technical.score) - Math.abs(a.technical.score))
      );
    } finally {
      setScanning(false);
    }
  }, [timeframe, settings.preferredMarketProvider, keyHeaders]);

  useEffect(() => {
    runScanner();
  }, [runScanner]);

  const executePaperSignal = (row: ScanResult) => {
    const isBuy = row.technical.signal.includes("BUY");
    const isSell = row.technical.signal.includes("SELL");
    if (!isBuy && !isSell) {
      pushToast(`${row.display} is HOLD — no directional trade executed.`, "info");
      return;
    }
    const info = SYMBOLS.find((s) => s.symbol === row.symbol)!;
    const qty = tradeSizeUsd / row.price;
    const res = placeOrder({
      symbol: row.symbol,
      assetClass: info.assetClass,
      side: isBuy ? "buy" : "sell",
      type: "market",
      quantity: qty,
      marketPrice: row.price,
      source: "ai-bot",
    });
    if (res.ok) {
      addAiLog({
        symbol: row.symbol,
        timeframe,
        signal: row.technical.signal,
        confidence: row.technical.confidence,
        price: row.price,
        provider: `AI Bot (${STRATEGIES.find((s) => s.id === strategy)?.name})`,
        summary: `Paper ${isBuy ? "BUY" : "SELL"} executed for $${tradeSizeUsd} based on score ${row.technical.score}/100.`,
      });
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <Bot className="h-5 w-5 text-sky-400" />
              AI Trading Bot Lab
            </h1>
            <Badge tone="accent">Phase 1 · Signal Mode</Badge>
          </div>
          <p className="text-xs text-[#8b98ae] mt-1 max-w-2xl">
            Live multi-market technical scanner powered by RSI, EMA 9/21, SMA 50, MACD, and Bollinger Bands.
            Execute one-click paper trades now — connect Gemini, Groq, or OpenRouter in Settings for LLM commentary.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as Timeframe)}
            className="rounded-lg border border-[#243044] bg-[#0e141f] px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-sky-500/50"
          >
            <option value="5m">5m</option>
            <option value="15m">15m</option>
            <option value="1h">1h</option>
            <option value="4h">4h</option>
            <option value="1d">1D</option>
          </select>
          <button
            onClick={runScanner}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/18 hover:bg-sky-500/28 px-3 py-1.5 text-xs font-semibold text-sky-200 transition-colors"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", scanning && "animate-spin")} />
            {scanning ? "Scanning..." : "Scan Markets"}
          </button>
        </div>
      </div>

      {/* Strategy Presets & Bot Safety Notice */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
        {STRATEGIES.map((s) => (
          <button
            key={s.id}
            onClick={() => setStrategy(s.id)}
            className={cn(
              "text-left rounded-xl border p-3.5 transition-all space-y-1.5",
              strategy === s.id
                ? "border-sky-500/50 bg-sky-500/10"
                : "border-[#1d2533] bg-[#0b0f16] hover:border-[#2a3850]"
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">{s.name}</span>
              <Badge tone={s.risk === "Aggressive" ? "amber" : s.risk === "Conservative" ? "bull" : "accent"}>
                {s.risk}
              </Badge>
            </div>
            <p className="text-[11px] text-[#8b98ae] leading-relaxed">{s.desc}</p>
          </button>
        ))}

        <div className="rounded-xl border border-amber-500/25 bg-amber-500/6 p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            Paper Execution Only
          </div>
          <p className="text-[11px] text-amber-200/80 leading-relaxed">
            Auto-trading with real money is disabled in Phase 1. Test signals risk-free against your{" "}
            <strong className="text-white">$100K paper account</strong>.
          </p>
          <div className="flex items-center gap-2 pt-0.5">
            <span className="text-[10px] text-[#94a3b8]">Order size ($):</span>
            <input
              type="number"
              min="50"
              step="50"
              value={tradeSizeUsd}
              onChange={(e) => setTradeSizeUsd(Math.max(50, Number(e.target.value) || 500))}
              className="w-24 rounded border border-[#2a3447] bg-[#090d14] px-2 py-1 text-xs font-mono text-white"
            />
          </div>
        </div>
      </div>

      {/* Scanner Results Table */}
      <div className="rounded-xl border border-[#1d2533] bg-[#0b0f16] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#1d2533] bg-[#0d121b]">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Activity className="h-4 w-4 text-sky-400" />
            Live Signal Scanner ({timeframe})
          </div>
          <Link
            href="/settings"
            className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Provider: {settings.preferredAiProvider.toUpperCase()}
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead className="bg-[#090d14] text-[10px] font-sans uppercase tracking-wider text-[#64748b]">
              <tr>
                <th className="px-4 py-2.5">Symbol</th>
                <th className="px-4 py-2.5 text-right">Price</th>
                <th className="px-4 py-2.5">Signal</th>
                <th className="px-4 py-2.5 text-right">Score</th>
                <th className="px-4 py-2.5 text-right">Confidence</th>
                <th className="px-4 py-2.5 text-right hidden sm:table-cell">RSI(14)</th>
                <th className="px-4 py-2.5 hidden md:table-cell">Trend</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141a25]">
              {results.map((row) => {
                const tone = row.technical.signal.includes("BUY")
                  ? "bull"
                  : row.technical.signal.includes("SELL")
                  ? "bear"
                  : "amber";
                const actionable = row.technical.signal !== "HOLD";
                return (
                  <tr key={row.symbol} className="hover:bg-[#101622]">
                    <td className="px-4 py-3 font-sans">
                      <button
                        onClick={() => {
                          setActiveSymbol(row.symbol);
                          router.push("/");
                        }}
                        className="font-semibold text-white hover:text-sky-400 text-left"
                      >
                        {row.display}
                        <div className="text-[10px] font-normal text-[#78869e]">{row.name}</div>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right text-white">
                      ${formatPrice(row.price, row.decimals)}
                    </td>
                    <td className="px-4 py-3 font-sans">
                      <Badge tone={tone}>{row.technical.signal}</Badge>
                    </td>
                    <td
                      className={cn(
                        "px-4 py-3 text-right font-bold",
                        row.technical.score > 0
                          ? "text-emerald-400"
                          : row.technical.score < 0
                          ? "text-rose-400"
                          : "text-amber-400"
                      )}
                    >
                      {row.technical.score >= 0 ? "+" : ""}
                      {row.technical.score}
                    </td>
                    <td className="px-4 py-3 text-right text-sky-300">{row.technical.confidence}%</td>
                    <td className="px-4 py-3 text-right text-slate-300 hidden sm:table-cell">
                      {row.technical.rsi14 !== null ? row.technical.rsi14.toFixed(1) : "—"}
                    </td>
                    <td className="px-4 py-3 font-sans text-slate-300 hidden md:table-cell">
                      {row.technical.trend}
                    </td>
                    <td className="px-4 py-3 text-right font-sans">
                      <button
                        onClick={() => executePaperSignal(row)}
                        disabled={!actionable}
                        className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/12 hover:bg-sky-500/25 px-2.5 py-1 text-[11px] font-semibold text-sky-300 disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <Play className="h-3 w-3" />
                        Paper Run
                      </button>
                    </td>
                  </tr>
                );
              })}
              {results.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-xs font-sans text-[#64748b]">
                    {scanning ? "Scanning live market indicators..." : "Click Scan Markets to evaluate signals."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Bot Log */}
      <div className="rounded-xl border border-[#1d2533] bg-[#0b0f16] p-4 space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#8b98ae]">Recent AI Signal Log</h2>
        {paper.aiLogs.length === 0 ? (
          <p className="text-xs text-[#64748b]">
            No signal actions logged yet. Click Paper Run on any BUY/SELL signal above or run AI Summary from the Trade terminal.
          </p>
        ) : (
          <div className="space-y-2">
            {paper.aiLogs.slice(0, 6).map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#161e2b] bg-[#0d121b] px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-white">{log.symbol}</span>
                  <Badge
                    tone={
                      log.signal.includes("BUY")
                        ? "bull"
                        : log.signal.includes("SELL")
                        ? "bear"
                        : "amber"
                    }
                  >
                    {log.signal}
                  </Badge>
                  <span className="text-[#8b98ae] text-[11px]">{log.summary}</span>
                </div>
                <span className="text-[10px] font-mono text-[#64748b]">{log.provider}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
