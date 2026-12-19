"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { AreaSeries, ColorType, createChart, type Time } from "lightweight-charts";
import { RotateCcw, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { useApp } from "@/lib/store";
import { getSymbolInfo } from "@/lib/symbols";
import { formatCurrency, formatDateTimeShort, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/Badge";

export default function PortfolioPage() {
  const router = useRouter();
  const { paper, pricesMap, equitySummary, closePosition, resetPaperAccount, setActiveSymbol } = useApp();
  const chartContainerRef = useRef<HTMLDivElement | null>(null);

  const positions = Object.values(paper.positions);
  const totalReturn = equitySummary.equity - paper.startingCash;
  const totalReturnPct = (totalReturn / paper.startingCash) * 100;

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el || paper.equityCurve.length < 2) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: "#0b0f16" },
        textColor: "#8b98ae",
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(29, 37, 51, 0.45)" },
        horzLines: { color: "rgba(29, 37, 51, 0.45)" },
      },
      rightPriceScale: { borderColor: "#1d2533" },
      timeScale: { borderColor: "#1d2533", timeVisible: true },
    });

    const positive = totalReturn >= 0;
    const area = chart.addSeries(AreaSeries, {
      lineColor: positive ? "#10b981" : "#f43f5e",
      topColor: positive ? "rgba(16,185,129,0.28)" : "rgba(244,63,94,0.28)",
      bottomColor: positive ? "rgba(16,185,129,0.01)" : "rgba(244,63,94,0.01)",
      lineWidth: 2,
    });

    // Ensure strictly ascending unix timestamps in seconds
    const dedup = new Map<number, number>();
    for (const pt of paper.equityCurve) {
      dedup.set(Math.floor(pt.time / 1000), pt.value);
    }
    const sorted = Array.from(dedup.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([time, value]) => ({ time: time as Time, value }));

    if (sorted.length >= 2) {
      area.setData(sorted);
      chart.timeScale().fitContent();
    }

    const observer = new ResizeObserver(() => {
      if (!chartContainerRef.current) return;
      chart.applyOptions({
        width: chartContainerRef.current.clientWidth,
        height: chartContainerRef.current.clientHeight,
      });
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.remove();
    };
  }, [paper.equityCurve, totalReturn]);

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Wallet className="h-5 w-5 text-sky-400" />
            Paper Portfolio
          </h1>
          <p className="text-xs text-[#8b98ae] mt-0.5">
            Simulated trading balance persisted locally in your browser. Zero real money at risk.
          </p>
        </div>

        <button
          onClick={() => {
            if (confirm("Reset your paper trading balance back to $100,000 and clear positions?")) {
              resetPaperAccount();
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a3447] bg-[#111824] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] hover:border-rose-500/40 hover:text-rose-300 transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset $100K Account
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Total Equity"
          value={formatCurrency(equitySummary.equity)}
          sub={`${totalReturn >= 0 ? "+" : ""}${totalReturnPct.toFixed(2)}% all time`}
          positive={totalReturn >= 0}
        />
        <KpiCard
          label="Available Cash"
          value={formatCurrency(paper.cash)}
          sub={`${((paper.cash / Math.max(equitySummary.equity, 1)) * 100).toFixed(1)}% of portfolio`}
        />
        <KpiCard
          label="Unrealized P&L"
          value={`${equitySummary.unrealizedPnl >= 0 ? "+" : ""}${formatCurrency(equitySummary.unrealizedPnl)}`}
          sub={`${positions.length} open position${positions.length === 1 ? "" : "s"}`}
          positive={equitySummary.unrealizedPnl >= 0}
        />
        <KpiCard
          label="Realized P&L"
          value={`${equitySummary.realizedPnl >= 0 ? "+" : ""}${formatCurrency(equitySummary.realizedPnl)}`}
          sub={`${paper.tradeHistory.length} total fill${paper.tradeHistory.length === 1 ? "" : "s"}`}
          positive={equitySummary.realizedPnl >= 0}
        />
      </div>

      {/* Equity Curve */}
      <div className="rounded-xl border border-[#1d2533] bg-[#0b0f16] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#8b98ae]">Equity Curve</h2>
          <Badge tone={totalReturn >= 0 ? "bull" : "bear"}>
            {totalReturn >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            {totalReturn >= 0 ? "+" : ""}
            {formatCurrency(totalReturn)}
          </Badge>
        </div>
        <div ref={chartContainerRef} className="h-[240px] w-full" />
      </div>

      {/* Open Holdings */}
      <div className="rounded-xl border border-[#1d2533] bg-[#0b0f16] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1d2533] bg-[#0d121b] text-xs font-bold uppercase tracking-wider text-[#8b98ae]">
          Open Holdings
        </div>
        {positions.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#64748b]">
            You are currently 100% in cash. Place a paper buy on the Trade page to build positions.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="bg-[#090d14] text-[10px] font-sans uppercase tracking-wider text-[#64748b]">
                <tr>
                  <th className="px-4 py-2.5">Asset</th>
                  <th className="px-4 py-2.5 text-right">Quantity</th>
                  <th className="px-4 py-2.5 text-right">Avg Entry</th>
                  <th className="px-4 py-2.5 text-right">Current</th>
                  <th className="px-4 py-2.5 text-right">Market Value</th>
                  <th className="px-4 py-2.5 text-right">Allocation</th>
                  <th className="px-4 py-2.5 text-right">Unrealized P&amp;L</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141a25]">
                {positions.map((pos) => {
                  const info = getSymbolInfo(pos.symbol);
                  const mark = pricesMap[pos.symbol] ?? pos.avgEntryPrice;
                  const value = pos.quantity * mark;
                  const alloc = (value / Math.max(equitySummary.equity, 1)) * 100;
                  const pnl = (mark - pos.avgEntryPrice) * pos.quantity;
                  return (
                    <tr key={pos.symbol} className="hover:bg-[#101622]">
                      <td className="px-4 py-3 font-sans">
                        <button
                          onClick={() => {
                            setActiveSymbol(pos.symbol);
                            router.push("/");
                          }}
                          className="font-semibold text-white hover:text-sky-400"
                        >
                          {info.display}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right text-slate-200">{pos.quantity.toFixed(4)}</td>
                      <td className="px-4 py-3 text-right text-[#94a3b8]">${formatPrice(pos.avgEntryPrice, info.decimals)}</td>
                      <td className="px-4 py-3 text-right text-white">${formatPrice(mark, info.decimals)}</td>
                      <td className="px-4 py-3 text-right text-white">{formatCurrency(value)}</td>
                      <td className="px-4 py-3 text-right text-sky-300">{alloc.toFixed(1)}%</td>
                      <td className={cn("px-4 py-3 text-right font-semibold", pnl >= 0 ? "text-emerald-400" : "text-rose-400")}>
                        {pnl >= 0 ? "+" : ""}
                        {formatCurrency(pnl)}
                      </td>
                      <td className="px-4 py-3 text-right font-sans">
                        <button
                          onClick={() => closePosition(pos.symbol, mark)}
                          className="rounded border border-rose-500/30 bg-rose-500/12 px-2.5 py-1 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/22"
                        >
                          Close
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Trade History */}
      <div className="rounded-xl border border-[#1d2533] bg-[#0b0f16] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1d2533] bg-[#0d121b] text-xs font-bold uppercase tracking-wider text-[#8b98ae]">
          Recent Trade History
        </div>
        {paper.tradeHistory.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#64748b]">No executed trades yet.</div>
        ) : (
          <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="bg-[#090d14] text-[10px] font-sans uppercase tracking-wider text-[#64748b] sticky top-0">
                <tr>
                  <th className="px-4 py-2.5">Time</th>
                  <th className="px-4 py-2.5">Symbol</th>
                  <th className="px-4 py-2.5">Side</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5 text-right">Price</th>
                  <th className="px-4 py-2.5 text-right">Fee</th>
                  <th className="px-4 py-2.5 text-right">Realized P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141a25]">
                {paper.tradeHistory.map((t) => {
                  const info = getSymbolInfo(t.symbol);
                  return (
                    <tr key={t.id} className="hover:bg-[#101622]">
                      <td className="px-4 py-2.5 font-sans text-[#78869e]">{formatDateTimeShort(t.timestamp)}</td>
                      <td className="px-4 py-2.5 font-sans font-semibold text-white">{info.display}</td>
                      <td className="px-4 py-2.5 font-sans">
                        <Badge tone={t.side === "buy" ? "bull" : "bear"}>{t.side}</Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-200">{t.quantity.toFixed(4)}</td>
                      <td className="px-4 py-2.5 text-right text-white">${formatPrice(t.price, info.decimals)}</td>
                      <td className="px-4 py-2.5 text-right text-[#78869e]">{formatCurrency(t.fee)}</td>
                      <td
                        className={cn(
                          "px-4 py-2.5 text-right font-semibold",
                          t.realizedPnl === undefined
                            ? "text-[#64748b]"
                            : t.realizedPnl >= 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        )}
                      >
                        {t.realizedPnl === undefined
                          ? "—"
                          : `${t.realizedPnl >= 0 ? "+" : ""}${formatCurrency(t.realizedPnl)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  positive,
}: {
  label: string;
  value: string;
  sub: string;
  positive?: boolean;
}) {
  return (
    <div className="rounded-xl border border-[#1d2533] bg-[#0b0f16] p-4 space-y-1">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#78869e]">{label}</div>
      <div
        className={cn(
          "text-xl font-bold font-mono tabular-nums",
          positive === undefined ? "text-white" : positive ? "text-emerald-400" : "text-rose-400"
        )}
      >
        {value}
      </div>
      <div className="text-[11px] text-[#78869e]">{sub}</div>
    </div>
  );
}
