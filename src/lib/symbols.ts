import type { SymbolInfo, Timeframe } from "./types";

export const TIMEFRAMES: { id: Timeframe; label: string; seconds: number; binanceInterval: string; twelveDataInterval: string; finnhubResolution: string }[] = [
  { id: "1m", label: "1m", seconds: 60, binanceInterval: "1m", twelveDataInterval: "1min", finnhubResolution: "1" },
  { id: "5m", label: "5m", seconds: 300, binanceInterval: "5m", twelveDataInterval: "5min", finnhubResolution: "5" },
  { id: "15m", label: "15m", seconds: 900, binanceInterval: "15m", twelveDataInterval: "15min", finnhubResolution: "15" },
  { id: "1h", label: "1h", seconds: 3600, binanceInterval: "1h", twelveDataInterval: "1h", finnhubResolution: "60" },
  { id: "4h", label: "4h", seconds: 14400, binanceInterval: "4h", twelveDataInterval: "4h", finnhubResolution: "60" },
  { id: "1d", label: "1D", seconds: 86400, binanceInterval: "1d", twelveDataInterval: "1day", finnhubResolution: "D" },
];

export const TIMEFRAME_MAP: Record<Timeframe, (typeof TIMEFRAMES)[number]> = Object.fromEntries(
  TIMEFRAMES.map((t) => [t.id, t])
) as Record<Timeframe, (typeof TIMEFRAMES)[number]>;

export const SYMBOLS: SymbolInfo[] = [
  // Crypto (live out of the box via Binance Public / CoinGecko)
  {
    symbol: "BTCUSDT",
    display: "BTC/USDT",
    name: "Bitcoin",
    assetClass: "crypto",
    basePrice: 94280,
    volatility: 0.028,
    decimals: 2,
    binanceSymbol: "BTCUSDT",
    coingeckoId: "bitcoin",
    twelveDataSymbol: "BTC/USD",
    finnhubSymbol: "BINANCE:BTCUSDT",
    alphaVantageSymbol: "BTC",
  },
  {
    symbol: "ETHUSDT",
    display: "ETH/USDT",
    name: "Ethereum",
    assetClass: "crypto",
    basePrice: 3240,
    volatility: 0.036,
    decimals: 2,
    binanceSymbol: "ETHUSDT",
    coingeckoId: "ethereum",
    twelveDataSymbol: "ETH/USD",
    finnhubSymbol: "BINANCE:ETHUSDT",
    alphaVantageSymbol: "ETH",
  },
  {
    symbol: "SOLUSDT",
    display: "SOL/USDT",
    name: "Solana",
    assetClass: "crypto",
    basePrice: 186.4,
    volatility: 0.052,
    decimals: 2,
    binanceSymbol: "SOLUSDT",
    coingeckoId: "solana",
    twelveDataSymbol: "SOL/USD",
    finnhubSymbol: "BINANCE:SOLUSDT",
    alphaVantageSymbol: "SOL",
  },
  {
    symbol: "BNBUSDT",
    display: "BNB/USDT",
    name: "BNB",
    assetClass: "crypto",
    basePrice: 682.5,
    volatility: 0.031,
    decimals: 2,
    binanceSymbol: "BNBUSDT",
    coingeckoId: "binancecoin",
    twelveDataSymbol: "BNB/USD",
    finnhubSymbol: "BINANCE:BNBUSDT",
    alphaVantageSymbol: "BNB",
  },
  {
    symbol: "XRPUSDT",
    display: "XRP/USDT",
    name: "XRP",
    assetClass: "crypto",
    basePrice: 2.38,
    volatility: 0.048,
    decimals: 4,
    binanceSymbol: "XRPUSDT",
    coingeckoId: "ripple",
    twelveDataSymbol: "XRP/USD",
    finnhubSymbol: "BINANCE:XRPUSDT",
    alphaVantageSymbol: "XRP",
  },
  {
    symbol: "DOGEUSDT",
    display: "DOGE/USDT",
    name: "Dogecoin",
    assetClass: "crypto",
    basePrice: 0.342,
    volatility: 0.062,
    decimals: 4,
    binanceSymbol: "DOGEUSDT",
    coingeckoId: "dogecoin",
    twelveDataSymbol: "DOGE/USD",
    finnhubSymbol: "BINANCE:DOGEUSDT",
    alphaVantageSymbol: "DOGE",
  },
  // US Stocks (live via free Finnhub / Alpha Vantage / Twelve Data key)
  {
    symbol: "NVDA",
    display: "NVDA",
    name: "NVIDIA Corp.",
    assetClass: "stock",
    basePrice: 148.6,
    volatility: 0.029,
    decimals: 2,
    twelveDataSymbol: "NVDA",
    finnhubSymbol: "NVDA",
    alphaVantageSymbol: "NVDA",
  },
  {
    symbol: "AAPL",
    display: "AAPL",
    name: "Apple Inc.",
    assetClass: "stock",
    basePrice: 244.2,
    volatility: 0.015,
    decimals: 2,
    twelveDataSymbol: "AAPL",
    finnhubSymbol: "AAPL",
    alphaVantageSymbol: "AAPL",
  },
  {
    symbol: "MSFT",
    display: "MSFT",
    name: "Microsoft Corp.",
    assetClass: "stock",
    basePrice: 438.9,
    volatility: 0.016,
    decimals: 2,
    twelveDataSymbol: "MSFT",
    finnhubSymbol: "MSFT",
    alphaVantageSymbol: "MSFT",
  },
  {
    symbol: "TSLA",
    display: "TSLA",
    name: "Tesla Inc.",
    assetClass: "stock",
    basePrice: 368.4,
    volatility: 0.039,
    decimals: 2,
    twelveDataSymbol: "TSLA",
    finnhubSymbol: "TSLA",
    alphaVantageSymbol: "TSLA",
  },
  // Forex (live via free Twelve Data / Alpha Vantage key)
  {
    symbol: "EURUSD",
    display: "EUR/USD",
    name: "Euro / US Dollar",
    assetClass: "forex",
    basePrice: 1.0548,
    volatility: 0.0055,
    decimals: 4,
    twelveDataSymbol: "EUR/USD",
    finnhubSymbol: "OANDA:EUR_USD",
    alphaVantageSymbol: "EUR",
  },
  {
    symbol: "GBPUSD",
    display: "GBP/USD",
    name: "British Pound / USD",
    assetClass: "forex",
    basePrice: 1.2642,
    volatility: 0.0062,
    decimals: 4,
    twelveDataSymbol: "GBP/USD",
    finnhubSymbol: "OANDA:GBP_USD",
    alphaVantageSymbol: "GBP",
  },
];

export function getSymbolInfo(symbol: string): SymbolInfo {
  const normalized = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const found = SYMBOLS.find((s) => s.symbol === normalized);
  if (found) return found;
  // Support custom symbols gracefully (assume crypto if ends with USDT, else stock)
  const isCrypto = normalized.endsWith("USDT") || normalized.endsWith("BTC");
  const isForex = normalized.length === 6 && !isCrypto && /^(EUR|GBP|USD|JPY|AUD|CAD|CHF|NZD){2}$/.test(normalized);
  return {
    symbol: normalized || "BTCUSDT",
    display: isCrypto
      ? normalized.replace(/(USDT|BTC)$/, "/$1")
      : isForex
      ? `${normalized.slice(0, 3)}/${normalized.slice(3)}`
      : normalized || "BTC/USDT",
    name: normalized || "Custom Market",
    assetClass: isCrypto ? "crypto" : isForex ? "forex" : "stock",
    basePrice: isForex ? 1.12 : isCrypto ? 100 : 120,
    volatility: isForex ? 0.006 : isCrypto ? 0.04 : 0.022,
    decimals: isForex ? 4 : 2,
    binanceSymbol: isCrypto ? normalized : undefined,
    twelveDataSymbol: isForex ? `${normalized.slice(0, 3)}/${normalized.slice(3)}` : normalized,
    finnhubSymbol: normalized,
    alphaVantageSymbol: isCrypto ? normalized.replace(/USDT$/, "") : normalized,
  };
}
