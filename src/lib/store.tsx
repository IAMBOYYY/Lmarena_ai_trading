"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type {
  AiActivityLog,
  AiChatMessage,
  AiProviderId,
  ApiKeysConfig,
  AppSettings,
  AssetClass,
  ChartDrawing,
  EnvStatus,
  OrderSide,
  OrderType,
  PaperAccount,
  Quote,
  SelectedModelsConfig,
} from "./types";
import { SYMBOLS } from "./symbols";
import { buildKeyHeaders } from "./key-headers";
import {
  computePortfolioEquity,
  createId,
  createInitialPaperAccount,
  executePaperOrder,
} from "./paper-trading";

const SETTINGS_STORAGE_KEY = "apex_trading_settings_v2";
const PAPER_STORAGE_KEY = "apex_trading_paper_v1";
const DRAWINGS_STORAGE_KEY = "apex_trading_drawings_v1";
const CHAT_STORAGE_KEY = "apex_trading_chat_v1";

export const DEFAULT_API_KEYS: ApiKeysConfig = {
  alphaVantageApiKey: "",
  finnhubApiKey: "",
  twelveDataApiKey: "",
  coingeckoApiKey: "",
  alpacaApiKey: "",
  alpacaApiSecret: "",
  alpacaBaseUrl: "https://paper-api.alpaca.markets",
  geminiApiKey: "",
  groqApiKey: "",
  openrouterApiKey: "",
  openaiApiKey: "",
  newsApiKey: "",
  gnewsApiKey: "",
  cryptocompareApiKey: "",
};

export const DEFAULT_SELECTED_MODELS: SelectedModelsConfig = {
  gemini: "gemini-2.0-flash",
  groq: "llama-3.3-70b-versatile",
  openrouter: "meta-llama/llama-3.3-70b-instruct:free",
  openai: "gpt-4o-mini",
};

export const DEFAULT_SETTINGS: AppSettings = {
  apiKeys: DEFAULT_API_KEYS,
  selectedModels: DEFAULT_SELECTED_MODELS,
  preferredMarketProvider: "combined",
  preferredAiProvider: "builtin",
  preferredBroker: "paper",
  defaultRefreshMs: 10000,
  defaultOrderUsd: 1000,
  feeRateBps: 10, // 0.10%
};

export interface ToastMessage {
  id: string;
  tone: "success" | "error" | "info";
  title: string;
}

interface AppContextValue {
  hydrated: boolean;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  updateApiKey: (field: keyof ApiKeysConfig, value: string) => void;
  updateSelectedModel: (provider: keyof SelectedModelsConfig, model: string) => void;
  clearApiKeys: () => void;
  configuredAiProviders: AiProviderId[];
  envStatus: EnvStatus | null;
  refreshEnvStatus: () => Promise<void>;
  keyHeaders: Record<string, string>;
  configuredKeyCount: number;
  drawingsBySymbol: Record<string, ChartDrawing[]>;
  addDrawing: (symbol: string, drawing: ChartDrawing) => void;
  undoDrawing: (symbol: string) => void;
  clearDrawings: (symbol: string) => void;
  chatMessages: AiChatMessage[];
  appendChatMessage: (msg: AiChatMessage) => void;
  clearChatMessages: () => void;
  quotes: Quote[];
  quotesLiveCount: number;
  pricesMap: Record<string, number>;
  refreshQuotes: () => Promise<void>;
  paper: PaperAccount;
  placeOrder: (params: {
    symbol: string;
    assetClass: AssetClass;
    side: OrderSide;
    type: OrderType;
    quantity: number;
    marketPrice: number;
    limitPrice?: number;
    source?: "manual" | "ai-bot";
  }) => { ok: boolean; message: string };
  cancelOrder: (orderId: string) => void;
  closePosition: (symbol: string, marketPrice: number) => void;
  resetPaperAccount: () => void;
  addAiLog: (entry: Omit<AiActivityLog, "id" | "timestamp">) => void;
  clearAiLogs: () => void;
  equitySummary: {
    equity: number;
    positionsValue: number;
    unrealizedPnl: number;
    realizedPnl: number;
  };
  toasts: ToastMessage[];
  pushToast: (title: string, tone?: ToastMessage["tone"]) => void;
  dismissToast: (id: string) => void;
  activeSymbol: string;
  setActiveSymbol: (sym: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [paper, setPaper] = useState<PaperAccount>(() => createInitialPaperAccount());
  const [envStatus, setEnvStatus] = useState<EnvStatus | null>(null);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [quotesLiveCount, setQuotesLiveCount] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [activeSymbol, setActiveSymbol] = useState("BTCUSDT");
  const [drawingsBySymbol, setDrawingsBySymbol] = useState<Record<string, ChartDrawing[]>>({});
  const [chatMessages, setChatMessages] = useState<AiChatMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((title: string, tone: ToastMessage["tone"] = "info") => {
    const id = createId("toast");
    setToasts((prev) => [...prev.slice(-3), { id, tone, title }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // Load persisted settings & paper account on client mount
  useEffect(() => {
    try {
      const rawSettings = localStorage.getItem(SETTINGS_STORAGE_KEY) || localStorage.getItem("apex_trading_settings_v1");
      if (rawSettings) {
        const parsed = JSON.parse(rawSettings) as Partial<AppSettings>;
        setSettings({
          ...DEFAULT_SETTINGS,
          ...parsed,
          apiKeys: { ...DEFAULT_API_KEYS, ...(parsed.apiKeys ?? {}) },
          selectedModels: { ...DEFAULT_SELECTED_MODELS, ...(parsed.selectedModels ?? {}) },
        });
      }
    } catch {
      // ignore corrupted storage
    }

    try {
      const rawDrawings = localStorage.getItem(DRAWINGS_STORAGE_KEY);
      if (rawDrawings) setDrawingsBySymbol(JSON.parse(rawDrawings) as Record<string, ChartDrawing[]>);
    } catch {
      // ignore
    }

    try {
      const rawChat = localStorage.getItem(CHAT_STORAGE_KEY);
      if (rawChat) {
        const parsed = JSON.parse(rawChat) as AiChatMessage[];
        if (Array.isArray(parsed)) setChatMessages(parsed.slice(-40));
      }
    } catch {
      // ignore
    }

    try {
      const rawPaper = localStorage.getItem(PAPER_STORAGE_KEY);
      if (rawPaper) {
        const parsed = JSON.parse(rawPaper) as PaperAccount;
        if (typeof parsed.cash === "number" && parsed.positions) {
          setPaper(parsed);
        }
      }
    } catch {
      // ignore corrupted storage
    }

    setHydrated(true);
  }, []);

  // Persist settings
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore quota errors
    }
  }, [settings, hydrated]);

  // Persist paper account
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(PAPER_STORAGE_KEY, JSON.stringify(paper));
    } catch {
      // ignore quota errors
    }
  }, [paper, hydrated]);

  // Persist chart drawings
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(DRAWINGS_STORAGE_KEY, JSON.stringify(drawingsBySymbol));
    } catch {
      // ignore
    }
  }, [drawingsBySymbol, hydrated]);

  // Persist AI chat messages
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatMessages.slice(-40)));
    } catch {
      // ignore
    }
  }, [chatMessages, hydrated]);

  const keyHeaders = useMemo(() => buildKeyHeaders(settings.apiKeys), [settings.apiKeys]);

  const refreshEnvStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/config/status", { cache: "no-store" });
      if (res.ok) {
        setEnvStatus((await res.json()) as EnvStatus);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshEnvStatus();
  }, [refreshEnvStatus]);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const keyHeadersRef = useRef(keyHeaders);
  keyHeadersRef.current = keyHeaders;

  const refreshQuotes = useCallback(async () => {
    try {
      const s = settingsRef.current;
      const list = SYMBOLS.map((x) => x.symbol).join(",");
      const res = await fetch(
        `/api/market/quotes?symbols=${encodeURIComponent(list)}&provider=${s.preferredMarketProvider}`,
        {
          cache: "no-store",
          headers: keyHeadersRef.current,
        }
      );
      if (!res.ok) return;
      const data = (await res.json()) as { quotes: Quote[]; liveCount: number };
      setQuotes(data.quotes);
      setQuotesLiveCount(data.liveCount);
    } catch {
      // silent retry on next poll
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    refreshQuotes();
    const intervalMs = settings.defaultRefreshMs > 0 ? Math.max(8000, settings.defaultRefreshMs) : 0;
    if (intervalMs === 0) return;
    const timer = setInterval(refreshQuotes, intervalMs);
    return () => clearInterval(timer);
  }, [hydrated, settings.defaultRefreshMs, settings.preferredMarketProvider, refreshQuotes]);

  const pricesMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const q of quotes) {
      map[q.symbol] = q.price;
    }
    return map;
  }, [quotes]);

  // Auto-fill open limit orders when price crosses target
  useEffect(() => {
    if (!hydrated || quotes.length === 0) return;
    setPaper((prev) => {
      if (prev.openOrders.length === 0) return prev;
      let nextAccount = prev;
      const remaining = [];
      let changed = false;

      for (const order of prev.openOrders) {
        const px = pricesMap[order.symbol];
        if (!px) {
          remaining.push(order);
          continue;
        }
        const hit =
          (order.side === "buy" && px <= order.limitPrice) ||
          (order.side === "sell" && px >= order.limitPrice);
        if (hit) {
          changed = true;
          const info = SYMBOLS.find((s) => s.symbol === order.symbol);
          const result = executePaperOrder(nextAccount, {
            symbol: order.symbol,
            assetClass: info?.assetClass ?? "crypto",
            side: order.side,
            type: "market",
            quantity: order.quantity,
            marketPrice: order.limitPrice,
            feeRateBps: settingsRef.current.feeRateBps,
            source: "limit-fill",
          });
          if (!result.error) {
            nextAccount = result.account;
            pushToast(`Limit ${order.side.toUpperCase()} filled: ${order.symbol} @ $${order.limitPrice}`, "success");
          } else {
            remaining.push(order);
          }
        } else {
          remaining.push(order);
        }
      }

      if (!changed) return prev;
      return { ...nextAccount, openOrders: remaining };
    });
  }, [pricesMap, quotes.length, hydrated, pushToast]);

  const equitySummary = useMemo(() => computePortfolioEquity(paper, pricesMap), [paper, pricesMap]);

  // Periodically record equity curve points (at most every 30s)
  const lastEquityPushRef = useRef(0);
  useEffect(() => {
    if (!hydrated || quotes.length === 0) return;
    const now = Date.now();
    if (now - lastEquityPushRef.current < 30_000) return;
    lastEquityPushRef.current = now;
    setPaper((prev) => {
      const last = prev.equityCurve.at(-1);
      if (last && Math.abs(last.value - equitySummary.equity) < 0.01 && now - last.time < 60_000) {
        return prev;
      }
      return {
        ...prev,
        equityCurve: [...prev.equityCurve, { time: now, value: Number(equitySummary.equity.toFixed(2)) }].slice(-120),
      };
    });
  }, [hydrated, quotes.length, equitySummary.equity]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateApiKey = useCallback((field: keyof ApiKeysConfig, value: string) => {
    setSettings((prev) => ({
      ...prev,
      apiKeys: { ...prev.apiKeys, [field]: value },
    }));
  }, []);

  const updateSelectedModel = useCallback((provider: keyof SelectedModelsConfig, model: string) => {
    setSettings((prev) => ({
      ...prev,
      selectedModels: { ...prev.selectedModels, [provider]: model },
    }));
  }, []);

  const addDrawing = useCallback((symbol: string, drawing: ChartDrawing) => {
    setDrawingsBySymbol((prev) => ({
      ...prev,
      [symbol]: [...(prev[symbol] ?? []), drawing],
    }));
  }, []);

  const undoDrawing = useCallback((symbol: string) => {
    setDrawingsBySymbol((prev) => {
      const list = prev[symbol] ?? [];
      if (list.length === 0) return prev;
      return { ...prev, [symbol]: list.slice(0, -1) };
    });
  }, []);

  const clearDrawings = useCallback((symbol: string) => {
    setDrawingsBySymbol((prev) => ({ ...prev, [symbol]: [] }));
  }, []);

  const appendChatMessage = useCallback((msg: AiChatMessage) => {
    setChatMessages((prev) => [...prev, msg].slice(-40));
  }, []);

  const clearChatMessages = useCallback(() => {
    setChatMessages([]);
  }, []);

  const configuredAiProviders = useMemo<AiProviderId[]>(() => {
    const active: AiProviderId[] = [];
    if (settings.apiKeys.geminiApiKey.trim() || envStatus?.gemini) active.push("gemini");
    if (settings.apiKeys.groqApiKey.trim() || envStatus?.groq) active.push("groq");
    if (settings.apiKeys.openrouterApiKey.trim() || envStatus?.openrouter) active.push("openrouter");
    if (settings.apiKeys.openaiApiKey.trim() || envStatus?.openai) active.push("openai");
    return active;
  }, [settings.apiKeys, envStatus]);

  const clearApiKeys = useCallback(() => {
    setSettings((prev) => ({ ...prev, apiKeys: { ...DEFAULT_API_KEYS } }));
    pushToast("All browser-stored API keys cleared.", "info");
  }, [pushToast]);

  const configuredKeyCount = useMemo(() => {
    const browserKeys = Object.entries(settings.apiKeys).filter(
      ([k, v]) => k !== "alpacaBaseUrl" && k !== "alpacaApiSecret" && v.trim().length > 0
    ).length;
    const envKeys = envStatus
      ? [
          envStatus.alphaVantage,
          envStatus.finnhub,
          envStatus.twelveData,
          envStatus.coingecko,
          envStatus.alpaca,
          envStatus.gemini,
          envStatus.groq,
          envStatus.openrouter,
          envStatus.openai,
          envStatus.newsApi,
          envStatus.gnews,
          envStatus.cryptocompare,
        ].filter(Boolean).length
      : 0;
    return Math.max(browserKeys, envKeys);
  }, [settings.apiKeys, envStatus]);

  const placeOrder = useCallback(
    (params: {
      symbol: string;
      assetClass: AssetClass;
      side: OrderSide;
      type: OrderType;
      quantity: number;
      marketPrice: number;
      limitPrice?: number;
      source?: "manual" | "ai-bot";
    }): { ok: boolean; message: string } => {
      let outcome = { ok: false, message: "Order failed" };
      setPaper((prev) => {
        const res = executePaperOrder(prev, {
          ...params,
          feeRateBps: settingsRef.current.feeRateBps,
        });
        if (res.error) {
          outcome = { ok: false, message: res.error };
          return prev;
        }
        outcome = { ok: true, message: res.message || "Order placed" };
        return res.account;
      });
      if (outcome.ok) pushToast(outcome.message, "success");
      else pushToast(outcome.message, "error");
      return outcome;
    },
    [pushToast]
  );

  const cancelOrder = useCallback(
    (orderId: string) => {
      setPaper((prev) => ({
        ...prev,
        openOrders: prev.openOrders.filter((o) => o.id !== orderId),
      }));
      pushToast("Open order cancelled.", "info");
    },
    [pushToast]
  );

  const closePosition = useCallback(
    (symbol: string, marketPrice: number) => {
      const pos = paper.positions[symbol];
      if (!pos) return;
      placeOrder({
        symbol,
        assetClass: pos.assetClass,
        side: "sell",
        type: "market",
        quantity: pos.quantity,
        marketPrice,
      });
    },
    [paper.positions, placeOrder]
  );

  const resetPaperAccount = useCallback(() => {
    setPaper(createInitialPaperAccount());
    pushToast("Paper account reset to $100,000.00", "info");
  }, [pushToast]);

  const addAiLog = useCallback((entry: Omit<AiActivityLog, "id" | "timestamp">) => {
    setPaper((prev) => ({
      ...prev,
      aiLogs: [
        { ...entry, id: createId("ai"), timestamp: Date.now() },
        ...prev.aiLogs,
      ].slice(0, 80),
    }));
  }, []);

  const clearAiLogs = useCallback(() => {
    setPaper((prev) => ({ ...prev, aiLogs: [] }));
  }, []);

  const value: AppContextValue = {
    hydrated,
    settings,
    updateSettings,
    updateApiKey,
    updateSelectedModel,
    clearApiKeys,
    configuredAiProviders,
    envStatus,
    refreshEnvStatus,
    keyHeaders,
    configuredKeyCount,
    drawingsBySymbol,
    addDrawing,
    undoDrawing,
    clearDrawings,
    chatMessages,
    appendChatMessage,
    clearChatMessages,
    quotes,
    quotesLiveCount,
    pricesMap,
    refreshQuotes,
    paper,
    placeOrder,
    cancelOrder,
    closePosition,
    resetPaperAccount,
    addAiLog,
    clearAiLogs,
    equitySummary,
    toasts,
    pushToast,
    dismissToast,
    activeSymbol,
    setActiveSymbol,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
