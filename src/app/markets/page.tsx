"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, RefreshCw, Search } from "lucide-react";
import { useApp } from "@/lib/store";
import { SYMBOLS } from "@/lib/symbols";
import type { AssetClass } from "@/lib/types";
import { formatPrice, formatSignedPercent, formatVolume } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Sparkline } from "@/components/Sparkline";
import { Badge } from "@/components/Badge";

export default function MarketsPage() {
  const router = useRouter();
  const { quotes, quotesLiveCount, refreshQuotes, setActiveSymbol } = useApp();
  const [filter, setFilter] = useState<"all" | AssetClass>("all");
  const [search, setSearch] = useState("");
  const [spinning, setSpinning] = useState(false);

  const handleRefresh = async () => {
    setSpinning(true);
    await refreshQuotes();
    setTimeout(() => setSpinning(false), 400);
  };

  const rows = useMemo(() => {
    const qMap = new Map(quotes.map((q) => [q.symbol, q]));
    const s = search.trim().toLowerCase();
    return SYMBOLS.filter((info) => {
      if (filter !== "all" && info.assetClass !== filter) return false;
      if (s && !info.symbol.toLowerCase().includes(s) && !info.name.toLowerCase().includes(s)) {
        return false;
      }
      return true;
    }).map((info) => ({ info, quote: qMap.get(info.symbol) }));
  }, [quotes, filter, search]);

  const openChart = (symbol: string) => {
    setActiveSymbol(symbol);
    router.push("/");
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Markets</h1>
          <p className="text-xs text-[#8b98ae] mt-0.5">
            Track crypto, US stocks, and forex pairs. Click any market to launch its live candlestick terminal.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={quotesLiveCount > 0 ? "bull" : "amber"} dot>
            {quotesLiveCount > 0 ? `${quotesLiveCount} Live` : "Demo Prices"}
          </Badge>
          <button
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#243044] bg-[#111824] px-3 py-1.5 text-xs font-medium text-white hover:border-sky-500/40 transition-colors"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", spinning && "animate-spin text-sky-400")} />
            Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 rounded-lg border border-[#1d2533] bg-[#0b0f16] p-1">
          {(
            [
              { id: "all", label: "All Markets" },
              { id: "crypto", label: "Crypto (Free Live)" },
              { id: "stock", label: "US Stocks" },
              { id: "forex", label: "Forex" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                filter === t.id
                  ? "bg-sky-500/18 text-sky-300 border border-sky-500/30"
                  : "text-[#8b98ae] hover:text-white border border-transparent"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by ticker or name..."
            className="w-full rounded-lg border border-[#1d2533] bg-[#0b0f16] pl-8 pr-3 py-2 text-xs text-white placeholder:text-[#5c687c] focus:outline-none focus:border-sky-500/50"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-[#1d2533] bg-[#0b0f16] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead className="border-b border-[#1d2533] bg-[#0d121b] text-[10px] font-sans uppercase tracking-wider text-[#64748b]">
              <tr>
                <th className="px-4 py-3">Asset</th>
                <th className="px-4 py-3">Class</th>
                <th className="px-4 py-3 text-right">Last Price</th>
                <th className="px-4 py-3 text-right">24h Change</th>
                <th className="px-4 py-3 text-right hidden md:table-cell">24h High / Low</th>
                <th className="px-4 py-3 text-right hidden sm:table-cell">24h Volume</th>
                <th className="px-4 py-3 text-center hidden lg:table-cell">Trend</th>
                <th className="px-4 py-3">Feed</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141a25]">
              {rows.map(({ info, quote }) => {
                const positive = (quote?.changePercent ?? 0) >= 0;
                return (
                  <tr
                    key={info.symbol}
                    onClick={() => openChart(info.symbol)}
                    className="cursor-pointer hover:bg-[#111824] transition-colors"
                  >
                    <td className="px-4 py-3 font-sans">
                      <div className="font-semibold text-white">{info.display}</div>
                      <div className="text-[11px] text-[#78869e]">{info.name}</div>
                    </td>
                    <td className="px-4 py-3 font-sans">
                      <Badge tone="neutral">{info.assetClass}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-white">
                      {quote ? `$${formatPrice(quote.price, info.decimals)}` : "—"}
                    </td>
                    <td
                      className={cn(
                        "px-4 py-3 text-right font-semibold",
                        positive ? "text-emerald-400" : "text-rose-400"
                      )}
                    >
                      {quote ? formatSignedPercent(quote.changePercent) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-[#94a3b8] hidden md:table-cell">
                      {quote ? (
                        <>
                          ${formatPrice(quote.high24h, info.decimals)} / $
                          {formatPrice(quote.low24h, info.decimals)}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-[#94a3b8] hidden sm:table-cell">
                      {quote && quote.volume24h > 0 ? formatVolume(quote.volume24h) : "—"}
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell">
                      <div className="flex justify-center">
                        {quote?.sparkline ? (
                          <Sparkline data={quote.sparkline} positive={positive} width={80} height={26} />
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-sans">
                      <Badge tone={quote?.isLive ? "bull" : "amber"}>
                        {quote?.isLive ? quote.source : "Demo"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-sans">
                      <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/12 px-2.5 py-1 text-[11px] font-semibold text-sky-300">
                        Trade <ArrowRight className="h-3 w-3" />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
