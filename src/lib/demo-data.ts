import type {
  Candle,
  FootprintLevel,
  NewsArticle,
  NewsResponse,
  OrderBook,
  OrderBookLevel,
  OrderFlowData,
  Quote,
  SymbolInfo,
  Timeframe,
  WhalePrint,
} from "./types";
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

export function generateDemoOrderFlow(info: SymbolInfo, midPrice?: number): OrderFlowData {
  const quote = generateDemoQuote(info);
  const mid = midPrice ?? quote.price;
  const rng = createRng(hashString(`flow:${info.symbol}:${Math.floor(Date.now() / 6000)}`));

  const bullBias = quote.changePercent >= 0 ? 0.56 : 0.44;
  const buyVolumeRatio = Math.max(0.28, Math.min(0.74, bullBias + (rng() - 0.5) * 0.14));
  const totalVol = info.assetClass === "crypto" ? 1850 + rng() * 1400 : 145000 + rng() * 90000;
  const buyVolume = totalVol * buyVolumeRatio;
  const sellVolume = totalVol - buyVolume;
  const netDelta = buyVolume - sellVolume;
  const imbalance = Math.max(-0.85, Math.min(0.85, (buyVolumeRatio - 0.5) * 2.4 + (rng() - 0.5) * 0.25));

  const cvdSeries: number[] = [];
  let running = 0;
  for (let i = 0; i < 32; i++) {
    const step = ((rng() - 0.48) + (buyVolumeRatio - 0.5) * 0.9) * (totalVol * 0.06);
    running += step;
    cvdSeries.push(roundTo(running, 2));
  }
  const cvdSlope = cvdSeries.length >= 2
    ? Math.max(-1, Math.min(1, (cvdSeries.at(-1)! - cvdSeries[0]) / Math.max(1, totalVol * 0.4)))
    : 0;

  const stepPx = Math.max(1 / 10 ** info.decimals, mid * 0.0014);
  const footprint: FootprintLevel[] = [];
  for (let i = 4; i >= -4; i--) {
    const price = roundTo(mid + i * stepPx, info.decimals);
    const bVol = roundTo((40 + rng() * 180) * (i <= 0 ? 1.25 : 0.8) * (buyVolumeRatio + 0.3), 2);
    const sVol = roundTo((40 + rng() * 180) * (i >= 0 ? 1.25 : 0.8) * (1.3 - buyVolumeRatio), 2);
    footprint.push({ price, buyVol: bVol, sellVol: sVol, delta: roundTo(bVol - sVol, 2) });
  }

  const whalePrints: WhalePrint[] = [];
  const now = Date.now();
  for (let i = 0; i < 10; i++) {
    const side: "buy" | "sell" = rng() < buyVolumeRatio ? "buy" : "sell";
    const px = roundTo(mid * (1 + (rng() - 0.5) * 0.002), info.decimals);
    const size = roundTo((0.8 + rng() * 6.5) * (info.basePrice > 1000 ? 1 : 45), 3);
    whalePrints.push({
      id: `wp_${i}`,
      time: now - i * (3500 + Math.floor(rng() * 8000)),
      price: px,
      size,
      usdValue: roundTo(px * size, 0),
      side,
    });
  }

  return {
    symbol: info.symbol,
    buyVolume: roundTo(buyVolume, 2),
    sellVolume: roundTo(sellVolume, 2),
    buyVolumeRatio: roundTo(buyVolumeRatio, 4),
    netDelta: roundTo(netDelta, 2),
    imbalance: roundTo(imbalance, 3),
    cvdSlope: roundTo(cvdSlope, 3),
    cvdSeries,
    footprint,
    whalePrints,
    source: "Simulated Demo",
    isLive: false,
    updatedAt: now,
  };
}

export function generateDemoNews(info: SymbolInfo): NewsResponse {
  const now = Date.now();
  const baseName = info.name;
  const templates: { title: string; source: string; sentiment: NewsArticle["sentiment"]; score: number }[] = [
    {
      title: `${baseName} (${info.display}) sees steady institutional liquidity inflow ahead of macro data`,
      source: "Simulated Wire",
      sentiment: "bullish",
      score: 0.45,
    },
    {
      title: `Order flow desk notes balanced positioning on ${info.display} near key intraday level`,
      source: "Simulated Wire",
      sentiment: "neutral",
      score: 0.02,
    },
    {
      title: `Volatility compresses across ${info.assetClass} leaders as traders await breakout catalyst`,
      source: "Simulated Wire",
      sentiment: "neutral",
      score: 0.08,
    },
    {
      title: `Short-term profit taking trims upside momentum in ${info.display} during session open`,
      source: "Simulated Wire",
      sentiment: "bearish",
      score: -0.32,
    },
  ];
  const articles: NewsArticle[] = templates.map((t, i) => ({
    id: `demo-news-${info.symbol}-${i}`,
    title: t.title,
    source: t.source,
    url: "#",
    publishedAt: now - (i + 1) * 28 * 60 * 1000,
    sentiment: t.sentiment,
    score: t.score,
    summary: "Demo placeholder headline shown while free RSS/News APIs are unreachable from this sandbox.",
  }));
  const avg = articles.reduce((s, a) => s + a.score, 0) / articles.length;
  return {
    symbol: info.symbol,
    articles,
    sentimentScore: roundTo(avg, 3),
    sentimentLabel: avg > 0.12 ? "Bullish" : avg < -0.12 ? "Bearish" : "Neutral",
    sourcesUsed: ["Simulated Demo"],
    isLive: false,
    updatedAt: now,
  };
}
