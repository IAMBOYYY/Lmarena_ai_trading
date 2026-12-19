"use client";

import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, ShieldCheck } from "lucide-react";
import { useApp } from "@/lib/store";
import type { OrderSide, OrderType, SymbolInfo } from "@/lib/types";
import { formatCurrency, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

export function TradeTicket({
  symbolInfo,
  currentPrice,
}: {
  symbolInfo: SymbolInfo;
  currentPrice: number;
}) {
  const { paper, settings, placeOrder } = useApp();
  const [side, setSide] = useState<OrderSide>("buy");
  const [orderType, setOrderType] = useState<OrderType>("market");
  const [usdInput, setUsdInput] = useState(String(settings.defaultOrderUsd || 1000));
  const [limitInput, setLimitInput] = useState("");

  useEffect(() => {
    if (orderType === "limit" && !limitInput && currentPrice > 0) {
      setLimitInput(currentPrice.toFixed(symbolInfo.decimals));
    }
  }, [orderType, currentPrice, symbolInfo.decimals, limitInput]);

  useEffect(() => {
    setLimitInput("");
  }, [symbolInfo.symbol]);

  const position = paper.positions[symbolInfo.symbol];
  const heldQty = position?.quantity ?? 0;
  const effectivePrice =
    orderType === "limit" && Number(limitInput) > 0 ? Number(limitInput) : currentPrice;

  const parsedUsd = Math.max(0, Number(usdInput) || 0);
  const estQty = effectivePrice > 0 ? parsedUsd / effectivePrice : 0;
  const estFee = parsedUsd * (settings.feeRateBps / 10000);
  const estTotal = side === "buy" ? parsedUsd + estFee : Math.max(0, parsedUsd - estFee);

  const applyPct = (pct: number) => {
    if (side === "buy") {
      const avail = paper.cash / (1 + settings.feeRateBps / 10000);
      setUsdInput((avail * pct).toFixed(2));
    } else {
      const maxUsd = heldQty * effectivePrice;
      setUsdInput((maxUsd * pct).toFixed(2));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPrice || estQty <= 0) return;
    placeOrder({
      symbol: symbolInfo.symbol,
      assetClass: symbolInfo.assetClass,
      side,
      type: orderType,
      quantity: estQty,
      marketPrice: currentPrice,
      limitPrice: orderType === "limit" ? Number(limitInput) : undefined,
      source: "manual",
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 p-3">
      {/* Buy / Sell Segmented Toggle */}
      <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#080c12] p-1 border border-[#1d2533]">
        <button
          type="button"
          onClick={() => setSide("buy")}
          className={cn(
            "flex items-center justify-center gap-1 rounded-md py-2 text-xs font-bold transition-all",
            side === "buy"
              ? "bg-emerald-500 text-[#04140e] shadow-sm shadow-emerald-500/25"
              : "text-[#8b98ae] hover:text-white"
          )}
        >
          <ArrowUpRight className="h-3.5 w-3.5" />
          Buy
        </button>
        <button
          type="button"
          onClick={() => setSide("sell")}
          className={cn(
            "flex items-center justify-center gap-1 rounded-md py-2 text-xs font-bold transition-all",
            side === "sell"
              ? "bg-rose-500 text-white shadow-sm shadow-rose-500/25"
              : "text-[#8b98ae] hover:text-white"
          )}
        >
          <ArrowDownRight className="h-3.5 w-3.5" />
          Sell
        </button>
      </div>

      {/* Order Type */}
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5">
          {(["market", "limit"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setOrderType(t)}
              className={cn(
                "rounded px-2.5 py-1 text-[11px] font-semibold capitalize border transition-colors",
                orderType === t
                  ? "bg-[#151e2d] border-sky-500/35 text-sky-300"
                  : "border-transparent text-[#78869e] hover:text-white"
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <span className="text-[10px] font-mono text-[#78869e]">
          {side === "buy"
            ? `Cash: ${formatCurrency(paper.cash)}`
            : `Held: ${heldQty.toFixed(4)}`}
        </span>
      </div>

      {/* Limit Price input */}
      {orderType === "limit" && (
        <div className="space-y-1">
          <label className="flex items-center justify-between text-[11px] text-[#8b98ae]">
            <span>Limit Price (USD)</span>
            <button
              type="button"
              onClick={() => setLimitInput(currentPrice.toFixed(symbolInfo.decimals))}
              className="text-sky-400 hover:underline font-mono"
            >
              Use Last ({formatPrice(currentPrice, symbolInfo.decimals)})
            </button>
          </label>
          <input
            type="number"
            step="any"
            min="0"
            value={limitInput}
            onChange={(e) => setLimitInput(e.target.value)}
            className="w-full rounded-lg border border-[#1d2533] bg-[#080c12] px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-sky-500/50"
          />
        </div>
      )}

      {/* Amount in USD */}
      <div className="space-y-1">
        <label className="flex items-center justify-between text-[11px] text-[#8b98ae]">
          <span>Order Value (USD)</span>
          <span className="font-mono text-[#a3b1c6]">
            ≈ {estQty.toFixed(symbolInfo.assetClass === "stock" ? 3 : 5)} {symbolInfo.symbol.replace(/USDT$/, "")}
          </span>
        </label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[#64748b] font-mono">$</span>
          <input
            type="number"
            step="any"
            min="0"
            value={usdInput}
            onChange={(e) => setUsdInput(e.target.value)}
            placeholder="1000"
            className="w-full rounded-lg border border-[#1d2533] bg-[#080c12] pl-7 pr-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-sky-500/50"
          />
        </div>
        <div className="grid grid-cols-4 gap-1 pt-1">
          {[0.25, 0.5, 0.75, 1].map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => applyPct(pct)}
              className="rounded border border-[#1d2533] bg-[#0e141f] py-1 text-[10px] font-mono font-semibold text-[#8b98ae] hover:text-white hover:border-[#2a3850] transition-colors"
            >
              {pct * 100}%
            </button>
          ))}
        </div>
      </div>

      {/* Summary */}
      <div className="rounded-lg border border-[#18202e] bg-[#090d14] p-2.5 space-y-1.5 text-[11px] font-mono tabular-nums">
        <div className="flex justify-between text-[#8b98ae]">
          <span>Est. Fill Price</span>
          <span className="text-white">${formatPrice(effectivePrice, symbolInfo.decimals)}</span>
        </div>
        <div className="flex justify-between text-[#8b98ae]">
          <span>Sim Fee ({(settings.feeRateBps / 100).toFixed(2)}%)</span>
          <span className="text-slate-300">{formatCurrency(estFee)}</span>
        </div>
        <div className="flex justify-between border-t border-[#18202e] pt-1.5 font-semibold">
          <span className="text-[#a3b1c6] font-sans">Est. {side === "buy" ? "Total Cost" : "Proceeds"}</span>
          <span className="text-white">{formatCurrency(estTotal)}</span>
        </div>
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={!currentPrice || estQty <= 0}
        className={cn(
          "w-full rounded-lg py-2.5 text-xs font-bold tracking-wide uppercase transition-all disabled:opacity-40 disabled:cursor-not-allowed",
          side === "buy"
            ? "bg-emerald-500 hover:bg-emerald-400 text-[#04140e]"
            : "bg-rose-500 hover:bg-rose-400 text-white"
        )}
      >
        {orderType === "limit" ? `Place Limit ${side}` : `Paper ${side} ${symbolInfo.display}`}
      </button>

      <div className="flex items-center justify-center gap-1.5 text-[10px] text-[#64748b]">
        <ShieldCheck className="h-3 w-3 text-sky-400" />
        <span>Simulated paper trade — no real funds used</span>
      </div>
    </form>
  );
}
