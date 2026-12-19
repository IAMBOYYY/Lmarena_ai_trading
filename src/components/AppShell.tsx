"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bot,
  CandlestickChart,
  CheckCircle2,
  Globe2,
  Info,
  KeyRound,
  Settings,
  Wallet,
  X,
  AlertCircle,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "./Badge";

const NAV_ITEMS = [
  { href: "/", label: "Trade", icon: CandlestickChart },
  { href: "/markets", label: "Markets", icon: Globe2 },
  { href: "/bot", label: "AI Bot", icon: Bot },
  { href: "/portfolio", label: "Portfolio", icon: Wallet },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { equitySummary, quotesLiveCount, configuredKeyCount, toasts, dismissToast, envStatus } = useApp();
  const totalPnl = equitySummary.equity - 100_000;
  const pnlPct = (totalPnl / 100_000) * 100;

  return (
    <div className="flex min-h-screen bg-[#080b10] text-[#e6edf7]">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex w-[72px] xl:w-[196px] shrink-0 flex-col border-r border-[#1d2533] bg-[#0b0f16] sticky top-0 h-screen z-30">
        <Link
          href="/"
          className="flex items-center gap-2.5 h-14 px-4 border-b border-[#1d2533] hover:bg-[#101621] transition-colors"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-emerald-400 text-[#041019] shadow-sm shadow-sky-500/20">
            <Activity className="h-4.5 w-4.5 stroke-[2.5]" />
          </div>
          <div className="hidden xl:flex flex-col leading-tight min-w-0">
            <span className="text-sm font-bold tracking-tight text-white">ApexTrade</span>
            <span className="text-[10px] font-medium tracking-wider text-sky-400 uppercase">AI Terminal</span>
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
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                  active
                    ? "bg-sky-500/12 text-sky-300 border border-sky-500/25 shadow-sm"
                    : "text-[#8b98ae] border border-transparent hover:text-white hover:bg-[#121824]"
                )}
              >
                <Icon className={cn("h-4.5 w-4.5 shrink-0", active && "text-sky-400")} />
                <span className="hidden xl:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden xl:block p-3 m-2.5 rounded-lg border border-[#1d2533] bg-[#0e141e]">
          <div className="flex items-center justify-between text-[11px] text-[#8b98ae]">
            <span>Paper Mode</span>
            <Badge tone="accent">Phase 1</Badge>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#718096]">
            {envStatus?.runtime ? `${envStatus.runtime}` : "Vercel-ready"}. Keys stay local or in env vars.
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 lg:pb-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[#1d2533] bg-[#0b0f16]/90 backdrop-blur-md px-3 sm:px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href="/" className="flex lg:hidden items-center gap-2 shrink-0">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-sky-400 to-emerald-400 text-[#041019]">
                <Activity className="h-4 w-4 stroke-[2.5]" />
              </div>
              <span className="text-sm font-bold tracking-tight text-white">ApexTrade</span>
            </Link>
            <Badge tone={quotesLiveCount > 0 ? "bull" : "amber"} dot>
              {quotesLiveCount > 0 ? `${quotesLiveCount} Live Feeds` : "Demo Feed"}
            </Badge>
            <span className="hidden sm:inline-block text-xs text-[#64748b]">•</span>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#8b98ae] truncate">
              <KeyRound className="h-3.5 w-3.5 text-sky-400 shrink-0" />
              {configuredKeyCount > 0 ? `${configuredKeyCount} API key${configuredKeyCount > 1 ? "s" : ""} connected` : "No paid keys required"}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              href="/portfolio"
              className="hidden sm:flex items-center gap-2.5 rounded-lg border border-[#1d2533] bg-[#0e141e] px-3 py-1.5 hover:border-[#2a3447] transition-colors"
            >
              <div className="text-right leading-tight">
                <div className="text-[10px] uppercase tracking-wider text-[#8b98ae]">Paper Equity</div>
                <div className="text-xs font-mono font-semibold tabular-nums text-white">
                  {formatCurrency(equitySummary.equity)}
                  <span
                    className={cn(
                      "ml-1.5 text-[11px]",
                      totalPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                    )}
                  >
                    {totalPnl >= 0 ? "+" : ""}
                    {pnlPct.toFixed(2)}%
                  </span>
                </div>
              </div>
            </Link>
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#243044] bg-[#121926] px-2.5 py-1.5 text-xs font-medium text-[#e6edf7] hover:border-sky-500/40 hover:text-sky-300 transition-colors"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">API Keys</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 min-w-0">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-[#1d2533] bg-[#0b0f16]/95 backdrop-blur-md">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-1 py-2 text-[10px] font-medium transition-colors",
                active ? "text-sky-400" : "text-[#8b98ae]"
              )}
            >
              <Icon className="h-4.5 w-4.5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={cn(
                "flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-md",
                t.tone === "success"
                  ? "border-emerald-500/35 bg-[#0a1915]/95 text-emerald-200"
                  : t.tone === "error"
                  ? "border-rose-500/35 bg-[#1b0c10]/95 text-rose-200"
                  : "border-sky-500/35 bg-[#0a1420]/95 text-sky-100"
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
                className="text-current opacity-60 hover:opacity-100"
                aria-label="Dismiss notification"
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
