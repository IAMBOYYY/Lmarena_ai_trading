export type AssetClass = "crypto" | "stock" | "forex";

export type Timeframe = "1m" | "5m" | "15m" | "1h" | "4h" | "1d";

export type MarketProviderId =
  | "combined"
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
  volatility: number;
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

export interface FootprintLevel {
  price: number;
  buyVol: number;
  sellVol: number;
  delta: number;
}

export interface WhalePrint {
  id: string;
  time: number;
  price: number;
  size: number;
  usdValue: number;
  side: "buy" | "sell";
}

export interface OrderFlowData {
  symbol: string;
  buyVolume: number;
  sellVolume: number;
  buyVolumeRatio: number; // 0..1
  netDelta: number;
  imbalance: number; // -1..+1
  cvdSlope: number; // -1..+1
  cvdSeries: number[];
  footprint: FootprintLevel[];
  whalePrints: WhalePrint[];
  source: string;
  isLive: boolean;
  updatedAt: number;
}

export interface NewsArticle {
  id: string;
  title: string;
  source: string;
  url: string;
  publishedAt: number;
  sentiment: "bullish" | "bearish" | "neutral";
  score: number; // -1..+1
  summary?: string;
}

export interface NewsResponse {
  symbol: string;
  articles: NewsArticle[];
  sentimentScore: number; // -1..+1
  sentimentLabel: "Bullish" | "Bearish" | "Neutral";
  sourcesUsed: string[];
  isLive: boolean;
  updatedAt: number;
}

export interface ProviderSourceSummary {
  id: string;
  name: string;
  isLive: boolean;
  lastClose: number;
  changePct: number;
  barCount: number;
  score: number;
}

export interface CandlesResponse {
  symbol: string;
  timeframe: Timeframe;
  candles: Candle[];
  source: string;
  isLive: boolean;
  notice?: string;
  updatedAt: number;
  sources?: ProviderSourceSummary[];
  consensusSpreadPct?: number;
}

export type DrawingToolType =
  | "cursor"
  | "hline"
  | "trendline"
  | "ray"
  | "rect"
  | "fib";

export interface ChartDrawingPoint {
  time: number;
  price: number;
}

export interface ChartDrawing {
  id: string;
  symbol: string;
  type: Exclude<DrawingToolType, "cursor">;
  points: ChartDrawingPoint[];
  color: string;
  label?: string;
}

export interface StrategyTrade {
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  exitPrice: number;
  direction: "LONG" | "SHORT";
  pnlPct: number;
  pnlUsd: number;
  reason: string;
}

export interface StrategyMetrics {
  id: string;
  name: string;
  category: string;
  inputs: string;
  currentSignal: "BUY" | "SELL" | "HOLD";
  confidence: number;
  totalReturnPct: number;
  netPnlUsd: number;
  winRatePct: number;
  profitFactor: number;
  sharpeRatio: number;
  maxDrawdownPct: number;
  totalTrades: number;
  equityCurve: number[];
  trades: StrategyTrade[];
}

export interface StrategiesResponse {
  symbol: string;
  timeframe: Timeframe;
  engine: "cpp20-native" | "ts-cpp-mirror";
  strategies: StrategyMetrics[];
  newsSentiment: number;
  buyVolumeRatio: number;
  imbalance: number;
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
  newsApiKey: string;
  gnewsApiKey: string;
  cryptocompareApiKey: string;
}

export interface SelectedModelsConfig {
  gemini: string;
  groq: string;
  openrouter: string;
  openai: string;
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
  newsApi: boolean;
  gnews: boolean;
  cryptocompare: boolean;
  runtime: string;
}

export interface AppSettings {
  apiKeys: ApiKeysConfig;
  selectedModels: SelectedModelsConfig;
  preferredMarketProvider: MarketProviderId;
  preferredAiProvider: AiProviderId;
  preferredBroker: BrokerProviderId;
  defaultRefreshMs: number;
  defaultOrderUsd: number;
  feeRateBps: number;
}

export interface AiChatTurnResponse {
  provider: AiProviderId;
  providerLabel: string;
  model: string;
  reply: string;
  verdict: "BUY" | "SELL" | "HOLD";
  usedLlm: boolean;
  error?: string;
}

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  mode?: "single" | "parallel" | "debate";
  symbol?: string;
  timeframe?: Timeframe;
  text?: string;
  responses?: AiChatTurnResponse[];
  debateRound2?: AiChatTurnResponse[];
  consensus?: {
    verdict: "BUY" | "SELL" | "HOLD";
    confidence: number;
    summary: string;
  };
  timestamp: number;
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
  score: number;
  confidence: number;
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
    position: number;
  } | null;
  atr14: number | null;
  support: number;
  resistance: number;
  reasons: { label: string; impact: "bullish" | "bearish" | "neutral"; detail: string }[];
}
