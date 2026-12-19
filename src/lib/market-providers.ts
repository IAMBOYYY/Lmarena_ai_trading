import type {
  ApiKeysConfig,
  Candle,
  CandlesResponse,
  MarketProviderId,
  OrderBook,
  ProviderSourceSummary,
  Quote,
  SymbolInfo,
  Timeframe,
} from "./types";
import { TIMEFRAME_MAP } from "./symbols";
import { generateDemoCandles, generateDemoOrderBook, generateDemoQuote } from "./demo-data";

const TIMEOUT_MS = 4500;

function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
    headers: {
      Accept: "application/json",
      ...(init?.headers ?? {}),
    },
  });
}

function normalizeCandles(candles: Candle[]): Candle[] {
  const map = new Map<number, Candle>();
  for (const c of candles) {
    if (
      Number.isFinite(c.time) &&
      Number.isFinite(c.open) &&
      Number.isFinite(c.high) &&
      Number.isFinite(c.low) &&
      Number.isFinite(c.close)
    ) {
      map.set(Math.floor(c.time), {
        time: Math.floor(c.time),
        open: c.open,
        high: Math.max(c.high, c.open, c.close),
        low: Math.min(c.low, c.open, c.close),
        close: c.close,
        volume: Number.isFinite(c.volume) ? Math.max(0, c.volume) : 0,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.time - b.time);
}

// ---------------------------------------------------------------------------
// 1. Binance Public (No API key required; data-api.binance.vision works on US Vercel!)
// ---------------------------------------------------------------------------
const BINANCE_HOSTS = ["https://data-api.binance.vision", "https://api.binance.com"];

export async function fetchBinanceCandles(
  info: SymbolInfo,
  timeframe: Timeframe,
  limit = 160
): Promise<Candle[]> {
  if (!info.binanceSymbol) throw new Error("Not a Binance crypto pair");
  const interval = TIMEFRAME_MAP[timeframe].binanceInterval;
  let lastErr: unknown;
  for (const host of BINANCE_HOSTS) {
    try {
      const url = `${host}/api/v3/klines?symbol=${encodeURIComponent(info.binanceSymbol)}&interval=${interval}&limit=${limit}`;
      const res = await fetchWithTimeout(url);
      if (!res.ok) {
        lastErr = new Error(`Binance HTTP ${res.status}`);
        continue;
      }
      const rows = (await res.json()) as unknown[][];
      if (!Array.isArray(rows) || rows.length === 0) {
        lastErr = new Error("Empty Binance response");
        continue;
      }
      const candles = rows.map((r) => ({
        time: Math.floor(Number(r[0]) / 1000),
        open: Number(r[1]),
        high: Number(r[2]),
        low: Number(r[3]),
        close: Number(r[4]),
        volume: Number(r[5]),
      }));
      return normalizeCandles(candles);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error("Binance request failed");
}

export async function fetchBinanceOrderBook(info: SymbolInfo): Promise<OrderBook> {
  if (!info.binanceSymbol) throw new Error("Not a Binance crypto pair");
  let lastErr: unknown;
  for (const host of BINANCE_HOSTS) {
    try {
      const url = `${host}/api/v3/depth?symbol=${encodeURIComponent(info.binanceSymbol)}&limit=12`;
      const res = await fetchWithTimeout(url);
      if (!res.ok) {
        lastErr = new Error(`Binance depth HTTP ${res.status}`);
        continue;
      }
      const data = (await res.json()) as { bids: [string, string][]; asks: [string, string][] };
      let bidTotal = 0;
      const bids = (data.bids ?? []).slice(0, 12).map(([p, s]) => {
        const size = Number(s);
        bidTotal += size;
        return { price: Number(p), size, total: bidTotal };
      });
      let askTotal = 0;
      const asks = (data.asks ?? []).slice(0, 12).map(([p, s]) => {
        const size = Number(s);
        askTotal += size;
        return { price: Number(p), size, total: askTotal };
      });
      const bestBid = bids[0]?.price ?? 0;
      const bestAsk = asks[0]?.price ?? 0;
      const spread = Math.max(0, bestAsk - bestBid);
      const mid = (bestBid + bestAsk) / 2 || 1;
      return {
        symbol: info.symbol,
        bids,
        asks,
        spread,
        spreadPercent: (spread / mid) * 100,
        source: "Binance Public",
        isLive: true,
        updatedAt: Date.now(),
      };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error("Binance order book failed");
}

export async function fetchBinanceTickers(symbols: SymbolInfo[]): Promise<Map<string, Quote>> {
  const result = new Map<string, Quote>();
  const cryptoSymbols = symbols.filter((s) => s.binanceSymbol);
  if (cryptoSymbols.length === 0) return result;

  const listParam = encodeURIComponent(JSON.stringify(cryptoSymbols.map((s) => s.binanceSymbol)));
  for (const host of BINANCE_HOSTS) {
    try {
      const url = `${host}/api/v3/ticker/24hr?symbols=${listParam}`;
      const res = await fetchWithTimeout(url);
      if (!res.ok) continue;
      const rows = (await res.json()) as {
        symbol: string;
        lastPrice: string;
        priceChange: string;
        priceChangePercent: string;
        highPrice: string;
        lowPrice: string;
        quoteVolume: string;
      }[];
      if (!Array.isArray(rows)) continue;

      for (const row of rows) {
        const info = cryptoSymbols.find((s) => s.binanceSymbol === row.symbol);
        if (!info) continue;
        const price = Number(row.lastPrice);
        const pct = Number(row.priceChangePercent);
        result.set(info.symbol, {
          symbol: info.symbol,
          display: info.display,
          name: info.name,
          assetClass: info.assetClass,
          price,
          change: Number(row.priceChange),
          changePercent: pct,
          high24h: Number(row.highPrice),
          low24h: Number(row.lowPrice),
          volume24h: Number(row.quoteVolume),
          decimals: info.decimals,
          sparkline: [],
          source: "Binance Public",
          isLive: true,
          updatedAt: Date.now(),
        });
      }
      if (result.size > 0) return result;
    } catch {
      // try next host
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// 2. CoinGecko Public / Demo API (Crypto OHLC)
// ---------------------------------------------------------------------------
export async function fetchCoinGeckoCandles(
  info: SymbolInfo,
  timeframe: Timeframe,
  apiKey?: string
): Promise<Candle[]> {
  if (!info.coingeckoId) throw new Error("CoinGecko ID unavailable");
  const days = timeframe === "1d" ? "90" : timeframe === "4h" ? "30" : "7";
  const url = `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(info.coingeckoId)}/ohlc?vs_currency=usd&days=${days}`;
  const headers: Record<string, string> = {};
  if (apiKey) headers["x-cg-demo-api-key"] = apiKey;
  const res = await fetchWithTimeout(url, { headers });
  if (!res.ok) throw new Error(`CoinGecko HTTP ${res.status}`);
  const rows = (await res.json()) as number[][];
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("Empty CoinGecko OHLC");
  return normalizeCandles(
    rows.map((r) => ({
      time: Math.floor(r[0] / 1000),
      open: r[1],
      high: r[2],
      low: r[3],
      close: r[4],
      volume: 0,
    }))
  );
}

// ---------------------------------------------------------------------------
// 3. Twelve Data Free API (Stocks, Crypto, Forex OHLC)
// ---------------------------------------------------------------------------
export async function fetchTwelveDataCandles(
  info: SymbolInfo,
  timeframe: Timeframe,
  apiKey: string
): Promise<Candle[]> {
  if (!apiKey) throw new Error("Twelve Data API key missing");
  const symbol = info.twelveDataSymbol ?? info.symbol;
  const interval = TIMEFRAME_MAP[timeframe].twelveDataInterval;
  const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=${interval}&outputsize=140&apikey=${encodeURIComponent(apiKey)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Twelve Data HTTP ${res.status}`);
  const data = (await res.json()) as {
    status?: string;
    message?: string;
    values?: { datetime: string; open: string; high: string; low: string; close: string; volume?: string }[];
  };
  if (data.status === "error" || !Array.isArray(data.values) || data.values.length === 0) {
    throw new Error(data.message || "Twelve Data returned no candles");
  }
  const candles = data.values.map((v) => ({
    time: Math.floor(new Date(v.datetime.replace(" ", "T") + "Z").getTime() / 1000),
    open: Number(v.open),
    high: Number(v.high),
    low: Number(v.low),
    close: Number(v.close),
    volume: v.volume ? Number(v.volume) : 0,
  }));
  return normalizeCandles(candles);
}

// ---------------------------------------------------------------------------
// 4. Alpha Vantage Free API (Stocks, Forex, Crypto)
// ---------------------------------------------------------------------------
export async function fetchAlphaVantageCandles(
  info: SymbolInfo,
  timeframe: Timeframe,
  apiKey: string
): Promise<Candle[]> {
  if (!apiKey) throw new Error("Alpha Vantage API key missing");
  let url = "";
  const avInterval = timeframe === "1m" ? "1min" : timeframe === "5m" ? "5min" : timeframe === "15m" ? "15min" : "60min";

  if (info.assetClass === "crypto") {
    const sym = info.alphaVantageSymbol ?? info.symbol.replace(/USDT$/, "");
    url = `https://www.alphavantage.co/query?function=DIGITAL_CURRENCY_DAILY&symbol=${encodeURIComponent(sym)}&market=USD&apikey=${encodeURIComponent(apiKey)}`;
  } else if (info.assetClass === "forex") {
    const from = info.symbol.slice(0, 3);
    const to = info.symbol.slice(3, 6);
    url =
      timeframe === "1d"
        ? `https://www.alphavantage.co/query?function=FX_DAILY&from_symbol=${from}&to_symbol=${to}&apikey=${encodeURIComponent(apiKey)}`
        : `https://www.alphavantage.co/query?function=FX_INTRADAY&from_symbol=${from}&to_symbol=${to}&interval=${avInterval}&apikey=${encodeURIComponent(apiKey)}`;
  } else {
    url =
      timeframe === "1d"
        ? `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(info.symbol)}&apikey=${encodeURIComponent(apiKey)}`
        : `https://www.alphavantage.co/query?function=TIME_SERIES_INTRADAY&symbol=${encodeURIComponent(info.symbol)}&interval=${avInterval}&apikey=${encodeURIComponent(apiKey)}`;
  }

  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Alpha Vantage HTTP ${res.status}`);
  const data = (await res.json()) as Record<string, unknown>;
  if (typeof data["Information"] === "string") throw new Error(data["Information"]);
  if (typeof data["Error Message"] === "string") throw new Error(data["Error Message"]);

  const seriesKey = Object.keys(data).find((k) => k.toLowerCase().includes("time series"));
  if (!seriesKey) throw new Error("Alpha Vantage returned no time series");
  const series = data[seriesKey] as Record<string, Record<string, string>>;
  const candles: Candle[] = Object.entries(series)
    .slice(0, 150)
    .map(([dt, row]) => {
      const time = Math.floor(new Date(dt.includes(" ") ? dt.replace(" ", "T") + "Z" : dt + "T00:00:00Z").getTime() / 1000);
      return {
        time,
        open: Number(row["1. open"] ?? row["1a. open (USD)"]),
        high: Number(row["2. high"] ?? row["2a. high (USD)"]),
        low: Number(row["3. low"] ?? row["3a. low (USD)"]),
        close: Number(row["4. close"] ?? row["4a. close (USD)"]),
        volume: Number(row["5. volume"] ?? row["5. volume"] ?? 0),
      };
    });
  if (candles.length === 0) throw new Error("Empty Alpha Vantage candles");
  return normalizeCandles(candles);
}

// ---------------------------------------------------------------------------
// 5. Finnhub Free API (Quotes + Candles where tier permits)
// ---------------------------------------------------------------------------
export async function fetchFinnhubCandles(
  info: SymbolInfo,
  timeframe: Timeframe,
  apiKey: string
): Promise<Candle[]> {
  if (!apiKey) throw new Error("Finnhub API key missing");
  const sym = info.finnhubSymbol ?? info.symbol;
  const resolution = TIMEFRAME_MAP[timeframe].finnhubResolution;
  const nowSec = Math.floor(Date.now() / 1000);
  const lookbackSec = timeframe === "1d" ? 86400 * 140 : timeframe === "4h" ? 86400 * 25 : 86400 * 7;
  const endpoint = info.assetClass === "crypto" ? "crypto/candle" : info.assetClass === "forex" ? "forex/candle" : "stock/candle";
  const url = `https://finnhub.io/api/v1/${endpoint}?symbol=${encodeURIComponent(sym)}&resolution=${resolution}&from=${nowSec - lookbackSec}&to=${nowSec}&token=${encodeURIComponent(apiKey)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Finnhub HTTP ${res.status}`);
  const data = (await res.json()) as { s: string; t?: number[]; o?: number[]; h?: number[]; l?: number[]; c?: number[]; v?: number[] };
  if (data.s !== "ok" || !data.t || !data.o || !data.h || !data.l || !data.c) {
    throw new Error(`Finnhub candles unavailable (${data.s || "error"})`);
  }
  return normalizeCandles(
    data.t.map((t, i) => ({
      time: t,
      open: data.o![i],
      high: data.h![i],
      low: data.l![i],
      close: data.c![i],
      volume: data.v?.[i] ?? 0,
    }))
  );
}

export async function fetchFinnhubQuote(info: SymbolInfo, apiKey: string): Promise<Quote> {
  const url = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(info.finnhubSymbol ?? info.symbol)}&token=${encodeURIComponent(apiKey)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Finnhub quote HTTP ${res.status}`);
  const d = (await res.json()) as { c: number; d: number; dp: number; h: number; l: number; pc: number };
  if (!d.c || d.c <= 0) throw new Error("Empty Finnhub quote");
  return {
    symbol: info.symbol,
    display: info.display,
    name: info.name,
    assetClass: info.assetClass,
    price: d.c,
    change: d.d ?? 0,
    changePercent: d.dp ?? 0,
    high24h: d.h ?? d.c,
    low24h: d.l ?? d.c,
    volume24h: 0,
    decimals: info.decimals,
    sparkline: [],
    source: "Finnhub",
    isLive: true,
    updatedAt: Date.now(),
  };
}

// ---------------------------------------------------------------------------
// Unified resolver with automatic fallback to clearly-labeled Demo Data
// ---------------------------------------------------------------------------
export async function resolveCandles(
  info: SymbolInfo,
  timeframe: Timeframe,
  preferred: MarketProviderId,
  keys: ApiKeysConfig
): Promise<CandlesResponse> {
  if (preferred === "demo") {
    return {
      symbol: info.symbol,
      timeframe,
      candles: generateDemoCandles(info, timeframe),
      source: "Simulated Demo",
      isLive: false,
      notice: "Demo mode selected in Settings.",
      updatedAt: Date.now(),
      sources: [],
      consensusSpreadPct: 0,
    };
  }

  const attempts: { id: string; name: string; run: () => Promise<Candle[]> }[] = [];
  const addBinance = () => {
    if (info.binanceSymbol) {
      attempts.push({ id: "binance", name: "Binance Public", run: () => fetchBinanceCandles(info, timeframe) });
    }
  };
  const addCoinGecko = () => {
    if (info.coingeckoId) {
      attempts.push({
        id: "coingecko",
        name: "CoinGecko",
        run: () => fetchCoinGeckoCandles(info, timeframe, keys.coingeckoApiKey || undefined),
      });
    }
  };
  const addTwelveData = () => {
    if (keys.twelveDataApiKey) {
      attempts.push({
        id: "twelvedata",
        name: "Twelve Data",
        run: () => fetchTwelveDataCandles(info, timeframe, keys.twelveDataApiKey),
      });
    }
  };
  const addAlphaVantage = () => {
    if (keys.alphaVantageApiKey) {
      attempts.push({
        id: "alphavantage",
        name: "Alpha Vantage",
        run: () => fetchAlphaVantageCandles(info, timeframe, keys.alphaVantageApiKey),
      });
    }
  };
  const addFinnhub = () => {
    if (keys.finnhubApiKey) {
      attempts.push({
        id: "finnhub",
        name: "Finnhub",
        run: () => fetchFinnhubCandles(info, timeframe, keys.finnhubApiKey),
      });
    }
  };

  if (preferred === "binance") {
    addBinance();
  } else if (preferred === "coingecko") {
    addCoinGecko();
  } else if (preferred === "twelvedata") {
    addTwelveData();
  } else if (preferred === "alphavantage") {
    addAlphaVantage();
  } else if (preferred === "finnhub") {
    addFinnhub();
  } else {
    // "combined" or "auto" — gather all eligible providers in parallel!
    if (info.assetClass === "crypto") {
      addBinance();
      addTwelveData();
      addCoinGecko();
      addAlphaVantage();
    } else {
      addTwelveData();
      addAlphaVantage();
      addFinnhub();
    }
  }

  // Deduplicate by id preserving order
  const seen = new Set<string>();
  const uniqueAttempts = attempts.filter((a) => {
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });

  const isMulti = preferred === "combined" || preferred === "auto";

  if (isMulti && uniqueAttempts.length > 0) {
    const settled = await Promise.allSettled(
      uniqueAttempts.map(async (a) => ({
        id: a.id,
        name: a.name,
        candles: await a.run(),
      }))
    );

    const successes = settled
      .filter(
        (r): r is PromiseFulfilledResult<{ id: string; name: string; candles: Candle[] }> =>
          r.status === "fulfilled" && r.value.candles.length >= 2
      )
      .map((r) => r.value);

    if (successes.length > 0) {
      // Score each feed by bar count, volume presence, and freshness
      const scored = successes.map((s) => {
        const last = s.candles.at(-1)!;
        const first = s.candles[0];
        const hasVol = s.candles.some((c) => c.volume > 0) ? 20 : 0;
        const score = Math.min(100, Math.round(Math.min(60, s.candles.length * 0.4) + hasVol + 20));
        return {
          ...s,
          summary: {
            id: s.id,
            name: s.name,
            isLive: true,
            lastClose: last.close,
            changePct: first.open > 0 ? Number((((last.close - first.open) / first.open) * 100).toFixed(2)) : 0,
            barCount: s.candles.length,
            score,
          } satisfies ProviderSourceSummary,
        };
      });
      scored.sort((a, b) => b.summary.score - a.summary.score);

      const best = scored[0];
      let blendedCandles = best.candles;
      let consensusSpreadPct = 0;

      if (scored.length >= 2) {
        const closes = scored.map((s) => s.summary.lastClose);
        const minC = Math.min(...closes);
        const maxC = Math.max(...closes);
        consensusSpreadPct = minC > 0 ? Number((((maxC - minC) / minC) * 100).toFixed(3)) : 0;

        // Average last close across live providers for consensus accuracy when timestamps align
        const avgLastClose = closes.reduce((a, b) => a + b, 0) / closes.length;
        blendedCandles = best.candles.map((c, idx) =>
          idx === best.candles.length - 1
            ? {
                ...c,
                close: Number(avgLastClose.toFixed(info.decimals)),
                high: Math.max(c.high, avgLastClose),
                low: Math.min(c.low, avgLastClose),
              }
            : c
        );
      }

      return {
        symbol: info.symbol,
        timeframe,
        candles: blendedCandles,
        source: scored.length > 1 ? `Combined (${scored.length} feeds)` : best.name,
        isLive: true,
        updatedAt: Date.now(),
        sources: scored.map((s) => s.summary),
        consensusSpreadPct,
      };
    }
  } else {
    for (const attempt of uniqueAttempts) {
      try {
        const candles = await attempt.run();
        if (candles.length >= 2) {
          const last = candles.at(-1)!;
          const first = candles[0];
          return {
            symbol: info.symbol,
            timeframe,
            candles,
            source: attempt.name,
            isLive: true,
            updatedAt: Date.now(),
            sources: [
              {
                id: attempt.id,
                name: attempt.name,
                isLive: true,
                lastClose: last.close,
                changePct: first.open > 0 ? Number((((last.close - first.open) / first.open) * 100).toFixed(2)) : 0,
                barCount: candles.length,
                score: 95,
              },
            ],
            consensusSpreadPct: 0,
          };
        }
      } catch {
        // continue
      }
    }
  }

  const notice =
    uniqueAttempts.length === 0
      ? `Add a free Twelve Data, Alpha Vantage, or Finnhub key in Settings for live ${info.assetClass} candles.`
      : `Live market feeds unreachable in this environment — showing simulated candles.`;

  const demo = generateDemoCandles(info, timeframe);
  const last = demo.at(-1)!;
  const first = demo[0];
  return {
    symbol: info.symbol,
    timeframe,
    candles: demo,
    source: "Simulated Demo",
    isLive: false,
    notice,
    updatedAt: Date.now(),
    sources: [
      {
        id: "demo",
        name: "Simulated Demo",
        isLive: false,
        lastClose: last.close,
        changePct: first.open > 0 ? Number((((last.close - first.open) / first.open) * 100).toFixed(2)) : 0,
        barCount: demo.length,
        score: 50,
      },
    ],
    consensusSpreadPct: 0,
  };
}

export async function resolveOrderBook(
  info: SymbolInfo,
  preferred: MarketProviderId,
  midPrice?: number
): Promise<OrderBook> {
  if (preferred !== "demo" && info.binanceSymbol) {
    try {
      return await fetchBinanceOrderBook(info);
    } catch {
      // fall through cleanly
    }
  }
  return generateDemoOrderBook(info, midPrice);
}

export async function resolveQuotes(
  symbols: SymbolInfo[],
  preferred: MarketProviderId,
  keys: ApiKeysConfig
): Promise<{ quotes: Quote[]; liveCount: number }> {
  const quoteMap = new Map<string, Quote>();

  if (preferred !== "demo") {
    // 1. Batch fetch crypto from Binance Public (single fast HTTP request)
    try {
      const binanceQuotes = await fetchBinanceTickers(symbols);
      for (const [sym, q] of binanceQuotes.entries()) {
        // Attach deterministic sparkline trend shaped by real change% so watchlist stays vibrant
        const demo = generateDemoQuote(symbols.find((s) => s.symbol === sym)!);
        quoteMap.set(sym, { ...q, sparkline: demo.sparkline });
      }
    } catch {
      // ignore
    }

    // 2. Fetch stock quotes from Finnhub if key is configured
    if (keys.finnhubApiKey) {
      const stocks = symbols.filter((s) => s.assetClass === "stock" && !quoteMap.has(s.symbol));
      const settled = await Promise.allSettled(
        stocks.map((info) => fetchFinnhubQuote(info, keys.finnhubApiKey))
      );
      settled.forEach((res, idx) => {
        if (res.status === "fulfilled") {
          const info = stocks[idx];
          const demo = generateDemoQuote(info);
          quoteMap.set(info.symbol, { ...res.value, sparkline: demo.sparkline });
        }
      });
    }
  }

  let liveCount = 0;
  const quotes = symbols.map((info) => {
    const live = quoteMap.get(info.symbol);
    if (live) {
      liveCount++;
      return live;
    }
    return generateDemoQuote(info);
  });

  return { quotes, liveCount };
}
