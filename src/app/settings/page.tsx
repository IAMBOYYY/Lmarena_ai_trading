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
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { useApp } from "@/lib/store";
import type {
  AiProviderId,
  ApiKeysConfig,
  EnvStatus,
  MarketProviderId,
  SelectedModelsConfig,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/Badge";

interface ProviderSpec {
  id:
    | "binance"
    | "coingecko"
    | "finnhub"
    | "alphavantage"
    | "twelvedata"
    | "cryptocompare"
    | "newsapi"
    | "gnews"
    | "alpaca"
    | "gemini"
    | "groq"
    | "openrouter"
    | "openai";
  group: "market" | "news" | "ai" | "broker";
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
  modelField?: keyof SelectedModelsConfig;
  noKeyNeeded?: boolean;
}

const PROVIDERS: ProviderSpec[] = [
  // Market Data (Multi-Chart!)
  {
    id: "binance",
    group: "market",
    name: "Binance Public Market Data",
    tier: "FREE · NO KEY",
    description: "Real-time crypto candlesticks, 24h tickers, and free Order Flow (aggTrades CVD & depth).",
    noKeyNeeded: true,
  },
  {
    id: "twelvedata",
    group: "market",
    name: "Twelve Data",
    tier: "FREE KEY",
    description: "Stocks, forex, and crypto intraday candlesticks. Combines with Binance in Multi-Chart Consensus mode.",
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
    description: "Fast real-time US stock quotes, company news, and candles (60 calls/min free).",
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
    description: "Stocks, forex, and crypto OHLCV feeds to cross-verify prices across multiple charts.",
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
    description: "Secondary crypto OHLC source for multi-chart consensus checking.",
    signupUrl: "https://www.coingecko.com/en/api/pricing",
    keyField: "coingeckoApiKey",
    envVar: "COINGECKO_API_KEY",
    envStatusKey: "coingecko",
  },
  // Free News & Open-Source Intel
  {
    id: "cryptocompare",
    group: "news",
    name: "CryptoCompare News",
    tier: "FREE · OPTIONAL KEY",
    description: "Live crypto news wire. Works with zero key (optional free key boosts limits). CoinDesk & Yahoo RSS are always free!",
    signupUrl: "https://min-api.cryptocompare.com/",
    keyField: "cryptocompareApiKey",
    envVar: "CRYPTOCOMPARE_API_KEY",
    envStatusKey: "cryptocompare",
  },
  {
    id: "newsapi",
    group: "news",
    name: "NewsAPI.org",
    tier: "FREE KEY",
    description: "Global market & stock headlines fed straight into the AI War Room and News C++ strategy.",
    signupUrl: "https://newsapi.org/register",
    keyField: "newsApiKey",
    envVar: "NEWS_API_KEY",
    envStatusKey: "newsApi",
  },
  {
    id: "gnews",
    group: "news",
    name: "GNews.io",
    tier: "FREE KEY",
    description: "Fast open-source financial news API (free tier available) for sentiment scoring.",
    signupUrl: "https://gnews.io/",
    keyField: "gnewsApiKey",
    envVar: "GNEWS_API_KEY",
    envStatusKey: "gnews",
  },
  // AI Providers (with Live Model Fetching!)
  {
    id: "gemini",
    group: "ai",
    name: "Google Gemini",
    tier: "FREE TIER",
    description: "Enter key to fetch all live Gemini models & pick manually. Participates in AI Debate mode.",
    signupUrl: "https://aistudio.google.com/apikey",
    keyField: "geminiApiKey",
    envVar: "GEMINI_API_KEY",
    envStatusKey: "gemini",
    modelField: "gemini",
  },
  {
    id: "groq",
    group: "ai",
    name: "Groq Cloud",
    tier: "FREE TIER",
    description: "Ultra-fast Llama / Mixtral inference for real-time market analysis and AI-to-AI debates.",
    signupUrl: "https://console.groq.com/keys",
    keyField: "groqApiKey",
    envVar: "GROQ_API_KEY",
    envStatusKey: "groq",
    modelField: "groq",
  },
  {
    id: "openrouter",
    group: "ai",
    name: "OpenRouter",
    tier: "FREE MODELS",
    description: "Single key giving access to dozens of free `:free` models (Llama, DeepSeek R1, Qwen, Gemini).",
    signupUrl: "https://openrouter.ai/keys",
    keyField: "openrouterApiKey",
    envVar: "OPENROUTER_API_KEY",
    envStatusKey: "openrouter",
    modelField: "openrouter",
  },
  {
    id: "openai",
    group: "ai",
    name: "OpenAI",
    tier: "OPTIONAL",
    description: "Optional OpenAI key (GPT-4o / GPT-4o-mini / o3-mini) for multi-AI desk comparisons.",
    signupUrl: "https://platform.openai.com/api-keys",
    keyField: "openaiApiKey",
    envVar: "OPENAI_API_KEY",
    envStatusKey: "openai",
    modelField: "openai",
  },
  // Broker
  {
    id: "alpaca",
    group: "broker",
    name: "Alpaca Paper Trading",
    tier: "FREE PAPER",
    description: "Optional free paper brokerage account for live equity checks & Phase 2 auto-routing.",
    signupUrl: "https://app.alpaca.markets/signup",
    keyField: "alpacaApiKey",
    secretField: "alpacaApiSecret",
    baseUrlField: "alpacaBaseUrl",
    envVar: "ALPACA_API_KEY",
    secretEnvVar: "ALPACA_API_SECRET",
    envStatusKey: "alpaca",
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
    updateSelectedModel,
    clearApiKeys,
    envStatus,
    refreshEnvStatus,
    refreshQuotes,
    pushToast,
    keyHeaders,
  } = useApp();

  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [tests, setTests] = useState<Record<string, TestResult>>({});
  const [modelsByProvider, setModelsByProvider] = useState<Record<string, { id: string; label: string }[]>>({});
  const [fetchingModel, setFetchingModel] = useState<string | null>(null);
  const [copiedEnv, setCopiedEnv] = useState(false);

  const toggleReveal = (id: string) => setRevealed((p) => ({ ...p, [id]: !p[id] }));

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
        [spec.id]: { loading: false, ok: data.ok, message: data.message, latencyMs: data.latencyMs },
      }));
      if (data.ok) {
        pushToast(`${spec.name}: connected!`, "success");
        refreshQuotes();
        if (spec.modelField) fetchModels(spec);
      }
    } catch {
      setTests((prev) => ({
        ...prev,
        [spec.id]: { loading: false, ok: false, message: "Network error." },
      }));
    }
  };

  const fetchModels = async (spec: ProviderSpec) => {
    if (!spec.modelField || !spec.keyField) return;
    setFetchingModel(spec.id);
    try {
      const res = await fetch("/api/ai/models", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...keyHeaders },
        body: JSON.stringify({
          provider: spec.modelField,
          key: settings.apiKeys[spec.keyField],
        }),
      });
      const data = (await res.json()) as {
        models: { id: string; label: string }[];
        message?: string;
        source?: string;
      };
      if (Array.isArray(data.models) && data.models.length > 0) {
        setModelsByProvider((prev) => ({ ...prev, [spec.id]: data.models }));
        pushToast(data.message || `Fetched ${data.models.length} models`, data.source === "live" ? "success" : "info");
      }
    } finally {
      setFetchingModel(null);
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
      `CRYPTOCOMPARE_API_KEY=${k.cryptocompareApiKey || ""}`,
      `NEWS_API_KEY=${k.newsApiKey || ""}`,
      `GNEWS_API_KEY=${k.gnewsApiKey || ""}`,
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
      pushToast("Copied Vercel .env template!", "success");
      setTimeout(() => setCopiedEnv(false), 2500);
    } catch {
      pushToast("Use Download .env.local instead.", "error");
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
  };

  const renderGroup = (group: ProviderSpec["group"], title: string, subtitle: string) => {
    const items = PROVIDERS.filter((p) => p.group === group);
    return (
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-bold text-white">{title}</h2>
          <p className="text-xs text-[#8492a6]">{subtitle}</p>
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
          {items.map((spec) => {
            const val = spec.keyField ? settings.apiKeys[spec.keyField] : "";
            const hasBrowser = Boolean(val?.trim());
            const hasEnv = spec.envStatusKey ? Boolean(envStatus?.[spec.envStatusKey]) : false;
            const test = tests[spec.id];
            const models = modelsByProvider[spec.id] ?? [];

            return (
              <div
                key={spec.id}
                className="rounded-xl border border-[#1a2230] bg-[#0b0f16] p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xs font-bold text-white">{spec.name}</h3>
                        <Badge tone={spec.noKeyNeeded ? "bull" : "accent"}>{spec.tier}</Badge>
                      </div>
                      <p className="text-[11px] text-[#8492a6] leading-relaxed mt-1">{spec.description}</p>
                    </div>
                    {spec.noKeyNeeded ? (
                      <Badge tone="bull" dot>Ready</Badge>
                    ) : hasBrowser ? (
                      <Badge tone="accent" dot>Browser</Badge>
                    ) : hasEnv ? (
                      <Badge tone="bull" dot>Vercel Env</Badge>
                    ) : (
                      <Badge tone="neutral">Not Set</Badge>
                    )}
                  </div>

                  {spec.keyField && (
                    <div className="space-y-2">
                      <div className="relative">
                        <input
                          type={revealed[spec.id] ? "text" : "password"}
                          value={val}
                          onChange={(e) => updateApiKey(spec.keyField!, e.target.value)}
                          placeholder={hasEnv ? "Using Vercel Env (type to override)" : `Paste ${spec.envVar}...`}
                          autoComplete="off"
                          spellCheck={false}
                          className="w-full rounded-lg border border-[#1a2230] bg-[#080c12] pl-3 pr-9 py-2 text-xs font-mono text-white placeholder:text-[#556175] focus:outline-none focus:border-sky-500/50"
                        />
                        <button
                          type="button"
                          onClick={() => toggleReveal(spec.id)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-white"
                          aria-label="Toggle reveal"
                        >
                          {revealed[spec.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>

                      {spec.secretField && (
                        <input
                          type={revealed[spec.id] ? "text" : "password"}
                          value={settings.apiKeys[spec.secretField]}
                          onChange={(e) => updateApiKey(spec.secretField!, e.target.value)}
                          placeholder={`Paste ${spec.secretEnvVar}...`}
                          className="w-full rounded-lg border border-[#1a2230] bg-[#080c12] px-3 py-2 text-xs font-mono text-white placeholder:text-[#556175] focus:outline-none focus:border-sky-500/50"
                        />
                      )}

                      {spec.baseUrlField && (
                        <input
                          type="text"
                          value={settings.apiKeys[spec.baseUrlField]}
                          onChange={(e) => updateApiKey(spec.baseUrlField!, e.target.value)}
                          placeholder="https://paper-api.alpaca.markets"
                          className="w-full rounded-lg border border-[#1a2230] bg-[#080c12] px-3 py-1.5 text-[11px] font-mono text-slate-300"
                        />
                      )}

                      {/* Live Model Selector for AI providers */}
                      {spec.modelField && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <div className="flex-1 min-w-[180px]">
                            <label className="text-[10px] text-[#6e7d94] block mb-1">Selected Model</label>
                            {models.length > 0 ? (
                              <select
                                value={settings.selectedModels[spec.modelField]}
                                onChange={(e) => updateSelectedModel(spec.modelField!, e.target.value)}
                                className="w-full rounded-lg border border-[#1a2230] bg-[#080c12] px-2.5 py-1.5 text-[11px] font-mono text-white focus:outline-none focus:border-sky-500/50"
                              >
                                {!models.some((m) => m.id === settings.selectedModels[spec.modelField!]) && (
                                  <option value={settings.selectedModels[spec.modelField!]}>
                                    {settings.selectedModels[spec.modelField!]}
                                  </option>
                                )}
                                {models.map((m) => (
                                  <option key={m.id} value={m.id}>{m.label}</option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                value={settings.selectedModels[spec.modelField]}
                                onChange={(e) => updateSelectedModel(spec.modelField!, e.target.value)}
                                className="w-full rounded-lg border border-[#1a2230] bg-[#080c12] px-2.5 py-1.5 text-[11px] font-mono text-white"
                              />
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => fetchModels(spec)}
                            disabled={fetchingModel === spec.id}
                            className="mt-4 inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/12 hover:bg-sky-500/22 px-2.5 py-1.5 text-[11px] font-semibold text-sky-300 disabled:opacity-40"
                          >
                            {fetchingModel === spec.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Sparkles className="h-3 w-3" />
                            )}
                            Fetch Models
                          </button>
                        </div>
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
                      <span>{test.message} {test.latencyMs !== undefined && `(${test.latencyMs}ms)`}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#141b26]">
                  <div className="flex items-center gap-3">
                    {spec.signupUrl && (
                      <a
                        href={spec.signupUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline"
                      >
                        Get free key <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {spec.envVar && (
                      <span className="rounded bg-[#111826] border border-[#1f293b] px-1.5 py-0.5 text-[10px] font-mono text-[#8492a6]">
                        {spec.envVar}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => runTest(spec)}
                    disabled={test?.loading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#222e42] bg-[#111826] hover:border-sky-500/40 px-2.5 py-1 text-[11px] font-semibold text-slate-200 disabled:opacity-40"
                  >
                    {test?.loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <PlugZap className="h-3 w-3" />}
                    Test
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
    <div className="p-4 sm:p-6 space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-sky-400" />
            API Keys &amp; Settings
          </h1>
          <p className="text-xs text-[#8492a6] mt-1 max-w-2xl">
            Add free keys for multi-chart data, open-source news, and multiple AI providers. Every key saved here works instantly in your browser and migrates straight to Vercel Environment Variables.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => refreshEnvStatus()} className="inline-flex items-center gap-1.5 rounded-lg border border-[#222e42] bg-[#111826] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/40">
            <RefreshCw className="h-3.5 w-3.5" /> Check Vercel Env
          </button>
          <button onClick={copyEnvTemplate} className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25">
            {copiedEnv ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            Copy .env for Vercel
          </button>
          <button onClick={downloadEnvFile} className="inline-flex items-center gap-1.5 rounded-lg border border-[#222e42] bg-[#111826] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/40">
            <Download className="h-3.5 w-3.5" /> .env.local
          </button>
        </div>
      </div>

      {/* Security Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/6 p-4">
        <div className="flex items-start gap-3 text-xs max-w-3xl">
          <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          <p className="text-emerald-100/85 leading-relaxed">
            Keys stored here stay strictly in your browser&apos;s <code className="font-mono">localStorage</code>. API routes check browser headers first and fall back to Vercel&apos;s <code className="font-mono">process.env</code> automatically.
          </p>
        </div>
        <button
          onClick={clearApiKeys}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear Browser Keys
        </button>
      </div>

      {/* Global Defaults */}
      <div className="rounded-xl border border-[#1a2230] bg-[#0b0f16] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#8492a6]">Multi-Chart Mode</label>
          <select
            value={settings.preferredMarketProvider}
            onChange={(e) => updateSettings({ preferredMarketProvider: e.target.value as MarketProviderId })}
            className="w-full rounded-lg border border-[#1a2230] bg-[#080c12] px-3 py-2 text-xs text-white"
          >
            <option value="combined">Combined Best (All Charts)</option>
            <option value="binance">Binance Public</option>
            <option value="twelvedata">Twelve Data</option>
            <option value="finnhub">Finnhub</option>
            <option value="alphavantage">Alpha Vantage</option>
            <option value="coingecko">CoinGecko</option>
            <option value="demo">Demo Simulation Only</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#8492a6]">Default AI Provider</label>
          <select
            value={settings.preferredAiProvider}
            onChange={(e) => updateSettings({ preferredAiProvider: e.target.value as AiProviderId })}
            className="w-full rounded-lg border border-[#1a2230] bg-[#080c12] px-3 py-2 text-xs text-white"
          >
            <option value="builtin">Built-in Quant Engine</option>
            <option value="gemini">Google Gemini</option>
            <option value="groq">Groq Cloud</option>
            <option value="openrouter">OpenRouter</option>
            <option value="openai">OpenAI</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#8492a6]">Auto-Refresh</label>
          <select
            value={settings.defaultRefreshMs}
            onChange={(e) => updateSettings({ defaultRefreshMs: Number(e.target.value) })}
            className="w-full rounded-lg border border-[#1a2230] bg-[#080c12] px-3 py-2 text-xs text-white"
          >
            <option value={8000}>Every 8 seconds</option>
            <option value={15000}>Every 15 seconds</option>
            <option value={30000}>Every 30 seconds</option>
            <option value={0}>Manual only</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#8492a6]">Default Paper Order ($)</label>
          <input
            type="number"
            min={50}
            step={50}
            value={settings.defaultOrderUsd}
            onChange={(e) => updateSettings({ defaultOrderUsd: Math.max(50, Number(e.target.value) || 1000) })}
            className="w-full rounded-lg border border-[#1a2230] bg-[#080c12] px-3 py-2 text-xs font-mono text-white"
          />
        </div>
      </div>

      {renderGroup(
        "market",
        "Multi-Chart Market Data Providers",
        "Add multiple free chart API keys — Combined Best mode queries all available feeds in parallel and blends consensus pricing."
      )}
      {renderGroup(
        "ai",
        "AI Models & Multi-Agent Chatbox Providers",
        "Add 1 key for single AI analysis or multiple keys to run AIs in parallel and debate each other! Click Fetch Models to choose any model manually."
      )}
      {renderGroup(
        "news",
        "Free News & Open-Source Intelligence",
        "CoinDesk & Yahoo Finance RSS work with zero keys. Add free NewsAPI / GNews / CryptoCompare keys to broaden sentiment analysis."
      )}
      {renderGroup(
        "broker",
        "Paper Broker Connection (Optional)",
        "Built-in $100K paper engine works immediately. Optionally link Alpaca Paper Trading for Phase 2 automation."
      )}
    </div>
  );
}
