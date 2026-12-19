"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertCircle,
  CandlestickChart,
  CheckCircle2,
  Code2,
  Globe2,
  Info,
  MessageSquareText,
  Settings,
  Wallet,
  X,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "./Badge";

const NAV_ITEMS = [
  { href: "/", label: "Trade", icon: CandlestickChart },
  { href: "/markets", label: "Markets", icon: Globe2 },
  { href: "/bot", label: "AI Chat", icon: MessageSquareText },
  { href: "/strategies", label: "C++ Lab", icon: Code2 },
  { href: "/portfolio", label: "Portfolio", icon: Wallet },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { equitySummary, quotesLiveCount, toasts, dismissToast } = useApp();
  const totalPnl = equitySummary.equity - 100_000;
  const pnlPct = (totalPnl / 100_000) * 100;

  return (
    <div className="flex min-h-screen bg-[#070a0f] text-[#eaf0f8]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-[68px] xl:w-[192px] shrink-0 flex-col border-r border-[#1a2230] bg-[#0a0e15] sticky top-0 h-screen z-30">
        <Link
          href="/"
          className="flex items-center gap-2.5 h-15 px-4 border-b border-[#1a2230] hover:bg-[#0f1520] transition-colors"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-emerald-400 text-[#031018]">
            <Activity className="h-4 w-4 stroke-[2.5]" />
          </div>
          <div className="hidden xl:flex flex-col leading-none">
            <span className="text-[13px] font-bold tracking-tight text-white">ApexTrade</span>
            <span className="text-[9px] font-semibold tracking-[0.14em] text-sky-400 uppercase mt-0.5">
              AI Terminal
            </span>
          </div>
        </Link>

        <nav className="flex-1 flex flex-col gap-1 p-2.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors",
                  active
                    ? "bg-sky-500/12 text-white border border-sky-500/25"
                    : "text-[#8492a6] border border-transparent hover:text-slate-100 hover:bg-[#101723]"
                )}
              >
                <Icon className={cn("h-4 w-4 shrink-0", active && "text-sky-400")} />
                <span className="hidden xl:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden xl:flex flex-col gap-1.5 p-3.5 m-2.5 rounded-xl border border-[#1a2230] bg-[#0d131d]">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6e7d94]">
              Environment
            </span>
            <Badge tone={quotesLiveCount > 0 ? "bull" : "amber"} dot>
              {quotesLiveCount > 0 ? "Live" : "Demo"}
            </Badge>
          </div>
          <p className="text-[11px] text-[#75849a] leading-relaxed">
            Paper mode active. Safe to test strategies &amp; keys.
          </p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 lg:pb-0">
        {/* Calm, Clean Top Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[#1a2230] bg-[#0a0e15]/90 backdrop-blur-md px-4 sm:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="flex lg:hidden items-center gap-2 shrink-0">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-sky-400 to-emerald-400 text-[#031018]">
                <Activity className="h-3.5 w-3.5 stroke-[2.5]" />
              </div>
              <span className="text-sm font-bold text-white">ApexTrade</span>
            </Link>
            <span className="hidden sm:inline text-xs font-medium text-[#8492a6]">
              {NAV_ITEMS.find((n) => (n.href === "/" ? pathname === "/" : pathname.startsWith(n.href)))?.label ?? "Workspace"}
            </span>
            <Badge tone={quotesLiveCount > 0 ? "bull" : "amber"} dot>
              {quotesLiveCount > 0 ? `${quotesLiveCount} Live` : "Demo Feed"}
            </Badge>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/portfolio"
              className="hidden sm:flex items-center gap-2 rounded-lg border border-[#1a2230] bg-[#0e141f] px-3 py-1.5 hover:border-[#2a384e] transition-colors"
            >
              <span className="text-[10px] uppercase tracking-wider text-[#6e7d94]">Equity</span>
              <span className="text-xs font-mono font-semibold tabular-nums text-white">
                {formatCurrency(equitySummary.equity)}
              </span>
              <span
                className={cn(
                  "text-[11px] font-mono font-semibold",
                  totalPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                )}
              >
                {totalPnl >= 0 ? "+" : ""}
                {pnlPct.toFixed(2)}%
              </span>
            </Link>
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#222e42] bg-[#111826] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/40 hover:text-sky-300 transition-colors"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keys</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 min-w-0">{children}</main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 grid grid-cols-6 border-t border-[#1a2230] bg-[#0a0e15]/95 backdrop-blur-md">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-1 py-2 text-[9px] font-medium transition-colors",
                active ? "text-sky-400" : "text-[#8492a6]"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={cn(
                "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur-md",
                t.tone === "success"
                  ? "border-emerald-500/35 bg-[#091814]/95 text-emerald-100"
                  : t.tone === "error"
                  ? "border-rose-500/35 bg-[#1b0b10]/95 text-rose-100"
                  : "border-sky-500/35 bg-[#09131f]/95 text-sky-100"
              )}
            >
              {t.tone === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
              ) : t.tone === "error" ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
              ) : (
                <Info className="h-4 w-4 shrink-0 text-sky-400 mt-0.5" />
              )}
              <span className="flex-1 leading-relaxed">{t.title}</span>
              <button
                onClick={() => dismissToast(t.id)}
                className="opacity-60 hover:opacity-100"
                aria-label="Dismiss"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
