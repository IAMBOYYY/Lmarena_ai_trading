"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Play,
  RefreshCw,
  Trophy,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { SYMBOLS, getSymbolInfo } from "@/lib/symbols";
import type { StrategiesResponse, StrategyMetrics, Timeframe } from "@/lib/types";
import { formatCurrency, formatDateTimeShort, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/Badge";
import { Sparkline } from "@/components/Sparkline";

const CATEGORIES = ["All", "Trend", "Mean Reversion", "Volatility", "Volume", "Order Flow", "News", "Hybrid"];

export default function StrategiesLabPage() {
  const { activeSymbol, setActiveSymbol, settings, keyHeaders, pricesMap, placeOrder, addAiLog, pushToast } = useApp();
  const [timeframe, setTimeframe] = useState<Timeframe>("1h");
  const [category, setCategory] = useState("All");
  const [data, setData] = useState<StrategiesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [cppFile, setCppFile] = useState("strategies.cpp");
  const [cppCode, setCppCode] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);

  const symbolInfo = useMemo(() => getSymbolInfo(activeSymbol), [activeSymbol]);

  const runAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/strategies/run?symbol=${encodeURIComponent(symbolInfo.symbol)}&timeframe=${timeframe}&provider=${settings.preferredMarketProvider}`,
        { cache: "no-store", headers: keyHeaders }
      );
      if (!res.ok) return;
      const json = (await res.json()) as StrategiesResponse;
      setData(json);
      if (!selectedId && json.strategies.length > 0) {
        setSelectedId(json.strategies[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [symbolInfo.symbol, timeframe, settings.preferredMarketProvider, keyHeaders, selectedId]);

  useEffect(() => {
    runAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolInfo.symbol, timeframe, settings.preferredMarketProvider]);

  const loadCppSource = async (file: string) => {
    setCppFile(file);
    try {
      const res = await fetch(`/api/strategies/source?file=${encodeURIComponent(file)}`, { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as { code: string };
        setCppCode(json.code);
      }
    } catch {
      setCppCode("// Failed to load C++ source file.");
    }
  };

  useEffect(() => {
    if (showCodeModal) loadCppSource(cppFile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCodeModal]);

  const filtered = useMemo(() => {
    if (!data) return [];
    if (category === "All") return data.strategies;
    return data.strategies.filter((s) => s.category === category);
  }, [data, category]);

  const selected: StrategyMetrics | null = useMemo(() => {
    if (!data) return null;
    return data.strategies.find((s) => s.id === selectedId) ?? filtered[0] ?? null;
  }, [data, selectedId, filtered]);

  const executeStrategySignal = (s: StrategyMetrics) => {
    if (s.currentSignal === "HOLD") {
      pushToast(`${s.name} is HOLD — no order placed.`, "info");
      return;
    }
    const price = pricesMap[symbolInfo.symbol] ?? symbolInfo.basePrice;
    const qty = (settings.defaultOrderUsd || 1000) / price;
    const res = placeOrder({
      symbol: symbolInfo.symbol,
      assetClass: symbolInfo.assetClass,
      side: s.currentSignal === "BUY" ? "buy" : "sell",
      type: "market",
      quantity: qty,
      marketPrice: price,
      source: "ai-bot",
    });
    if (res.ok) {
      addAiLog({
        symbol: symbolInfo.symbol,
        timeframe,
        signal: s.currentSignal,
        confidence: s.confidence,
        price,
        provider: `C++ Strategy: ${s.name}`,
        summary: `Paper ${s.currentSignal} executed (backtest return ${s.totalReturnPct >= 0 ? "+" : ""}${s.totalReturnPct.toFixed(2)}%, win rate ${s.winRatePct.toFixed(1)}%).`,
      });
    }
  };

  const copyCpp = async () => {
    try {
      await navigator.clipboard.writeText(cppCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
      pushToast(`Copied ${cppFile}`, "success");
    } catch {
      pushToast("Clipboard blocked", "error");
    }
  };

  const downloadCpp = () => {
    const blob = new Blob([cppCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = cppFile;
    a.click();
    URL.revokeObjectURL(url);
  };

  const winner = data?.strategies[0] ?? null;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <Code2 className="h-5 w-5 text-emerald-400" />
              15 C++ Trading Strategies Lab
            </h1>
            <Badge tone={data?.engine === "cpp20-native" ? "bull" : "accent"}>
              {data?.engine === "cpp20-native" ? "Compiled C++20 Binary" : "Vercel Engine (C++20 Mirror)"}
            </Badge>
          </div>
          <p className="text-xs text-[#8492a6] mt-1 max-w-2xl">
            Every strategy uses a distinct signal model across price action, volume, volatility, free order flow (CVD &amp; imbalance), and live news sentiment.
            Compare individually and send the winning signal to paper trading.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={symbolInfo.symbol}
            onChange={(e) => setActiveSymbol(e.target.value)}
            className="rounded-lg border border-[#222e42] bg-[#0e141f] px-3 py-1.5 text-xs font-semibold text-white"
          >
            {SYMBOLS.map((s) => (
              <option key={s.symbol} value={s.symbol}>{s.display}</option>
            ))}
          </select>
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as Timeframe)}
            className="rounded-lg border border-[#222e42] bg-[#0e141f] px-3 py-1.5 text-xs font-mono text-white"
          >
            <option value="15m">15m</option>
            <option value="1h">1h</option>
            <option value="4h">4h</option>
            <option value="1d">1D</option>
          </select>
          <button
            onClick={() => setShowCodeModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#222e42] bg-[#111826] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300"
          >
            <Code2 className="h-3.5 w-3.5" />
            View C++ Source
          </button>
          <button
            onClick={runAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/18 hover:bg-sky-500/28 px-3 py-1.5 text-xs font-semibold text-sky-200"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            {loading ? "Running..." : "Re-Run All 15"}
          </button>
        </div>
      </div>

      {/* Top Winner + Context Strip */}
      {winner && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 rounded-xl border border-emerald-500/30 bg-emerald-500/6 p-4 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                <Trophy className="h-3.5 w-3.5" />
                Top Performing Strategy ({timeframe})
              </div>
              <div className="text-base font-bold text-white">{winner.name}</div>
              <div className="text-[11px] text-[#94a3b8]">
                {winner.category} · Inputs: {winner.inputs} · Win Rate {winner.winRatePct.toFixed(1)}%
              </div>
            </div>
            <div className="text-right font-mono tabular-nums shrink-0">
              <div className={cn("text-xl font-bold", winner.totalReturnPct >= 0 ? "text-emerald-400" : "text-rose-400")}>
                {winner.totalReturnPct >= 0 ? "+" : ""}
                {winner.totalReturnPct.toFixed(2)}%
              </div>
              <Badge tone={winner.currentSignal === "BUY" ? "bull" : winner.currentSignal === "SELL" ? "bear" : "amber"}>
                Signal: {winner.currentSignal}
              </Badge>
            </div>
          </div>

          <div className="rounded-xl border border-[#1a2230] bg-[#0b0f16] p-4 flex flex-col justify-center">
            <div className="text-[10px] uppercase tracking-wider text-[#6e7d94]">Order Flow Input</div>
            <div className="text-lg font-bold font-mono text-white mt-0.5">
              {((data?.buyVolumeRatio ?? 0.5) * 100).toFixed(1)}% Buys
            </div>
            <div className="text-[11px] text-[#8492a6]">
              Book Skew: {((data?.imbalance ?? 0) * 100).toFixed(0)}%
            </div>
          </div>

          <div className="rounded-xl border border-[#1a2230] bg-[#0b0f16] p-4 flex flex-col justify-center">
            <div className="text-[10px] uppercase tracking-wider text-[#6e7d94]">News Sentiment Input</div>
            <div
              className={cn(
                "text-lg font-bold font-mono mt-0.5",
                (data?.newsSentiment ?? 0) > 0.1
                  ? "text-emerald-400"
                  : (data?.newsSentiment ?? 0) < -0.1
                  ? "text-rose-400"
                  : "text-amber-300"
              )}
            >
              {(data?.newsSentiment ?? 0) >= 0 ? "+" : ""}
              {(data?.newsSentiment ?? 0).toFixed(2)}
            </div>
            <div className="text-[11px] text-[#8492a6]">Feeds News &amp; Hybrid C++ models</div>
          </div>
        </div>
      )}

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
              category === c
                ? "border-sky-500/40 bg-sky-500/15 text-sky-300"
                : "border-[#1a2230] bg-[#0b0f16] text-[#8492a6] hover:text-white"
            )}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Main Split: Leaderboard Table + Individual Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7 rounded-xl border border-[#1a2230] bg-[#0b0f16] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="border-b border-[#1a2230] bg-[#0d121b] text-[10px] font-sans uppercase tracking-wider text-[#6e7d94]">
                <tr>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">Strategy</th>
                  <th className="px-3 py-2.5 hidden sm:table-cell">Inputs</th>
                  <th className="px-3 py-2.5 text-right">Return</th>
                  <th className="px-3 py-2.5 text-right hidden md:table-cell">Win %</th>
                  <th className="px-3 py-2.5 text-right hidden md:table-cell">Max DD</th>
                  <th className="px-3 py-2.5">Signal</th>
                  <th className="px-3 py-2.5 text-center hidden lg:table-cell">Curve</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141b26]">
                {filtered.map((s, idx) => {
                  const active = selected?.id === s.id;
                  const pos = s.totalReturnPct >= 0;
                  return (
                    <tr
                      key={s.id}
                      onClick={() => setSelectedId(s.id)}
                      className={cn(
                        "cursor-pointer transition-colors",
                        active ? "bg-sky-500/12" : "hover:bg-[#101723]"
                      )}
                    >
                      <td className="px-3 py-2.5 text-[#6e7d94]">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-sans">
                        <div className="font-semibold text-white">{s.name}</div>
                        <div className="text-[10px] text-[#78869e]">{s.category} · {s.totalTrades} trades</div>
                      </td>
                      <td className="px-3 py-2.5 font-sans text-[10px] text-[#8492a6] hidden sm:table-cell">
                        {s.inputs}
                      </td>
                      <td className={cn("px-3 py-2.5 text-right font-bold", pos ? "text-emerald-400" : "text-rose-400")}>
                        {pos ? "+" : ""}{s.totalReturnPct.toFixed(2)}%
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-200 hidden md:table-cell">
                        {s.winRatePct.toFixed(1)}%
                      </td>
                      <td className="px-3 py-2.5 text-right text-rose-300/90 hidden md:table-cell">
                        -{s.maxDrawdownPct.toFixed(2)}%
                      </td>
                      <td className="px-3 py-2.5 font-sans">
                        <Badge tone={s.currentSignal === "BUY" ? "bull" : s.currentSignal === "SELL" ? "bear" : "amber"}>
                          {s.currentSignal}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 hidden lg:table-cell">
                        <div className="flex justify-center">
                          <Sparkline data={s.equityCurve} positive={pos} width={58} height={20} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Individual Strategy Inspector */}
        <div className="xl:col-span-5 rounded-xl border border-[#1a2230] bg-[#0b0f16] p-4 space-y-4">
          {!selected ? (
            <div className="py-10 text-center text-xs text-[#64748b]">Select any strategy to inspect details.</div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-white">{selected.name}</h2>
                    <Badge tone="neutral">{selected.category}</Badge>
                  </div>
                  <p className="text-[11px] text-[#8492a6] mt-0.5">
                    Data inputs: <span className="text-sky-300">{selected.inputs}</span>
                  </p>
                </div>
                <button
                  onClick={() => executeStrategySignal(selected)}
                  disabled={selected.currentSignal === "HOLD"}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-[11px] font-bold text-[#04140e] disabled:opacity-35"
                >
                  <Play className="h-3 w-3" />
                  Paper {selected.currentSignal}
                </button>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-xs">
                <MiniStat label="Net P&L ($10k)" value={`${selected.netPnlUsd >= 0 ? "+" : ""}${formatCurrency(selected.netPnlUsd)}`} positive={selected.netPnlUsd >= 0} />
                <MiniStat label="Sharpe Ratio" value={selected.sharpeRatio.toFixed(2)} positive={selected.sharpeRatio >= 0} />
                <MiniStat label="Profit Factor" value={selected.profitFactor.toFixed(2)} positive={selected.profitFactor >= 1} />
                <MiniStat label="Win Rate" value={`${selected.winRatePct.toFixed(1)}%`} />
                <MiniStat label="Max Drawdown" value={`-${selected.maxDrawdownPct.toFixed(2)}%`} positive={false} />
                <MiniStat label="Total Trades" value={String(selected.totalTrades)} />
              </div>

              {/* Individual Equity Curve */}
              <div className="rounded-lg border border-[#1a2230] bg-[#080c12] p-3 space-y-2">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#6e7d94]">
                  <span>Individual Equity Curve</span>
                  <span className="font-mono text-slate-300">Start: $10,000</span>
                </div>
                <div className="flex justify-center">
                  <Sparkline
                    data={selected.equityCurve}
                    positive={selected.totalReturnPct >= 0}
                    width={420}
                    height={90}
                  />
                </div>
              </div>

              {/* Executed Trades */}
              <div className="space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6e7d94]">
                  Recent Executed Trades ({selected.trades.length})
                </div>
                {selected.trades.length === 0 ? (
                  <p className="text-xs text-[#64748b]">No completed trades in this window.</p>
                ) : (
                  <div className="max-h-[220px] overflow-y-auto divide-y divide-[#141b26] text-[11px] font-mono tabular-nums">
                    {[...selected.trades].reverse().map((t, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-sans">
                            <Badge tone={t.direction === "LONG" ? "bull" : "bear"}>{t.direction}</Badge>
                            <span className="text-slate-200 truncate">{t.reason}</span>
                          </div>
                          <div className="text-[10px] text-[#6e7d94] mt-0.5">
                            {formatDateTimeShort(t.entryTime * 1000)} · ${formatPrice(t.entryPrice, symbolInfo.decimals)} → ${formatPrice(t.exitPrice, symbolInfo.decimals)}
                          </div>
                        </div>
                        <span className={cn("font-semibold shrink-0", t.pnlPct >= 0 ? "text-emerald-400" : "text-rose-400")}>
                          {t.pnlPct >= 0 ? "+" : ""}{t.pnlPct.toFixed(2)}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* C++20 Source Code Modal */}
      {showCodeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-2xl border border-[#243044] bg-[#0b0f16] overflow-hidden shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#1a2230] bg-[#0d121b]">
              <div className="flex items-center gap-2">
                {["strategies.cpp", "trading_engine.hpp", "main.cpp", "Makefile"].map((f) => (
                  <button
                    key={f}
                    onClick={() => loadCppSource(f)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-mono transition-colors",
                      cppFile === f ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35" : "text-[#8492a6] hover:text-white"
                    )}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={copyCpp} className="inline-flex items-center gap-1 rounded border border-[#222e42] px-2.5 py-1 text-[11px] text-slate-200 hover:text-white">
                  {copiedCode ? <CheckCircle2 className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  Copy
                </button>
                <button onClick={downloadCpp} className="inline-flex items-center gap-1 rounded border border-[#222e42] px-2.5 py-1 text-[11px] text-slate-200 hover:text-white">
                  <Download className="h-3 w-3" />
                  Download
                </button>
                <button onClick={() => setShowCodeModal(false)} className="rounded bg-[#1a2333] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#25324a]">
                  Close
                </button>
              </div>
            </div>
            <pre className="flex-1 overflow-auto p-4 text-[11px] font-mono leading-relaxed text-emerald-100/90 bg-[#070a0f]">
              {cppCode || "Loading C++20 source..."}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

function MiniStat({ label, value, positive }: { label: string; value: string; positive?: boolean }) {
  return (
    <div className="rounded-lg border border-[#1a2230] bg-[#090d14] p-2.5">
      <div className="text-[10px] font-sans text-[#6e7d94]">{label}</div>
      <div
        className={cn(
          "font-bold mt-0.5",
          positive === undefined ? "text-white" : positive ? "text-emerald-400" : "text-rose-400"
        )}
      >
        {value}
      </div>
    </div>
  );
}
