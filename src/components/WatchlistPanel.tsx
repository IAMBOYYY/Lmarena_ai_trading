"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useApp } from "@/lib/store";
import { SYMBOLS } from "@/lib/symbols";
import type { AssetClass } from "@/lib/types";
import { formatPrice, formatSignedPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Sparkline } from "./Sparkline";

export function WatchlistPanel({
  activeSymbol,
  onSelectSymbol,
}: {
  activeSymbol: string;
  onSelectSymbol: (symbol: string) => void;
}) {
  const { quotes } = useApp();
  const [tab, setTab] = useState<"all" | AssetClass>("all");
  const [query, setQuery] = useState("");

  const items = useMemo(() => {
    const qMap = new Map(quotes.map((q) => [q.symbol, q]));
    const qLower = query.trim().toLowerCase();
    return SYMBOLS.filter((s) => {
      if (tab !== "all" && s.assetClass !== tab) return false;
      if (qLower && !s.symbol.toLowerCase().includes(qLower) && !s.name.toLowerCase().includes(qLower)) {
        return false;
      }
      return true;
    }).map((info) => ({ info, quote: qMap.get(info.symbol) }));
  }, [quotes, tab, query]);

  return (
    <div className="flex flex-col rounded-xl border border-[#1d2533] bg-[#0b0f16] overflow-hidden h-full">
      <div className="p-2.5 border-b border-[#1d2533] space-y-2 bg-[#0d121b]">
        <div className="relative">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#64748b]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search symbol..."
            className="w-full rounded-md border border-[#1d2533] bg-[#080c12] pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-[#5c687c] focus:outline-none focus:border-sky-500/50"
          />
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(["all", "crypto", "stock", "forex"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "rounded py-1 text-[10px] font-semibold uppercase tracking-wide transition-colors",
                tab === t
                  ? "bg-sky-500/18 text-sky-300 border border-sky-500/30"
                  : "text-[#78869e] hover:text-white hover:bg-[#141b27] border border-transparent"
              )}
            >
              {t === "all" ? "All" : t === "stock" ? "Stocks" : t}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[#141a25] max-h-[520px] xl:max-h-[560px]">
        {items.map(({ info, quote }) => {
          const active = activeSymbol === info.symbol;
          const positive = (quote?.changePercent ?? 0) >= 0;
          return (
            <button
              key={info.symbol}
              onClick={() => onSelectSymbol(info.symbol)}
              className={cn(
                "w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors",
                active ? "bg-sky-500/10 border-l-2 border-l-sky-400" : "hover:bg-[#111723] border-l-2 border-l-transparent"
              )}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-white truncate">{info.display}</span>
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full shrink-0",
                      quote?.isLive ? "bg-emerald-400" : "bg-amber-400/70"
                    )}
                    title={quote?.isLive ? `Live (${quote.source})` : "Simulated Demo"}
                  />
                </div>
                <div className="text-[10px] text-[#78869e] truncate">{info.name}</div>
              </div>

              <div className="hidden 2xl:block">
                {quote?.sparkline && quote.sparkline.length > 1 && (
                  <Sparkline data={quote.sparkline} positive={positive} width={44} height={18} />
                )}
              </div>

              <div className="text-right font-mono tabular-nums shrink-0">
                <div className="text-xs font-medium text-white">
                  {quote ? formatPrice(quote.price, info.decimals) : "—"}
                </div>
                <div className={cn("text-[10px] font-semibold", positive ? "text-emerald-400" : "text-rose-400")}>
                  {quote ? formatSignedPercent(quote.changePercent) : "0.00%"}
                </div>
              </div>
            </button>
          );
        })}
        {items.length === 0 && (
          <div className="p-6 text-center text-xs text-[#64748b]">No matching symbols.</div>
        )}
      </div>
    </div>
  );
}
