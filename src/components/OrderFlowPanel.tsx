"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import type { OrderFlowData } from "@/lib/types";
import { formatCurrency, formatPrice, formatTimeShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "./Badge";

export function OrderFlowPanel({
  symbol,
  decimals,
  currentPrice,
}: {
  symbol: string;
  decimals: number;
  currentPrice: number;
}) {
  const { settings } = useApp();
  const [flow, setFlow] = useState<OrderFlowData | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(
          `/api/market/orderflow?symbol=${encodeURIComponent(symbol)}&provider=${settings.preferredMarketProvider}&price=${currentPrice || ""}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as OrderFlowData;
        if (active) setFlow(data);
      } catch {
        // ignore transient errors
      }
    };
    load();
    const timer = setInterval(load, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [symbol, settings.preferredMarketProvider, currentPrice]);

  if (!flow) {
    return <div className="p-6 text-center text-xs text-[#64748b]">Loading free order flow...</div>;
  }

  const buyPct = Math.round(flow.buyVolumeRatio * 100);
  const sellPct = 100 - buyPct;
  const maxBucket = Math.max(
    ...flow.footprint.map((b) => Math.max(b.buyVol, b.sellVol)),
    1
  );

  // Build crisp CVD SVG polyline
  const cvdMin = Math.min(...flow.cvdSeries, 0);
  const cvdMax = Math.max(...flow.cvdSeries, 1);
  const cvdRange = cvdMax - cvdMin || 1;
  const w = 260;
  const h = 44;
  const pts = flow.cvdSeries
    .map((v, i) => {
      const x = (i / Math.max(1, flow.cvdSeries.length - 1)) * w;
      const y = h - 4 - ((v - cvdMin) / cvdRange) * (h - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const cvdPositive = flow.cvdSlope >= 0;

  return (
    <div className="p-3.5 space-y-4 text-xs">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8492a6]">
          Free Order Flow
        </span>
        <Badge tone={flow.isLive ? "bull" : "amber"}>
          {flow.isLive ? "LIVE · Binance" : "DEMO"}
        </Badge>
      </div>

      {/* Buy / Sell Aggressive Volume Ratio */}
      <div className="space-y-1.5">
        <div className="flex justify-between font-mono text-[11px]">
          <span className="text-emerald-400 font-semibold">Buy {buyPct}%</span>
          <span className="text-[#8492a6]">Delta {flow.netDelta >= 0 ? "+" : ""}{flow.netDelta.toFixed(1)}</span>
          <span className="text-rose-400 font-semibold">Sell {sellPct}%</span>
        </div>
        <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-[#161f2e]">
          <div className="bg-emerald-500 transition-all duration-500" style={{ width: `${buyPct}%` }} />
          <div className="bg-rose-500 transition-all duration-500" style={{ width: `${sellPct}%` }} />
        </div>
        <div className="flex items-center justify-between text-[10px] text-[#75849a]">
          <span>Book Imbalance</span>
          <span className={cn("font-mono font-semibold", flow.imbalance >= 0 ? "text-emerald-400" : "text-rose-400")}>
            {flow.imbalance >= 0 ? "+" : ""}
            {(flow.imbalance * 100).toFixed(0)}% ({flow.imbalance > 0.12 ? "Bid Heavy" : flow.imbalance < -0.12 ? "Ask Heavy" : "Balanced"})
          </span>
        </div>
      </div>

      {/* CVD Mini Curve */}
      <div className="rounded-lg border border-[#1a2230] bg-[#080c12] p-2.5 space-y-1.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-semibold text-[#94a3b8]">Cumulative Volume Delta (CVD)</span>
          <span className={cn("font-mono font-semibold", cvdPositive ? "text-emerald-400" : "text-rose-400")}>
            {cvdPositive ? "Accumulating" : "Distributing"}
          </span>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-11 overflow-visible">
          <polyline
            fill="none"
            stroke={cvdPositive ? "#10b981" : "#f43f5e"}
            strokeWidth="1.8"
            strokeLinejoin="round"
            points={pts}
          />
        </svg>
      </div>

      {/* Footprint Price-Level Delta Buckets */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#6e7d94]">
          <span>Sell Vol</span>
          <span>Price Level</span>
          <span>Buy Vol</span>
        </div>
        <div className="space-y-1 font-mono text-[10px] tabular-nums">
          {flow.footprint.slice(0, 7).map((lvl, idx) => (
            <div key={idx} className="grid grid-cols-3 items-center gap-1.5">
              <div className="flex items-center justify-end gap-1">
                <span className="text-rose-300">{lvl.sellVol.toFixed(0)}</span>
                <div className="w-10 h-2 rounded-sm bg-[#141c29] flex justify-end overflow-hidden">
                  <div
                    className="h-full bg-rose-500/65"
                    style={{ width: `${Math.min(100, (lvl.sellVol / maxBucket) * 100)}%` }}
                  />
                </div>
              </div>
              <span
                className={cn(
                  "text-center font-semibold",
                  lvl.delta > 0 ? "text-emerald-300" : lvl.delta < 0 ? "text-rose-300" : "text-slate-300"
                )}
              >
                {formatPrice(lvl.price, decimals)}
              </span>
              <div className="flex items-center gap-1">
                <div className="w-10 h-2 rounded-sm bg-[#141c29] overflow-hidden">
                  <div
                    className="h-full bg-emerald-500/65"
                    style={{ width: `${Math.min(100, (lvl.buyVol / maxBucket) * 100)}%` }}
                  />
                </div>
                <span className="text-emerald-300">{lvl.buyVol.toFixed(0)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Large / Whale Prints Tape */}
      <div className="space-y-1.5">
        <div className="text-[10px] uppercase tracking-wider text-[#6e7d94]">Large Prints Tape</div>
        <div className="max-h-[130px] overflow-y-auto divide-y divide-[#141b26] font-mono text-[10px] tabular-nums">
          {flow.whalePrints.slice(0, 7).map((p) => (
            <div key={p.id} className="flex items-center justify-between py-1">
              <span className={p.side === "buy" ? "text-emerald-400 font-semibold" : "text-rose-400 font-semibold"}>
                {p.side === "buy" ? "BUY" : "SELL"}
              </span>
              <span className="text-slate-200">${formatPrice(p.price, decimals)}</span>
              <span className="text-[#94a3b8]">{formatCurrency(p.usdValue, true)}</span>
              <span className="text-[#64748b]">{formatTimeShort(p.time)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
