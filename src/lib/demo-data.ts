import type { Candle, OrderBook, OrderBookLevel, Quote, SymbolInfo, Timeframe } from "./types";
import { TIMEFRAME_MAP } from "./symbols";

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// Fast deterministic PRNG (mulberry32)
function createRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function generateDemoCandles(
  info: SymbolInfo,
  timeframe: Timeframe,
  count = 160
): Candle[] {
  const tf = TIMEFRAME_MAP[timeframe] ?? TIMEFRAME_MAP["1h"];
  const nowSec = Math.floor(Date.now() / 1000);
  const alignedEnd = Math.floor(nowSec / tf.seconds) * tf.seconds;
  const startSec = alignedEnd - (count - 1) * tf.seconds;

  // Scale daily volatility to bar volatility
  const barsPerDay = 86400 / tf.seconds;
  const barVol = info.volatility / Math.sqrt(barsPerDay);
  const seed = hashString(`${info.symbol}:${timeframe}:apex-v1`);
  const rng = createRng(seed);

  // Build coherent path with subtle trend waves so charts look genuinely realistic
  const prices: number[] = [];
  let p = info.basePrice * (0.94 + rng() * 0.12);
  const phaseA = rng() * Math.PI * 2;
  const phaseB = rng() * Math.PI * 2;

  for (let i = 0; i < count; i++) {
    const wave =
      Math.sin(i / 18 + phaseA) * barVol * 0.35 +
      Math.cos(i / 7 + phaseB) * barVol * 0.2;
    const meanRevert = (info.basePrice - p) / info.basePrice * 0.025;
    const shock = (rng() + rng() + rng() - 1.5) * barVol * 1.15;
    p = Math.max(info.basePrice * 0.55, p * (1 + wave + meanRevert + shock));
    prices.push(p);
  }

  const candles: Candle[] = [];
  for (let i = 0; i < count; i++) {
    const time = startSec + i * tf.seconds;
    const open = i === 0 ? prices[0] * (1 + (rng() - 0.5) * barVol * 0.6) : candles[i - 1].close;
    let close = prices[i];

    // Add gentle live micro-movement to the very latest candle so polling feels alive
    if (i === count - 1) {
      const liveTick = Math.sin(Date.now() / 3200 + hashString(info.symbol)) * barVol * 0.38;
      close = close * (1 + liveTick);
    }

    const bodyMax = Math.max(open, close);
    const bodyMin = Math.min(open, close);
    const wickUp = Math.abs(rng() * rng()) * barVol * info.basePrice * 1.9;
    const wickDown = Math.abs(rng() * rng()) * barVol * info.basePrice * 1.9;
    const high = bodyMax + wickUp;
    const low = Math.max(bodyMin * 0.9, bodyMin - wickDown);

    const bodySize = Math.abs(close - open) / info.basePrice;
    const baseVol = info.assetClass === "crypto" ? 42000 : info.assetClass === "stock" ? 1800000 : 120000;
    const volume = Math.max(
      1,
      baseVol * (0.45 + rng() * 1.15 + (bodySize / Math.max(barVol, 0.0001)) * 0.85)
    );

    candles.push({
      time,
      open: roundTo(open, info.decimals),
      high: roundTo(high, info.decimals),
      low: roundTo(low, info.decimals),
      close: roundTo(close, info.decimals),
      volume: roundTo(volume, info.assetClass === "crypto" ? 2 : 0),
    });
  }

  return candles;
}

export function generateDemoQuote(info: SymbolInfo): Quote {
  // Use the exact same count=160 as generateDemoCandles so watchlist prices
  // and chart last-close prices always match to the penny in Demo Mode.
  const allCandles = generateDemoCandles(info, "1h", 160);
  const candles = allCandles.slice(-25);
  const latest = candles[candles.length - 1];
  const prev = candles[0];
  const change = latest.close - prev.close;
  const changePercent = prev.close ? (change / prev.close) * 100 : 0;
  const high24h = Math.max(...candles.map((c) => c.high));
  const low24h = Math.min(...candles.map((c) => c.low));
  const volume24h = candles.reduce((sum, c) => sum + c.volume, 0);

  return {
    symbol: info.symbol,
    display: info.display,
    name: info.name,
    assetClass: info.assetClass,
    price: latest.close,
    change: roundTo(change, info.decimals),
    changePercent: roundTo(changePercent, 2),
    high24h: roundTo(high24h, info.decimals),
    low24h: roundTo(low24h, info.decimals),
    volume24h: roundTo(volume24h, 2),
    decimals: info.decimals,
    sparkline: candles.slice(-24).map((c) => c.close),
    source: "Simulated Demo",
    isLive: false,
    updatedAt: Date.now(),
  };
}

export function generateDemoOrderBook(info: SymbolInfo, midPrice?: number): OrderBook {
  const mid = midPrice ?? generateDemoQuote(info).price;
  const tick = 1 / 10 ** info.decimals;
  const step = Math.max(tick, mid * (info.assetClass === "forex" ? 0.0001 : 0.00035));
  const rng = createRng(hashString(`${info.symbol}:${Math.floor(Date.now() / 4000)}`));

  const bids: OrderBookLevel[] = [];
  const asks: OrderBookLevel[] = [];

  let bidTotal = 0;
  let askTotal = 0;
  const levels = 12;

  for (let i = 1; i <= levels; i++) {
    const bidSize = roundTo((0.4 + rng() * 3.8) * (info.basePrice < 50 ? 1200 : 4), 2);
    bidTotal += bidSize;
    bids.push({
      price: roundTo(mid - step * i, info.decimals),
      size: bidSize,
      total: roundTo(bidTotal, 2),
    });

    const askSize = roundTo((0.4 + rng() * 3.8) * (info.basePrice < 50 ? 1200 : 4), 2);
    askTotal += askSize;
    asks.push({
      price: roundTo(mid + step * i, info.decimals),
      size: askSize,
      total: roundTo(askTotal, 2),
    });
  }

  const bestBid = bids[0]?.price ?? mid;
  const bestAsk = asks[0]?.price ?? mid;
  const spread = Math.max(0, bestAsk - bestBid);

  return {
    symbol: info.symbol,
    bids,
    asks,
    spread: roundTo(spread, info.decimals),
    spreadPercent: mid > 0 ? roundTo((spread / mid) * 100, 4) : 0,
    source: "Simulated Demo",
    isLive: false,
    updatedAt: Date.now(),
  };
}
