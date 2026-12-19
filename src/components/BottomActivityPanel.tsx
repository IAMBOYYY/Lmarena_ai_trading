"use client";

import { useState } from "react";
import { Trash2, X } from "lucide-react";
import { useApp } from "@/lib/store";
import { getSymbolInfo } from "@/lib/symbols";
import { formatCurrency, formatDateTimeShort, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "./Badge";

type Tab = "positions" | "orders" | "history" | "ai";

export function BottomActivityPanel({
  onSelectSymbol,
}: {
  onSelectSymbol: (symbol: string) => void;
}) {
  const { paper, pricesMap, cancelOrder, closePosition, clearAiLogs } = useApp();
  const [tab, setTab] = useState<Tab>("positions");

  const positions = Object.values(paper.positions);

  return (
    <div className="rounded-xl border border-[#1d2533] bg-[#0b0f16] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#1d2533] bg-[#0d121b] px-3">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: "positions", label: "Positions", count: positions.length },
              { id: "orders", label: "Open Orders", count: paper.openOrders.length },
              { id: "history", label: "Trade History", count: paper.tradeHistory.length },
              { id: "ai", label: "AI Activity", count: paper.aiLogs.length },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap",
                tab === item.id
                  ? "border-sky-400 text-white"
                  : "border-transparent text-[#78869e] hover:text-slate-200"
              )}
            >
              <span>{item.label}</span>
              <span className="rounded bg-[#161f2e] px-1.5 py-0.5 text-[10px] font-mono text-[#94a3b8]">
                {item.count}
              </span>
            </button>
          ))}
        </div>

        {tab === "ai" && paper.aiLogs.length > 0 && (
          <button
            onClick={clearAiLogs}
            className="flex items-center gap-1 text-[11px] text-[#78869e] hover:text-rose-400 transition-colors"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        )}
      </div>

      <div className="overflow-x-auto max-h-[260px] overflow-y-auto">
        {tab === "positions" && (
          positions.length === 0 ? (
            <EmptyState text="No open paper positions yet. Use the Buy panel to place a simulated trade." />
          ) : (
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="bg-[#090d14] text-[10px] font-sans uppercase tracking-wider text-[#64748b] sticky top-0">
                <tr>
                  <th className="px-3 py-2">Symbol</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Avg Entry</th>
                  <th className="px-3 py-2 text-right">Mark Price</th>
                  <th className="px-3 py-2 text-right">Value</th>
                  <th className="px-3 py-2 text-right">Unrealized P&amp;L</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141a25]">
                {positions.map((pos) => {
                  const info = getSymbolInfo(pos.symbol);
                  const mark = pricesMap[pos.symbol] ?? pos.avgEntryPrice;
                  const value = pos.quantity * mark;
                  const pnl = (mark - pos.avgEntryPrice) * pos.quantity;
                  const pnlPct = ((mark - pos.avgEntryPrice) / pos.avgEntryPrice) * 100;
                  return (
                    <tr key={pos.symbol} className="hover:bg-[#101622]">
                      <td className="px-3 py-2.5 font-sans">
                        <button
                          onClick={() => onSelectSymbol(pos.symbol)}
                          className="font-semibold text-white hover:text-sky-400"
                        >
                          {info.display}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-200">{pos.quantity.toFixed(4)}</td>
                      <td className="px-3 py-2.5 text-right text-[#94a3b8]">${formatPrice(pos.avgEntryPrice, info.decimals)}</td>
                      <td className="px-3 py-2.5 text-right text-white">${formatPrice(mark, info.decimals)}</td>
                      <td className="px-3 py-2.5 text-right text-slate-200">{formatCurrency(value)}</td>
                      <td className={cn("px-3 py-2.5 text-right font-semibold", pnl >= 0 ? "text-emerald-400" : "text-rose-400")}>
                        {pnl >= 0 ? "+" : ""}
                        {formatCurrency(pnl)} ({pnlPct >= 0 ? "+" : ""}
                        {pnlPct.toFixed(2)}%)
                      </td>
                      <td className="px-3 py-2.5 text-right font-sans">
                        <button
                          onClick={() => closePosition(pos.symbol, mark)}
                          className="rounded border border-rose-500/30 bg-rose-500/12 px-2 py-1 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/22"
                        >
                          Close
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )
        )}

        {tab === "orders" && (
          paper.openOrders.length === 0 ? (
            <EmptyState text="No pending limit orders. Switch the Trade ticket to Limit to queue orders." />
          ) : (
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="bg-[#090d14] text-[10px] font-sans uppercase tracking-wider text-[#64748b] sticky top-0">
                <tr>
                  <th className="px-3 py-2">Time</th>
                  <th className="px-3 py-2">Symbol</th>
                  <th className="px-3 py-2">Side</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Limit Price</th>
                  <th className="px-3 py-2 text-right">Cancel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141a25]">
                {paper.openOrders.map((ord) => {
                  const info = getSymbolInfo(ord.symbol);
                  return (
                    <tr key={ord.id} className="hover:bg-[#101622]">
                      <td className="px-3 py-2 text-[#78869e] font-sans">{formatDateTimeShort(ord.createdAt)}</td>
                      <td className="px-3 py-2 font-sans font-semibold text-white">{info.display}</td>
                      <td className="px-3 py-2">
                        <Badge tone={ord.side === "buy" ? "bull" : "bear"}>{ord.side}</Badge>
                      </td>
                      <td className="px-3 py-2 text-right text-slate-200">{ord.quantity.toFixed(4)}</td>
                      <td className="px-3 py-2 text-right text-sky-300">${formatPrice(ord.limitPrice, info.decimals)}</td>
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={() => cancelOrder(ord.id)}
                          className="inline-flex items-center gap-1 rounded border border-[#2a3447] px-2 py-0.5 text-[10px] font-sans text-[#94a3b8] hover:text-rose-300 hover:border-rose-500/40"
                        >
                          <X className="h-3 w-3" /> Cancel
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )
        )}

        {tab === "history" && (
          paper.tradeHistory.length === 0 ? (
            <EmptyState text="No executed paper trades yet." />
          ) : (
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="bg-[#090d14] text-[10px] font-sans uppercase tracking-wider text-[#64748b] sticky top-0">
                <tr>
                  <th className="px-3 py-2">Time</th>
                  <th className="px-3 py-2">Symbol</th>
                  <th className="px-3 py-2">Side</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Fill Price</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2 text-right">Realized P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141a25]">
                {paper.tradeHistory.map((t) => {
                  const info = getSymbolInfo(t.symbol);
                  return (
                    <tr key={t.id} className="hover:bg-[#101622]">
                      <td className="px-3 py-2 text-[#78869e] font-sans">{formatDateTimeShort(t.timestamp)}</td>
                      <td className="px-3 py-2 font-sans font-semibold text-white">{info.display}</td>
                      <td className="px-3 py-2">
                        <Badge tone={t.side === "buy" ? "bull" : "bear"}>{t.side}</Badge>
                      </td>
                      <td className="px-3 py-2 text-right text-slate-200">{t.quantity.toFixed(4)}</td>
                      <td className="px-3 py-2 text-right text-white">${formatPrice(t.price, info.decimals)}</td>
                      <td className="px-3 py-2 text-right text-[#94a3b8]">{formatCurrency(t.total)}</td>
                      <td
                        className={cn(
                          "px-3 py-2 text-right font-semibold",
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
          )
        )}

        {tab === "ai" && (
          paper.aiLogs.length === 0 ? (
            <EmptyState text="No AI signal logs yet. Open the AI Signal tab and click Generate AI Summary." />
          ) : (
            <div className="divide-y divide-[#141a25]">
              {paper.aiLogs.map((log) => (
                <div key={log.id} className="px-3 py-2.5 space-y-1 hover:bg-[#101622]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{log.symbol}</span>
                      <span className="text-[#64748b] font-mono">{log.timeframe}</span>
                      <Badge
                        tone={
                          log.signal.includes("BUY")
                            ? "bull"
                            : log.signal.includes("SELL")
                            ? "bear"
                            : "amber"
                        }
                      >
                        {log.signal} ({log.confidence}%)
                      </Badge>
                      <span className="text-[10px] text-sky-400">{log.provider}</span>
                    </div>
                    <span className="text-[10px] text-[#64748b] font-mono">
                      {formatDateTimeShort(log.timestamp)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#a3b1c6] leading-relaxed">{log.summary}</p>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="px-4 py-8 text-center text-xs text-[#64748b]">{text}</div>;
}
