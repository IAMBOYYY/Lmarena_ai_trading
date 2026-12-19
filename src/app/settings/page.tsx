"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { useApp } from "@/lib/store";
import type { AiProviderId, ApiKeysConfig, EnvStatus, MarketProviderId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/Badge";

interface ProviderSpec {
  id:
    | "binance"
    | "coingecko"
    | "finnhub"
    | "alphavantage"
    | "twelvedata"
    | "alpaca"
    | "gemini"
    | "groq"
    | "openrouter"
    | "openai";
  group: "market" | "broker" | "ai";
  name: string;
  tier: string;
  description: string;
  signupUrl?: string;
  keyField?: keyof ApiKeysConfig;
  secretField?: keyof ApiKeysConfig;
  baseUrlField?: keyof ApiKeysConfig;
  envVar?: string;
  secretEnvVar?: string;
  envStatusKey?: keyof Omit<EnvStatus, "runtime">;
  noKeyNeeded?: boolean;
}

const PROVIDERS: ProviderSpec[] = [
  // Market Data
  {
    id: "binance",
    group: "market",
    name: "Binance Public Market Data",
    tier: "FREE · NO KEY",
    description: "Real-time crypto candlesticks, 24h tickers, and order book depth via data-api.binance.vision (Vercel US-friendly).",
    noKeyNeeded: true,
  },
  {
    id: "twelvedata",
    group: "market",
    name: "Twelve Data",
    tier: "FREE KEY",
    description: "Best free source for intraday stocks, forex, and crypto OHLCV candlesticks (800 req/day free tier).",
    signupUrl: "https://twelvedata.com/register",
    keyField: "twelveDataApiKey",
    envVar: "TWELVE_DATA_API_KEY",
    envStatusKey: "twelveData",
  },
  {
    id: "finnhub",
    group: "market",
    name: "Finnhub",
    tier: "FREE KEY",
    description: "Fast real-time US stock quotes, company data, and market feeds (60 calls/min free).",
    signupUrl: "https://finnhub.io/register",
    keyField: "finnhubApiKey",
    envVar: "FINNHUB_API_KEY",
    envStatusKey: "finnhub",
  },
  {
    id: "alphavantage",
    group: "market",
    name: "Alpha Vantage",
    tier: "FREE KEY",
    description: "Stocks, forex, and digital currency daily & intraday candles with generous historical coverage.",
    signupUrl: "https://www.alphavantage.co/support/#api-key",
    keyField: "alphaVantageApiKey",
    envVar: "ALPHA_VANTAGE_API_KEY",
    envStatusKey: "alphaVantage",
  },
  {
    id: "coingecko",
    group: "market",
    name: "CoinGecko Demo",
    tier: "OPTIONAL FREE",
    description: "Fallback crypto OHLC feed. Works without a key or with a free Demo API key for higher limits.",
    signupUrl: "https://www.coingecko.com/en/api/pricing",
    keyField: "coingeckoApiKey",
    envVar: "COINGECKO_API_KEY",
    envStatusKey: "coingecko",
  },
  // Broker
  {
    id: "alpaca",
    group: "broker",
    name: "Alpaca Paper Trading",
    tier: "FREE PAPER",
    description: "Connect your free Alpaca paper brokerage account for syncing real paper equity & preparing Phase 2 bot execution.",
    signupUrl: "https://app.alpaca.markets/signup",
    keyField: "alpacaApiKey",
    secretField: "alpacaApiSecret",
    baseUrlField: "alpacaBaseUrl",
    envVar: "ALPACA_API_KEY",
    secretEnvVar: "ALPACA_API_SECRET",
    envStatusKey: "alpaca",
  },
  // AI Providers
  {
    id: "gemini",
    group: "ai",
    name: "Google Gemini (AI Studio)",
    tier: "FREE TIER",
    description: "Powers AI chart commentary using Gemini 2.0 Flash with Google AI Studio's free quota.",
    signupUrl: "https://aistudio.google.com/apikey",
    keyField: "geminiApiKey",
    envVar: "GEMINI_API_KEY",
    envStatusKey: "gemini",
  },
  {
    id: "groq",
    group: "ai",
    name: "Groq Cloud (Llama 3.3)",
    tier: "FREE TIER",
    description: "Ultra-fast inference for trading signals & strategy summaries using Llama 3.3 70B.",
    signupUrl: "https://console.groq.com/keys",
    keyField: "groqApiKey",
    envVar: "GROQ_API_KEY",
    envStatusKey: "groq",
  },
  {
    id: "openrouter",
    group: "ai",
    name: "OpenRouter (Free Models)",
    tier: "FREE MODELS",
    description: "Access free open-source LLM models for AI technical analysis via one API key.",
    signupUrl: "https://openrouter.ai/keys",
    keyField: "openrouterApiKey",
    envVar: "OPENROUTER_API_KEY",
    envStatusKey: "openrouter",
  },
  {
    id: "openai",
    group: "ai",
    name: "OpenAI (gpt-4o-mini)",
    tier: "OPTIONAL",
    description: "Optional paid OpenAI key if you prefer GPT-4o-mini for AI trade commentary.",
    signupUrl: "https://platform.openai.com/api-keys",
    keyField: "openaiApiKey",
    envVar: "OPENAI_API_KEY",
    envStatusKey: "openai",
  },
];

interface TestResult {
  loading: boolean;
  ok?: boolean;
  message?: string;
  latencyMs?: number;
}

export default function SettingsPage() {
  const {
    settings,
    updateSettings,
    updateApiKey,
    clearApiKeys,
    envStatus,
    refreshEnvStatus,
    refreshQuotes,
    pushToast,
  } = useApp();

  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [tests, setTests] = useState<Record<string, TestResult>>({});
  const [copiedEnv, setCopiedEnv] = useState(false);

  const toggleReveal = (id: string) =>
    setRevealed((prev) => ({ ...prev, [id]: !prev[id] }));

  const runTest = async (spec: ProviderSpec) => {
    setTests((prev) => ({ ...prev, [spec.id]: { loading: true } }));
    try {
      const res = await fetch("/api/keys/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: spec.id,
          key: spec.keyField ? settings.apiKeys[spec.keyField] : undefined,
          secret: spec.secretField ? settings.apiKeys[spec.secretField] : undefined,
          baseUrl: spec.baseUrlField ? settings.apiKeys[spec.baseUrlField] : undefined,
        }),
      });
      const data = (await res.json()) as { ok: boolean; message: string; latencyMs?: number };
      setTests((prev) => ({
        ...prev,
        [spec.id]: {
          loading: false,
          ok: data.ok,
          message: data.message,
          latencyMs: data.latencyMs,
        },
      }));
      if (data.ok) {
        pushToast(`${spec.name}: connected!`, "success");
        refreshQuotes();
      }
    } catch {
      setTests((prev) => ({
        ...prev,
        [spec.id]: { loading: false, ok: false, message: "Network request failed." },
      }));
    }
  };

  const buildEnvTemplate = () => {
    const k = settings.apiKeys;
    return [
      "# ApexTrade AI — Environment Variables for Vercel / .env.local",
      `ALPHA_VANTAGE_API_KEY=${k.alphaVantageApiKey || ""}`,
      `FINNHUB_API_KEY=${k.finnhubApiKey || ""}`,
      `TWELVE_DATA_API_KEY=${k.twelveDataApiKey || ""}`,
      `COINGECKO_API_KEY=${k.coingeckoApiKey || ""}`,
      `ALPACA_API_KEY=${k.alpacaApiKey || ""}`,
      `ALPACA_API_SECRET=${k.alpacaApiSecret || ""}`,
      `ALPACA_BASE_URL=${k.alpacaBaseUrl || "https://paper-api.alpaca.markets"}`,
      `GEMINI_API_KEY=${k.geminiApiKey || ""}`,
      `GROQ_API_KEY=${k.groqApiKey || ""}`,
      `OPENROUTER_API_KEY=${k.openrouterApiKey || ""}`,
      `OPENAI_API_KEY=${k.openaiApiKey || ""}`,
    ].join("\n");
  };

  const copyEnvTemplate = async () => {
    try {
      await navigator.clipboard.writeText(buildEnvTemplate());
      setCopiedEnv(true);
      pushToast("Copied Vercel .env template to clipboard!", "success");
      setTimeout(() => setCopiedEnv(false), 2500);
    } catch {
      pushToast("Clipboard blocked — use Download .env.local instead.", "error");
    }
  };

  const downloadEnvFile = () => {
    const blob = new Blob([buildEnvTemplate() + "\n"], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = ".env.local";
    a.click();
    URL.revokeObjectURL(url);
    pushToast("Downloaded .env.local", "success");
  };

  const copyVarName = async (name: string) => {
    try {
      await navigator.clipboard.writeText(name);
      pushToast(`Copied ${name}`, "info");
    } catch {
      // ignore
    }
  };

  const renderGroup = (group: ProviderSpec["group"], title: string, subtitle: string) => {
    const items = PROVIDERS.filter((p) => p.group === group);
    return (
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-bold text-white">{title}</h2>
          <p className="text-xs text-[#78869e]">{subtitle}</p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {items.map((spec) => {
            const browserVal = spec.keyField ? settings.apiKeys[spec.keyField] : "";
            const hasBrowser = Boolean(browserVal?.trim());
            const hasEnv = spec.envStatusKey ? Boolean(envStatus?.[spec.envStatusKey]) : false;
            const test = tests[spec.id];

            return (
              <div
                key={spec.id}
                className="rounded-xl border border-[#1d2533] bg-[#0b0f16] p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xs font-bold text-white">{spec.name}</h3>
                        <Badge tone={spec.noKeyNeeded ? "bull" : "accent"}>{spec.tier}</Badge>
                      </div>
                      <p className="text-[11px] text-[#8b98ae] leading-relaxed">{spec.description}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {spec.noKeyNeeded ? (
                        <Badge tone="bull" dot>Ready</Badge>
                      ) : hasBrowser ? (
                        <Badge tone="accent" dot>Browser Key</Badge>
                      ) : hasEnv ? (
                        <Badge tone="bull" dot>Vercel Env</Badge>
                      ) : (
                        <Badge tone="neutral">Not Set</Badge>
                      )}
                    </div>
                  </div>

                  {spec.keyField && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <div className="relative flex-1">
                          <input
                            type={revealed[spec.id] ? "text" : "password"}
                            value={browserVal}
                            onChange={(e) => updateApiKey(spec.keyField!, e.target.value)}
                            placeholder={
                              hasEnv
                                ? "Using Vercel Env Var (enter here to override)"
                                : `Paste ${spec.envVar} here...`
                            }
                            autoComplete="off"
                            spellCheck={false}
                            className="w-full rounded-lg border border-[#1d2533] bg-[#080c12] pl-3 pr-9 py-2 text-xs font-mono text-white placeholder:text-[#556175] focus:outline-none focus:border-sky-500/50"
                          />
                          <button
                            type="button"
                            onClick={() => toggleReveal(spec.id)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-white"
                            aria-label="Toggle visibility"
                          >
                            {revealed[spec.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>

                      {spec.secretField && (
                        <input
                          type={revealed[spec.id] ? "text" : "password"}
                          value={settings.apiKeys[spec.secretField]}
                          onChange={(e) => updateApiKey(spec.secretField!, e.target.value)}
                          placeholder={`Paste ${spec.secretEnvVar} here...`}
                          autoComplete="off"
                          spellCheck={false}
                          className="w-full rounded-lg border border-[#1d2533] bg-[#080c12] px-3 py-2 text-xs font-mono text-white placeholder:text-[#556175] focus:outline-none focus:border-sky-500/50"
                        />
                      )}

                      {spec.baseUrlField && (
                        <input
                          type="text"
                          value={settings.apiKeys[spec.baseUrlField]}
                          onChange={(e) => updateApiKey(spec.baseUrlField!, e.target.value)}
                          placeholder="https://paper-api.alpaca.markets"
                          className="w-full rounded-lg border border-[#1d2533] bg-[#080c12] px-3 py-1.5 text-[11px] font-mono text-slate-300 focus:outline-none focus:border-sky-500/50"
                        />
                      )}
                    </div>
                  )}

                  {test && !test.loading && test.message && (
                    <div
                      className={cn(
                        "flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px]",
                        test.ok
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-200"
                      )}
                    >
                      {test.ok ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 shrink-0 text-amber-400 mt-0.5" />
                      )}
                      <span className="leading-snug">
                        {test.message}
                        {test.latencyMs !== undefined && (
                          <span className="ml-1.5 font-mono text-[10px] opacity-75">({test.latencyMs}ms)</span>
                        )}
                      </span>
                    </div>
                  )}
                </div>

                {/* Footer Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#141a25]">
                  <div className="flex items-center gap-3">
                    {spec.signupUrl && (
                      <a
                        href={spec.signupUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:underline"
                      >
                        Get free key <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {spec.envVar && (
                      <button
                        type="button"
                        onClick={() => copyVarName(spec.envVar!)}
                        className="inline-flex items-center gap-1 rounded bg-[#121926] border border-[#1f293b] px-1.5 py-0.5 text-[10px] font-mono text-[#94a3b8] hover:text-white"
                        title="Copy Vercel environment variable name"
                      >
                        <Copy className="h-2.5 w-2.5" />
                        {spec.envVar}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => runTest(spec)}
                    disabled={test?.loading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#243044] bg-[#121926] hover:border-sky-500/40 hover:text-sky-300 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition-colors disabled:opacity-50"
                  >
                    {test?.loading ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <PlugZap className="h-3 w-3" />
                    )}
                    Test Connection
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-sky-400" />
            API Keys &amp; Settings
          </h1>
          <p className="text-xs text-[#8b98ae] mt-1 max-w-2xl">
            Add free API keys right here in your browser for instant testing. When you deploy to Vercel later,
            export them to Vercel Environment Variables — every API route automatically falls back to{" "}
            <code className="font-mono text-sky-300">process.env</code> with zero code changes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => refreshEnvStatus()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#243044] bg-[#111824] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/40"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Check Vercel Env
          </button>
          <button
            onClick={copyEnvTemplate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
          >
            {copiedEnv ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            Copy .env for Vercel
          </button>
          <button
            onClick={downloadEnvFile}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#243044] bg-[#111824] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/40"
          >
            <Download className="h-3.5 w-3.5" />
            .env.local
          </button>
        </div>
      </div>

      {/* Security & Vercel Migration Callout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 rounded-xl border border-emerald-500/25 bg-emerald-500/6 p-4 flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <div className="font-bold text-emerald-200">How Browser Keys vs. Vercel Env Vars Work</div>
            <p className="text-emerald-100/80 leading-relaxed">
              Keys entered here save strictly in your browser&apos;s <code className="font-mono">localStorage</code> (never committed to Git).
              Each request forwards them in private headers to your own Next.js server routes, which check your browser override first and fall back to
              Vercel&apos;s <code className="font-mono">process.env</code>. Once moved to Vercel, simply click &ldquo;Clear Browser Keys&rdquo;.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#1d2533] bg-[#0b0f16] p-4 flex flex-col justify-between gap-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#8b98ae]">Runtime Environment</span>
            <Badge tone={envStatus?.runtime?.includes("Vercel") ? "bull" : "accent"}>
              {envStatus?.runtime || "Checking..."}
            </Badge>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#161e2b]">
            <span className="text-[#78869e]">Clear local browser keys</span>
            <button
              onClick={clearApiKeys}
              className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3 w-3" /> Clear Keys
            </button>
          </div>
        </div>
      </div>

      {/* Trading & Provider Preferences */}
      <div className="rounded-xl border border-[#1d2533] bg-[#0b0f16] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#8b98ae]">
            Market Data Provider
          </label>
          <select
            value={settings.preferredMarketProvider}
            onChange={(e) => updateSettings({ preferredMarketProvider: e.target.value as MarketProviderId })}
            className="w-full rounded-lg border border-[#1d2533] bg-[#080c12] px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500/50"
          >
            <option value="auto">Auto (Best Live → Demo fallback)</option>
            <option value="binance">Binance Public (Crypto, No Key)</option>
            <option value="twelvedata">Twelve Data (Stocks / Forex / Crypto)</option>
            <option value="finnhub">Finnhub (Stocks)</option>
            <option value="alphavantage">Alpha Vantage</option>
            <option value="coingecko">CoinGecko</option>
            <option value="demo">Demo Simulation Only</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#8b98ae]">
            AI Signal Provider
          </label>
          <select
            value={settings.preferredAiProvider}
            onChange={(e) => updateSettings({ preferredAiProvider: e.target.value as AiProviderId })}
            className="w-full rounded-lg border border-[#1d2533] bg-[#080c12] px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500/50"
          >
            <option value="builtin">Built-in Quant Engine (Free, No Key)</option>
            <option value="gemini">Google Gemini (Free Tier)</option>
            <option value="groq">Groq — Llama 3.3 (Free Tier)</option>
            <option value="openrouter">OpenRouter (Free Models)</option>
            <option value="openai">OpenAI (gpt-4o-mini)</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#8b98ae]">
            Chart Auto-Refresh
          </label>
          <select
            value={settings.defaultRefreshMs}
            onChange={(e) => updateSettings({ defaultRefreshMs: Number(e.target.value) })}
            className="w-full rounded-lg border border-[#1d2533] bg-[#080c12] px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500/50"
          >
            <option value={8000}>Every 8 seconds</option>
            <option value={15000}>Every 15 seconds</option>
            <option value={30000}>Every 30 seconds</option>
            <option value={0}>Manual refresh only</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#8b98ae]">
            Paper Trading Fee (bps)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            value={settings.feeRateBps}
            onChange={(e) => updateSettings({ feeRateBps: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
            className="w-full rounded-lg border border-[#1d2533] bg-[#080c12] px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-500/50"
          />
          <p className="text-[10px] text-[#64748b]">{(settings.feeRateBps / 100).toFixed(2)}% per simulated fill</p>
        </div>
      </div>

      {/* Provider Groups */}
      {renderGroup(
        "market",
        "Market Data Providers",
        "Crypto works live out-of-the-box via Binance Public. Add a free Twelve Data, Finnhub, or Alpha Vantage key for live stocks & forex."
      )}
      {renderGroup(
        "ai",
        "AI Analysis Providers",
        "Built-in quantitative scoring works with zero keys. Connect a free LLM key to generate natural-language chart breakdowns."
      )}
      {renderGroup(
        "broker",
        "Paper Broker Connection (Optional)",
        "The built-in $100K paper engine works immediately. Optionally test & link an Alpaca Paper Trading account for Phase 2."
      )}
    </div>
  );
}
