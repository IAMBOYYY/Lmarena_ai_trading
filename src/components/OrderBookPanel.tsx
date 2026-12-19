"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import type { OrderBook } from "@/lib/types";
import { formatPrice } from "@/lib/format";
import { Badge } from "./Badge";

export function OrderBookPanel({
  symbol,
  decimals,
  currentPrice,
}: {
  symbol: string;
  decimals: number;
  currentPrice: number;
}) {
  const { settings } = useApp();
  const [book, setBook] = useState<OrderBook | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(
          `/api/market/orderbook?symbol=${encodeURIComponent(symbol)}&provider=${settings.preferredMarketProvider}&price=${currentPrice || ""}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as OrderBook;
        if (active) setBook(data);
      } catch {
        // ignore transient error
      }
    };
    load();
    const timer = setInterval(load, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [symbol, settings.preferredMarketProvider, currentPrice]);

  if (!book) {
    return <div className="p-6 text-center text-xs text-[#64748b]">Loading order book...</div>;
  }

  const maxTotal = Math.max(
    book.asks.at(-1)?.total ?? 1,
    book.bids.at(-1)?.total ?? 1
  );

  return (
    <div className="p-2.5 space-y-2 text-[11px] font-mono tabular-nums">
      <div className="flex items-center justify-between px-1">
        <span className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[#78869e]">
          Market Depth
        </span>
        <Badge tone={book.isLive ? "bull" : "amber"}>{book.isLive ? "LIVE" : "DEMO"}</Badge>
      </div>

      <div className="grid grid-cols-3 text-[10px] text-[#64748b] px-1">
        <span>Price</span>
        <span className="text-right">Size</span>
        <span className="text-right">Total</span>
      </div>

      {/* Asks (reversed so lowest ask sits nearest spread) */}
      <div className="space-y-0.5">
        {[...book.asks].slice(0, 7).reverse().map((lvl, idx) => (
          <div key={`a-${idx}`} className="relative grid grid-cols-3 px-1 py-0.5 rounded overflow-hidden">
            <div
              className="absolute inset-y-0 right-0 bg-rose-500/12 pointer-events-none"
              style={{ width: `${Math.min(100, (lvl.total / maxTotal) * 100)}%` }}
            />
            <span className="relative text-rose-400">{formatPrice(lvl.price, decimals)}</span>
            <span className="relative text-right text-slate-300">{lvl.size.toFixed(2)}</span>
            <span className="relative text-right text-[#78869e]">{lvl.total.toFixed(1)}</span>
          </div>
        ))}
      </div>

      {/* Mid / Spread */}
      <div className="flex items-center justify-between rounded border border-[#1d2533] bg-[#0e141f] px-2 py-1.5">
        <span className="font-semibold text-white text-xs">
          ${formatPrice(currentPrice || book.bids[0]?.price || 0, decimals)}
        </span>
        <span className="text-[10px] text-[#8b98ae]">
          Spread {formatPrice(book.spread, decimals)} ({book.spreadPercent.toFixed(3)}%)
        </span>
      </div>

      {/* Bids */}
      <div className="space-y-0.5">
        {book.bids.slice(0, 7).map((lvl, idx) => (
          <div key={`b-${idx}`} className="relative grid grid-cols-3 px-1 py-0.5 rounded overflow-hidden">
            <div
              className="absolute inset-y-0 right-0 bg-emerald-500/12 pointer-events-none"
              style={{ width: `${Math.min(100, (lvl.total / maxTotal) * 100)}%` }}
            />
            <span className="relative text-emerald-400">{formatPrice(lvl.price, decimals)}</span>
            <span className="relative text-right text-slate-300">{lvl.size.toFixed(2)}</span>
            <span className="relative text-right text-[#78869e]">{lvl.total.toFixed(1)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
