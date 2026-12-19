"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Newspaper, RefreshCw } from "lucide-react";
import { useApp } from "@/lib/store";
import type { NewsResponse } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge } from "./Badge";

export function NewsPanel({ symbol }: { symbol: string }) {
  const { keyHeaders } = useApp();
  const [news, setNews] = useState<NewsResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/market/news?symbol=${encodeURIComponent(symbol)}`, {
        cache: "no-store",
        headers: keyHeaders,
      });
      if (res.ok) setNews((await res.json()) as NewsResponse);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, keyHeaders]);

  return (
    <div className="p-3.5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Newspaper className="h-3.5 w-3.5 text-sky-400" />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8492a6]">
            Market News Wire
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {news && (
            <Badge
              tone={
                news.sentimentLabel === "Bullish"
                  ? "bull"
                  : news.sentimentLabel === "Bearish"
                  ? "bear"
                  : "neutral"
              }
            >
              {news.sentimentLabel} ({news.sentimentScore >= 0 ? "+" : ""}
              {news.sentimentScore.toFixed(2)})
            </Badge>
          )}
          <button
            onClick={load}
            className="rounded p-1 text-[#6e7d94] hover:text-white"
            aria-label="Refresh news"
          >
            <RefreshCw className={cn("h-3 w-3", loading && "animate-spin text-sky-400")} />
          </button>
        </div>
      </div>

      {!news ? (
        <div className="py-8 text-center text-xs text-[#64748b]">Fetching free market news...</div>
      ) : (
        <div className="space-y-2 max-h-[420px] overflow-y-auto pr-0.5">
          {news.articles.map((a) => (
            <a
              key={a.id}
              href={a.url !== "#" ? a.url : undefined}
              target={a.url !== "#" ? "_blank" : undefined}
              rel="noopener noreferrer"
              className="block rounded-lg border border-[#1a2230] bg-[#090d14] p-2.5 hover:border-[#2a3850] transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="text-[#78869e] font-medium truncate">{a.source}</span>
                <Badge
                  tone={a.sentiment === "bullish" ? "bull" : a.sentiment === "bearish" ? "bear" : "neutral"}
                >
                  {a.sentiment}
                </Badge>
              </div>
              <p className="text-[11px] font-medium text-slate-200 leading-snug flex items-start gap-1">
                <span className="flex-1">{a.title}</span>
                {a.url !== "#" && <ExternalLink className="h-3 w-3 shrink-0 text-[#64748b] mt-0.5" />}
              </p>
            </a>
          ))}
          <div className="text-[10px] text-[#64748b] text-center pt-1">
            Sources: {news.sourcesUsed.join(" · ")}
          </div>
        </div>
      )}
    </div>
  );
}
