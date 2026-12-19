export type AssetClass = "crypto" | "stock" | "forex";

export type Timeframe = "1m" | "5m" | "15m" | "1h" | "4h" | "1d";

export type MarketProviderId =
  | "auto"
  | "binance"
  | "coingecko"
  | "finnhub"
  | "alphavantage"
  | "twelvedata"
  | "demo";

export type AiProviderId =
  | "builtin"
  | "gemini"
  | "groq"
  | "openrouter"
  | "openai";

export type BrokerProviderId = "paper" | "alpaca";

export interface SymbolInfo {
  symbol: string;
  display: string;
  name: string;
  assetClass: AssetClass;
  basePrice: number;
  volatility: number; // daily volatility fraction for realistic demo fallback
  decimals: number;
  binanceSymbol?: string;
  coingeckoId?: string;
  twelveDataSymbol?: string;
  finnhubSymbol?: string;
  alphaVantageSymbol?: string;
}

export interface Candle {
  time: number; // unix seconds UTC
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Quote {
  symbol: string;
  display: string;
  name: string;
  assetClass: AssetClass;
  price: number;
  change: number;
  changePercent: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  decimals: number;
  sparkline: number[];
  source: string;
  isLive: boolean;
  updatedAt: number;
}

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
}

export interface OrderBook {
  symbol: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  spread: number;
  spreadPercent: number;
  source: string;
  isLive: boolean;
  updatedAt: number;
}

export interface ApiKeysConfig {
  alphaVantageApiKey: string;
  finnhubApiKey: string;
  twelveDataApiKey: string;
  coingeckoApiKey: string;
  alpacaApiKey: string;
  alpacaApiSecret: string;
  alpacaBaseUrl: string;
  geminiApiKey: string;
  groqApiKey: string;
  openrouterApiKey: string;
  openaiApiKey: string;
}

export interface EnvStatus {
  alphaVantage: boolean;
  finnhub: boolean;
  twelveData: boolean;
  coingecko: boolean;
  alpaca: boolean;
  gemini: boolean;
  groq: boolean;
  openrouter: boolean;
  openai: boolean;
  runtime: string;
}

export interface AppSettings {
  apiKeys: ApiKeysConfig;
  preferredMarketProvider: MarketProviderId;
  preferredAiProvider: AiProviderId;
  preferredBroker: BrokerProviderId;
  defaultRefreshMs: number; // 0 = off
  defaultOrderUsd: number;
  feeRateBps: number; // basis points (e.g., 10 = 0.10%)
}

export type OrderSide = "buy" | "sell";
export type OrderType = "market" | "limit";

export interface Position {
  symbol: string;
  quantity: number;
  avgEntryPrice: number;
  assetClass: AssetClass;
  openedAt: number;
}

export interface OpenOrder {
  id: string;
  symbol: string;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  limitPrice: number;
  createdAt: number;
  status: "open" | "filled" | "cancelled";
}

export interface TradeFill {
  id: string;
  symbol: string;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  price: number;
  total: number;
  fee: number;
  realizedPnl?: number;
  source: "manual" | "ai-bot" | "limit-fill";
  timestamp: number;
}

export interface EquityPoint {
  time: number;
  value: number;
}

export interface AiActivityLog {
  id: string;
  symbol: string;
  timeframe: Timeframe;
  signal: "STRONG BUY" | "BUY" | "HOLD" | "SELL" | "STRONG SELL";
  confidence: number;
  price: number;
  provider: string;
  summary: string;
  timestamp: number;
}

export interface PaperAccount {
  startingCash: number;
  cash: number;
  positions: Record<string, Position>;
  openOrders: OpenOrder[];
  tradeHistory: TradeFill[];
  equityCurve: EquityPoint[];
  aiLogs: AiActivityLog[];
}

export interface TechnicalSignal {
  signal: "STRONG BUY" | "BUY" | "HOLD" | "SELL" | "STRONG SELL";
  score: number; // -100 to +100
  confidence: number; // 0 to 100
  trend: "Bullish" | "Bearish" | "Sideways";
  rsi14: number | null;
  ema9: number | null;
  ema21: number | null;
  sma50: number | null;
  macd: {
    line: number;
    signal: number;
    histogram: number;
  } | null;
  bollinger: {
    upper: number;
    middle: number;
    lower: number;
    position: number; // 0..1
  } | null;
  atr14: number | null;
  support: number;
  resistance: number;
  reasons: { label: string; impact: "bullish" | "bearish" | "neutral"; detail: string }[];
}

export interface CandlesResponse {
  symbol: string;
  timeframe: Timeframe;
  candles: Candle[];
  source: string;
  isLive: boolean;
  notice?: string;
  updatedAt: number;
}
