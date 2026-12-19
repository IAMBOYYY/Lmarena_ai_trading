"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Code2, MessageSquareText } from "lucide-react";
import { useApp } from "@/lib/store";
import { getSymbolInfo } from "@/lib/symbols";
import type { CandlesResponse, Timeframe } from "@/lib/types";
import { formatPrice, formatSignedPercent, formatVolume } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/Badge";
import { WatchlistPanel } from "@/components/WatchlistPanel";
import { TradingChart } from "@/components/TradingChart";
import { TradeTicket } from "@/components/TradeTicket";
import { AiSignalPanel } from "@/components/AiSignalPanel";
import { OrderFlowPanel } from "@/components/OrderFlowPanel";
import { NewsPanel } from "@/components/NewsPanel";
import { BottomActivityPanel } from "@/components/BottomActivityPanel";

type SideTab = "trade" | "flow" | "signal" | "news";

export default function DashboardPage() {
  const { activeSymbol, setActiveSymbol, quotes, settings, keyHeaders } = useApp();
  const [timeframe, setTimeframe] = useState<Timeframe>("1h");
  const [sideTab, setSideTab] = useState<SideTab>("trade");
  const [candleData, setCandleData] = useState<CandlesResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const symbolInfo = useMemo(() => getSymbolInfo(activeSymbol), [activeSymbol]);
  const liveQuote = useMemo(
    () => quotes.find((q) => q.symbol === symbolInfo.symbol),
    [quotes, symbolInfo.symbol]
  );

  const fetchCandles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/market/candles?symbol=${encodeURIComponent(symbolInfo.symbol)}&timeframe=${timeframe}&provider=${settings.preferredMarketProvider}`,
        { cache: "no-store", headers: keyHeaders }
      );
      if (!res.ok) return;
      const data = (await res.json()) as CandlesResponse;
      setCandleData(data);
    } catch {
      // silent retry on next poll
    } finally {
      setLoading(false);
    }
  }, [symbolInfo.symbol, timeframe, settings.preferredMarketProvider, keyHeaders]);

  useEffect(() => {
    fetchCandles();
    const intervalMs = settings.defaultRefreshMs > 0 ? Math.max(8000, settings.defaultRefreshMs) : 0;
    if (intervalMs === 0) return;
    const timer = setInterval(fetchCandles, intervalMs);
    return () => clearInterval(timer);
  }, [fetchCandles, settings.defaultRefreshMs]);

  const candles = candleData?.candles ?? [];
  const lastCandle = candles.at(-1);
  const firstCandle = candles.at(0);
  const currentPrice = lastCandle?.close ?? liveQuote?.price ?? symbolInfo.basePrice;

  const displayChangePct = liveQuote
    ? liveQuote.changePercent
    : firstCandle && firstCandle.open > 0
    ? ((currentPrice - firstCandle.open) / firstCandle.open) * 100
    : 0;
  const positive = displayChangePct >= 0;

  const high24h =
    liveQuote?.high24h ?? (candles.length ? Math.max(...candles.slice(-24).map((c) => c.high)) : currentPrice);
  const low24h =
    liveQuote?.low24h ?? (candles.length ? Math.min(...candles.slice(-24).map((c) => c.low)) : currentPrice);
  const vol24h = liveQuote?.volume24h ?? candles.slice(-24).reduce((s, c) => s + c.volume, 0);

  return (
    <div className="p-4 sm:p-5 space-y-4 max-w-[1840px] mx-auto">
      {/* Crisp, Uncluttered Active Market Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1a2230] bg-[#0b0f16] px-4 py-3.5">
        <div className="flex flex-wrap items-center gap-4 min-w-0">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#121a28] border border-[#222e42] text-xs font-bold font-mono text-sky-300">
              {symbolInfo.symbol.slice(0, 3)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-white leading-tight">{symbolInfo.display}</h1>
                <Badge tone={candleData?.isLive ? "bull" : "amber"} dot>
                  {candleData?.isLive ? candleData.source : "DEMO"}
                </Badge>
              </div>
              <p className="text-[11px] text-[#78869e]">{symbolInfo.name}</p>
            </div>
          </div>

          <div className="h-8 w-px bg-[#1a2230] hidden sm:block" />

          <div className="font-mono tabular-nums">
            <div className="text-xl font-bold text-white leading-tight">
              ${formatPrice(currentPrice, symbolInfo.decimals)}
            </div>
            <div
              className={cn(
                "inline-flex items-center gap-0.5 text-xs font-semibold",
                positive ? "text-emerald-400" : "text-rose-400"
              )}
            >
              {positive ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
              {formatSignedPercent(displayChangePct)}
            </div>
          </div>
        </div>

        {/* Clean Stats + Quick Links */}
        <div className="flex flex-wrap items-center gap-6 text-xs font-mono tabular-nums">
          <div className="hidden md:block">
            <div className="text-[10px] font-sans uppercase tracking-wider text-[#6e7d94]">24h High</div>
            <div className="text-slate-200 font-medium">${formatPrice(high24h, symbolInfo.decimals)}</div>
          </div>
          <div className="hidden md:block">
            <div className="text-[10px] font-sans uppercase tracking-wider text-[#6e7d94]">24h Low</div>
            <div className="text-slate-200 font-medium">${formatPrice(low24h, symbolInfo.decimals)}</div>
          </div>
          <div className="hidden lg:block">
            <div className="text-[10px] font-sans uppercase tracking-wider text-[#6e7d94]">Volume</div>
            <div className="text-slate-200 font-medium">{formatVolume(vol24h)}</div>
          </div>
          <div className="flex items-center gap-2 font-sans">
            <Link
              href="/bot"
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/12 px-3 py-1.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20 transition-colors"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              Ask AI Desk
            </Link>
            <Link
              href="/strategies"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#222e42] bg-[#111826] px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 transition-colors"
            >
              <Code2 className="h-3.5 w-3.5" />
              15 C++ Strats
            </Link>
          </div>
        </div>
      </div>

      {/* Main Clean 3-Column Terminal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-3 xl:col-span-2 order-2 lg:order-1">
          <WatchlistPanel activeSymbol={symbolInfo.symbol} onSelectSymbol={setActiveSymbol} />
        </div>

        <div className="lg:col-span-9 xl:col-span-7 order-1 lg:order-2 min-w-0">
          <TradingChart
            symbolKey={symbolInfo.symbol}
            symbol={symbolInfo.display}
            decimals={symbolInfo.decimals}
            candles={candles}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            onRefresh={fetchCandles}
            loading={loading}
            isLive={Boolean(candleData?.isLive)}
            source={candleData?.source ?? "Loading"}
            sources={candleData?.sources}
            consensusSpreadPct={candleData?.consensusSpreadPct}
            notice={candleData?.notice}
          />
        </div>

        <div className="lg:col-span-12 xl:col-span-3 order-3">
          <div className="rounded-xl border border-[#1a2230] bg-[#0b0f16] overflow-hidden">
            <div className="grid grid-cols-4 border-b border-[#1a2230] bg-[#0d121b]">
              {(
                [
                  { id: "trade", label: "Trade" },
                  { id: "flow", label: "Order Flow" },
                  { id: "signal", label: "AI Signal" },
                  { id: "news", label: "News" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSideTab(t.id)}
                  className={cn(
                    "py-2.5 text-[11px] font-semibold border-b-2 transition-colors whitespace-nowrap px-1",
                    sideTab === t.id
                      ? "border-sky-400 text-white bg-[#101723]"
                      : "border-transparent text-[#78869e] hover:text-slate-200"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {sideTab === "trade" && <TradeTicket symbolInfo={symbolInfo} currentPrice={currentPrice} />}
            {sideTab === "flow" && (
              <OrderFlowPanel
                symbol={symbolInfo.symbol}
                decimals={symbolInfo.decimals}
                currentPrice={currentPrice}
              />
            )}
            {sideTab === "signal" && (
              <AiSignalPanel
                symbol={symbolInfo.symbol}
                decimals={symbolInfo.decimals}
                timeframe={timeframe}
                candles={candles}
              />
            )}
            {sideTab === "news" && <NewsPanel symbol={symbolInfo.symbol} />}
          </div>
        </div>
      </div>

      {/* Bottom Dock */}
      <BottomActivityPanel onSelectSymbol={setActiveSymbol} />
    </div>
  );
}
