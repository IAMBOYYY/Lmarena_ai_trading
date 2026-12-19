"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bot,
  KeyRound,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Users,
  Zap,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { SYMBOLS, getSymbolInfo } from "@/lib/symbols";
import type { AiChatMessage, AiProviderId, CandlesResponse, SelectedModelsConfig, Timeframe } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/Badge";
import { NewsPanel } from "@/components/NewsPanel";

const PROVIDER_META: Record<AiProviderId, { label: string; color: string }> = {
  builtin: { label: "Quant Engine", color: "text-slate-200 border-slate-500/30 bg-slate-500/12" },
  gemini: { label: "Gemini", color: "text-sky-300 border-sky-500/35 bg-sky-500/12" },
  groq: { label: "Groq", color: "text-emerald-300 border-emerald-500/35 bg-emerald-500/12" },
  openrouter: { label: "OpenRouter", color: "text-violet-300 border-violet-500/35 bg-violet-500/12" },
  openai: { label: "OpenAI", color: "text-amber-300 border-amber-500/35 bg-amber-500/12" },
};

const QUICK_PROMPTS = [
  "Should I buy or sell right now based on chart + order flow + news?",
  "What are the key support, resistance, and invalidation levels?",
  "Compare the latest news sentiment with the technical trend.",
  "Give me a disciplined paper-trade entry, stop-loss, and take-profit plan.",
];

type ChatMode = "single" | "parallel" | "debate";

export default function AiChatWarRoomPage() {
  const {
    activeSymbol,
    setActiveSymbol,
    settings,
    keyHeaders,
    configuredAiProviders,
    updateSelectedModel,
    chatMessages,
    appendChatMessage,
    clearChatMessages,
    pushToast,
  } = useApp();

  const [timeframe, setTimeframe] = useState<Timeframe>("1h");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [candles, setCandles] = useState<CandlesResponse | null>(null);
  const [modelLists, setModelLists] = useState<Record<string, { id: string; label: string }[]>>({});
  const [fetchingModels, setFetchingModels] = useState<string | null>(null);

  // Only show providers that the user actually added keys for (or Built-in Quant if none!)
  const availableProviders = useMemo<AiProviderId[]>(() => {
    if (configuredAiProviders.length === 0) return ["builtin"];
    return configuredAiProviders;
  }, [configuredAiProviders]);

  const [selectedProviders, setSelectedProviders] = useState<AiProviderId[]>(availableProviders);
  const [mode, setMode] = useState<ChatMode>(
    availableProviders.length >= 2 ? "debate" : "single"
  );

  // Keep selectedProviders synced whenever user adds/removes keys in Settings
  useEffect(() => {
    setSelectedProviders(availableProviders);
    if (availableProviders.length === 1 && mode !== "single") setMode("single");
    if (availableProviders.length >= 2 && mode === "single") setMode("parallel");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableProviders.join(",")]);

  const symbolInfo = useMemo(() => getSymbolInfo(activeSymbol), [activeSymbol]);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages.length, sending]);

  const fetchCandles = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/market/candles?symbol=${encodeURIComponent(symbolInfo.symbol)}&timeframe=${timeframe}&provider=${settings.preferredMarketProvider}`,
        { cache: "no-store", headers: keyHeaders }
      );
      if (res.ok) setCandles((await res.json()) as CandlesResponse);
    } catch {
      // ignore
    }
  }, [symbolInfo.symbol, timeframe, settings.preferredMarketProvider, keyHeaders]);

  useEffect(() => {
    fetchCandles();
  }, [fetchCandles]);

  const fetchModelsFor = async (provider: Exclude<AiProviderId, "builtin">) => {
    setFetchingModels(provider);
    try {
      const keyField =
        provider === "gemini"
          ? settings.apiKeys.geminiApiKey
          : provider === "groq"
          ? settings.apiKeys.groqApiKey
          : provider === "openrouter"
          ? settings.apiKeys.openrouterApiKey
          : settings.apiKeys.openaiApiKey;
      const res = await fetch("/api/ai/models", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...keyHeaders },
        body: JSON.stringify({ provider, key: keyField }),
      });
      const data = (await res.json()) as {
        models: { id: string; label: string }[];
        message?: string;
        source?: string;
      };
      if (Array.isArray(data.models) && data.models.length > 0) {
        setModelLists((prev) => ({ ...prev, [provider]: data.models }));
        pushToast(data.message || `Loaded ${data.models.length} models`, data.source === "live" ? "success" : "info");
      }
    } finally {
      setFetchingModels(null);
    }
  };

  const toggleProvider = (p: AiProviderId) => {
    setSelectedProviders((prev) => {
      if (prev.includes(p)) {
        if (prev.length === 1) return prev;
        return prev.filter((x) => x !== p);
      }
      return [...prev, p];
    });
  };

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;
    setInput("");
    setSending(true);

    const userMsg: AiChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      symbol: symbolInfo.symbol,
      timeframe,
      text,
      timestamp: Date.now(),
    };
    appendChatMessage(userMsg);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...keyHeaders },
        body: JSON.stringify({
          message: text,
          symbol: symbolInfo.symbol,
          timeframe,
          mode: selectedProviders.length < 2 ? "single" : mode,
          providers: selectedProviders,
          models: settings.selectedModels,
          candles: (candles?.candles ?? []).slice(-120),
        }),
      });
      const data = (await res.json()) as {
        responses?: AiChatMessage["responses"];
        debateRound2?: AiChatMessage["debateRound2"];
        consensus?: AiChatMessage["consensus"];
        mode?: ChatMode;
        error?: string;
      };
      if (data.error || !data.responses) {
        pushToast(data.error || "Failed to get AI response", "error");
        return;
      }

      appendChatMessage({
        id: `a_${Date.now()}`,
        role: "assistant",
        mode: data.mode,
        symbol: symbolInfo.symbol,
        timeframe,
        responses: data.responses,
        debateRound2: data.debateRound2,
        consensus: data.consensus,
        timestamp: Date.now(),
      });
    } catch {
      pushToast("Chat request failed", "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="p-4 sm:p-5 max-w-[1600px] mx-auto space-y-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1a2230] bg-[#0b0f16] px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-400">
            <MessageSquareText className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-white flex items-center gap-2">
              Multi-AI Trading Chatbox
              <Badge tone="accent">
                {configuredAiProviders.length === 0
                  ? "Quant Mode"
                  : `${configuredAiProviders.length} Key${configuredAiProviders.length > 1 ? "s" : ""} Connected`}
              </Badge>
            </h1>
            <p className="text-[11px] text-[#8492a6]">
              Reads live chart candles, indicators, free order flow &amp; news wire automatically.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={symbolInfo.symbol}
            onChange={(e) => setActiveSymbol(e.target.value)}
            className="rounded-lg border border-[#1f293b] bg-[#080c12] px-2.5 py-1.5 text-xs font-semibold text-white"
          >
            {SYMBOLS.map((s) => (
              <option key={s.symbol} value={s.symbol}>{s.display}</option>
            ))}
          </select>
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as Timeframe)}
            className="rounded-lg border border-[#1f293b] bg-[#080c12] px-2.5 py-1.5 text-xs font-mono text-white"
          >
            <option value="5m">5m</option>
            <option value="15m">15m</option>
            <option value="1h">1h</option>
            <option value="4h">4h</option>
            <option value="1d">1D</option>
          </select>
          <Link
            href="/settings"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#222e42] bg-[#111826] px-2.5 py-1.5 text-[11px] font-medium text-sky-300 hover:border-sky-500/40"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Manage Keys
          </Link>
          {chatMessages.length > 0 && (
            <button
              onClick={clearChatMessages}
              className="rounded-lg border border-[#222e42] p-1.5 text-[#78869e] hover:text-rose-400"
              title="Clear chat history"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Chatbox + Live News Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col rounded-xl border border-[#1a2230] bg-[#0b0f16] overflow-hidden min-h-[600px] max-h-[calc(100vh-195px)]">
          {/* Active Providers, Model Picker & Mode Controls */}
          <div className="p-3 border-b border-[#1a2230] bg-[#0d121b] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wider text-[#6e7d94] mr-1">Active AI:</span>
                {availableProviders.map((p) => {
                  const active = selectedProviders.includes(p);
                  return (
                    <button
                      key={p}
                      onClick={() => toggleProvider(p)}
                      className={cn(
                        "rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-all",
                        active ? PROVIDER_META[p].color : "border-[#1a2230] text-[#64748b] opacity-60 hover:opacity-100"
                      )}
                    >
                      {PROVIDER_META[p].label}
                    </button>
                  );
                })}
                {configuredAiProviders.length === 0 && (
                  <Link href="/settings" className="text-[10px] text-sky-400 hover:underline ml-1">
                    + Add free Gemini / Groq / OpenRouter keys
                  </Link>
                )}
              </div>

              {selectedProviders.length >= 2 && (
                <div className="flex items-center rounded-lg border border-[#1a2230] bg-[#080c12] p-0.5 text-[10px] font-semibold">
                  {(
                    [
                      { id: "parallel", label: "Parallel", Icon: Zap },
                      { id: "debate", label: "AI Debate", Icon: Users },
                      { id: "single", label: "Single", Icon: Bot },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      onClick={() => setMode(id)}
                      className={cn(
                        "flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors",
                        mode === id ? "bg-sky-500/20 text-sky-300" : "text-[#78869e] hover:text-white"
                      )}
                    >
                      <Icon className="h-3 w-3" />
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Per-Provider Manual Model Selector + Fetch Button */}
            {configuredAiProviders.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#161e2b]">
                {configuredAiProviders.map((p) => {
                  const key = p as keyof SelectedModelsConfig;
                  const fetched = modelLists[p] ?? [];
                  const currentModel = settings.selectedModels[key];
                  return (
                    <div
                      key={p}
                      className="flex items-center gap-1.5 rounded-md border border-[#1a2230] bg-[#080c12] px-2 py-1 text-[10px]"
                    >
                      <span className="font-semibold text-[#94a3b8]">{PROVIDER_META[p].label}:</span>
                      {fetched.length > 0 ? (
                        <select
                          value={currentModel}
                          onChange={(e) => updateSelectedModel(key, e.target.value)}
                          className="bg-transparent font-mono text-white max-w-[160px] focus:outline-none"
                        >
                          {!fetched.some((m) => m.id === currentModel) && (
                            <option value={currentModel} className="bg-[#0b0f16]">{currentModel}</option>
                          )}
                          {fetched.map((m) => (
                            <option key={m.id} value={m.id} className="bg-[#0b0f16]">
                              {m.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          value={currentModel}
                          onChange={(e) => updateSelectedModel(key, e.target.value)}
                          className="bg-transparent font-mono text-white w-36 focus:outline-none"
                          title="Enter model ID manually or click refresh to fetch list"
                        />
                      )}
                      <button
                        onClick={() => fetchModelsFor(p as Exclude<AiProviderId, "builtin">)}
                        disabled={fetchingModels === p}
                        title={`Fetch live models for ${PROVIDER_META[p].label}`}
                        className="text-sky-400 hover:text-sky-300 disabled:opacity-40"
                      >
                        <RefreshCw className={cn("h-3 w-3", fetchingModels === p && "animate-spin")} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {chatMessages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center space-y-4 py-10">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/12 border border-sky-500/25 text-sky-400">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div className="space-y-1 max-w-md">
                  <h2 className="text-sm font-bold text-white">
                    Ask your AI Trading Desk about {symbolInfo.display}
                  </h2>
                  <p className="text-xs text-[#8492a6] leading-relaxed">
                    Every prompt automatically includes live candlesticks, RSI/EMA/MACD indicators,
                    free order flow delta, and market news sentiment. Add multiple API keys in Settings to
                    watch different AIs debate side-by-side!
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-2xl w-full">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      onClick={() => handleSend(q)}
                      className="text-left rounded-lg border border-[#1a2230] bg-[#0e141f] px-3 py-2.5 text-[11px] text-slate-300 hover:border-sky-500/35 hover:text-white transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatMessages.map((msg) =>
                msg.role === "user" ? (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-xl rounded-2xl rounded-tr-sm bg-sky-500/18 border border-sky-500/30 px-4 py-2.5 text-xs text-white leading-relaxed">
                      <div className="text-[10px] font-mono text-sky-300/80 mb-1">
                        {msg.symbol} · {msg.timeframe}
                      </div>
                      {msg.text}
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="space-y-2.5">
                    {/* Consensus Summary Card */}
                    {msg.consensus && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#222e42] bg-[#0f1623] px-3.5 py-2.5">
                        <div className="flex items-center gap-2.5 text-xs">
                          <Badge
                            tone={
                              msg.consensus.verdict === "BUY"
                                ? "bull"
                                : msg.consensus.verdict === "SELL"
                                ? "bear"
                                : "amber"
                            }
                          >
                            Consensus: {msg.consensus.verdict} ({msg.consensus.confidence}%)
                          </Badge>
                          <span className="text-[#a5b4c9] text-[11px]">{msg.consensus.summary}</span>
                        </div>
                        <Badge tone="neutral">{msg.mode}</Badge>
                      </div>
                    )}

                    {/* Round 1 Parallel Replies */}
                    <div
                      className={cn(
                        "grid gap-2.5",
                        (msg.responses?.length ?? 1) >= 2 ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"
                      )}
                    >
                      {msg.responses?.map((r, i) => (
                        <div
                          key={`${msg.id}-r1-${i}`}
                          className="rounded-xl border border-[#1a2230] bg-[#0e141f] p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-bold text-white truncate">{r.providerLabel}</span>
                              <span className="text-[10px] font-mono text-[#6e7d94] truncate">{r.model}</span>
                            </div>
                            <Badge
                              tone={r.verdict === "BUY" ? "bull" : r.verdict === "SELL" ? "bear" : "amber"}
                            >
                              {r.verdict}
                            </Badge>
                          </div>
                          {r.error && (
                            <p className="text-[10px] text-amber-300/85 bg-amber-500/8 rounded px-2 py-1">{r.error}</p>
                          )}
                          <p className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">{r.reply}</p>
                        </div>
                      ))}
                    </div>

                    {/* Round 2 AI-to-AI Debate */}
                    {msg.debateRound2 && msg.debateRound2.length > 0 && (
                      <div className="pl-3 border-l-2 border-sky-500/40 space-y-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                          Round 2 — AI Peer Debate &amp; Re-Evaluation
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {msg.debateRound2.map((r, i) => (
                            <div
                              key={`${msg.id}-r2-${i}`}
                              className="rounded-xl border border-sky-500/20 bg-[#0b1320] p-3 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-sky-200">{r.providerLabel}</span>
                                <Badge
                                  tone={r.verdict === "BUY" ? "bull" : r.verdict === "SELL" ? "bear" : "amber"}
                                >
                                  Final: {r.verdict}
                                </Badge>
                              </div>
                              <p className="text-[11px] text-slate-300 whitespace-pre-wrap leading-relaxed">{r.reply}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              )
            )}
            {sending && (
              <div className="flex items-center gap-2 text-xs text-sky-300 px-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Gathering chart, order flow, news &amp; AI desk responses...
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2 border-t border-[#1a2230] bg-[#0d121b] p-3"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask about ${symbolInfo.display} chart, order flow, news, or buy/sell signal...`}
              className="flex-1 rounded-lg border border-[#1f293b] bg-[#080c12] px-3.5 py-2.5 text-xs text-white placeholder:text-[#5e6c82] focus:outline-none focus:border-sky-500/50"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 px-4 py-2.5 text-xs font-bold text-[#04101a] transition-colors disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </form>
        </div>

        {/* Right News Intelligence Sidebar */}
        <div className="lg:col-span-4 xl:col-span-3 rounded-xl border border-[#1a2230] bg-[#0b0f16] overflow-hidden">
          <NewsPanel symbol={symbolInfo.symbol} />
        </div>
      </div>
    </div>
  );
}
