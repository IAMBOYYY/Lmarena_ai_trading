import type { Candle, TechnicalSignal } from "./types";

export interface SeriesPoint {
  time: number;
  value: number;
}

export function calcSMA(candles: Candle[], period: number): SeriesPoint[] {
  const result: SeriesPoint[] = [];
  if (candles.length < period) return result;
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) sum -= candles[i - period].close;
    if (i >= period - 1) {
      result.push({ time: candles[i].time, value: sum / period });
    }
  }
  return result;
}

export function calcEMA(candles: Candle[], period: number): SeriesPoint[] {
  const result: SeriesPoint[] = [];
  if (candles.length < period) return result;
  const k = 2 / (period + 1);
  let ema = 0;
  for (let i = 0; i < period; i++) {
    ema += candles[i].close;
  }
  ema /= period;
  result.push({ time: candles[period - 1].time, value: ema });
  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    result.push({ time: candles[i].time, value: ema });
  }
  return result;
}

export function calcEMAValues(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let ema = 0;
  for (let i = 0; i < period; i++) ema += values[i];
  ema /= period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

export function calcBollingerBands(
  candles: Candle[],
  period = 20,
  stdDevMult = 2
): { upper: SeriesPoint[]; middle: SeriesPoint[]; lower: SeriesPoint[] } {
  const upper: SeriesPoint[] = [];
  const middle: SeriesPoint[] = [];
  const lower: SeriesPoint[] = [];
  if (candles.length < period) return { upper, middle, lower };

  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1);
    const mean = slice.reduce((s, c) => s + c.close, 0) / period;
    const variance = slice.reduce((s, c) => s + (c.close - mean) ** 2, 0) / period;
    const sd = Math.sqrt(variance);
    const time = candles[i].time;
    middle.push({ time, value: mean });
    upper.push({ time, value: mean + stdDevMult * sd });
    lower.push({ time, value: mean - stdDevMult * sd });
  }
  return { upper, middle, lower };
}

export function calcRSI(candles: Candle[], period = 14): SeriesPoint[] {
  const result: SeriesPoint[] = [];
  if (candles.length <= period) return result;

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  const firstRs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  result.push({
    time: candles[period].time,
    value: avgLoss === 0 ? 100 : 100 - 100 / (1 + firstRs),
  });

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    result.push({ time: candles[i].time, value: rsi });
  }
  return result;
}

export function calcMACD(candles: Candle[], fast = 12, slow = 26, signalPeriod = 9) {
  const closes = candles.map((c) => c.close);
  const emaFast = calcEMAValues(closes, fast);
  const emaSlow = calcEMAValues(closes, slow);

  const macdLine: number[] = [];
  const times: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const f = emaFast[i];
    const s = emaSlow[i];
    if (f !== null && s !== null) {
      macdLine.push(f - s);
      times.push(candles[i].time);
    }
  }
  const signalLine = calcEMAValues(macdLine, signalPeriod);
  const out: { time: number; macd: number; signal: number; histogram: number }[] = [];
  for (let i = 0; i < macdLine.length; i++) {
    const sig = signalLine[i];
    if (sig !== null) {
      out.push({
        time: times[i],
        macd: macdLine[i],
        signal: sig,
        histogram: macdLine[i] - sig,
      });
    }
  }
  return out;
}

export function calcATR(candles: Candle[], period = 14): number | null {
  if (candles.length <= period) return null;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose));
    trs.push(tr);
  }
  const recent = trs.slice(-period);
  return recent.reduce((a, b) => a + b, 0) / recent.length;
}

export function computeTechnicalSignal(candles: Candle[]): TechnicalSignal {
  if (candles.length < 2) {
    return {
      signal: "HOLD",
      score: 0,
      confidence: 20,
      trend: "Sideways",
      rsi14: null,
      ema9: null,
      ema21: null,
      sma50: null,
      macd: null,
      bollinger: null,
      atr14: null,
      support: 0,
      resistance: 0,
      reasons: [{ label: "Insufficient data", impact: "neutral", detail: "Waiting for more candles." }],
    };
  }

  const last = candles[candles.length - 1];
  const price = last.close;
  const ema9Series = calcEMA(candles, 9);
  const ema21Series = calcEMA(candles, 21);
  const sma50Series = calcSMA(candles, 50);
  const rsiSeries = calcRSI(candles, 14);
  const bb = calcBollingerBands(candles, 20, 2);
  const macdSeries = calcMACD(candles);
  const atr14 = calcATR(candles, 14);

  const ema9 = ema9Series.at(-1)?.value ?? null;
  const ema21 = ema21Series.at(-1)?.value ?? null;
  const sma50 = sma50Series.at(-1)?.value ?? null;
  const rsi14 = rsiSeries.at(-1)?.value ?? null;
  const latestMacd = macdSeries.at(-1) ?? null;
  const prevMacd = macdSeries.at(-2) ?? null;

  const bbUpper = bb.upper.at(-1)?.value ?? null;
  const bbMiddle = bb.middle.at(-1)?.value ?? null;
  const bbLower = bb.lower.at(-1)?.value ?? null;
  const bollinger =
    bbUpper !== null && bbMiddle !== null && bbLower !== null
      ? {
          upper: bbUpper,
          middle: bbMiddle,
          lower: bbLower,
          position: bbUpper > bbLower ? (price - bbLower) / (bbUpper - bbLower) : 0.5,
        }
      : null;

  const lookback = candles.slice(-30);
  const support = Math.min(...lookback.map((c) => c.low));
  const resistance = Math.max(...lookback.map((c) => c.high));

  let score = 0;
  const reasons: TechnicalSignal["reasons"] = [];

  // 1. EMA 9/21 trend alignment
  if (ema9 !== null && ema21 !== null) {
    const spreadPct = ((ema9 - ema21) / ema21) * 100;
    if (ema9 > ema21) {
      score += 24;
      reasons.push({
        label: "EMA 9 / 21",
        impact: "bullish",
        detail: `Short EMA is +${spreadPct.toFixed(2)}% above EMA 21 (uptrend)`,
      });
    } else {
      score -= 24;
      reasons.push({
        label: "EMA 9 / 21",
        impact: "bearish",
        detail: `Short EMA is ${spreadPct.toFixed(2)}% below EMA 21 (downtrend)`,
      });
    }
  }

  // 2. Price vs SMA 50
  if (sma50 !== null) {
    const pct = ((price - sma50) / sma50) * 100;
    if (price > sma50) {
      score += 18;
      reasons.push({
        label: "Price vs SMA 50",
        impact: "bullish",
        detail: `Trading +${pct.toFixed(2)}% above 50-bar average`,
      });
    } else {
      score -= 18;
      reasons.push({
        label: "Price vs SMA 50",
        impact: "bearish",
        detail: `Trading ${pct.toFixed(2)}% below 50-bar average`,
      });
    }
  }

  // 3. RSI (14)
  if (rsi14 !== null) {
    if (rsi14 < 30) {
      score += 26;
      reasons.push({
        label: "RSI (14)",
        impact: "bullish",
        detail: `Oversold at ${rsi14.toFixed(1)} — potential bounce zone`,
      });
    } else if (rsi14 > 70) {
      score -= 26;
      reasons.push({
        label: "RSI (14)",
        impact: "bearish",
        detail: `Overbought at ${rsi14.toFixed(1)} — pullback risk`,
      });
    } else if (rsi14 > 54) {
      score += 8;
      reasons.push({
        label: "RSI (14)",
        impact: "bullish",
        detail: `Healthy bullish momentum at ${rsi14.toFixed(1)}`,
      });
    } else if (rsi14 < 46) {
      score -= 8;
      reasons.push({
        label: "RSI (14)",
        impact: "bearish",
        detail: `Weakening momentum at ${rsi14.toFixed(1)}`,
      });
    } else {
      reasons.push({
        label: "RSI (14)",
        impact: "neutral",
        detail: `Neutral reading at ${rsi14.toFixed(1)}`,
      });
    }
  }

  // 4. MACD histogram momentum
  if (latestMacd) {
    const rising = prevMacd ? latestMacd.histogram > prevMacd.histogram : latestMacd.histogram > 0;
    if (latestMacd.histogram > 0 && rising) {
      score += 20;
      reasons.push({
        label: "MACD (12,26,9)",
        impact: "bullish",
        detail: "Positive & expanding histogram momentum",
      });
    } else if (latestMacd.histogram < 0 && !rising) {
      score -= 20;
      reasons.push({
        label: "MACD (12,26,9)",
        impact: "bearish",
        detail: "Negative & weakening histogram momentum",
      });
    } else if (latestMacd.histogram > 0) {
      score += 8;
      reasons.push({
        label: "MACD (12,26,9)",
        impact: "neutral",
        detail: "Positive histogram but losing slope",
      });
    } else {
      score -= 8;
      reasons.push({
        label: "MACD (12,26,9)",
        impact: "neutral",
        detail: "Negative histogram but stabilizing",
      });
    }
  }

  // 5. Bollinger position
  if (bollinger) {
    if (bollinger.position <= 0.15) {
      score += 12;
      reasons.push({
        label: "Bollinger (20,2)",
        impact: "bullish",
        detail: "Price near lower band (mean-reversion support)",
      });
    } else if (bollinger.position >= 0.85) {
      score -= 12;
      reasons.push({
        label: "Bollinger (20,2)",
        impact: "bearish",
        detail: "Price near upper band (extended move)",
      });
    } else {
      reasons.push({
        label: "Bollinger (20,2)",
        impact: "neutral",
        detail: `Price inside band range (${Math.round(bollinger.position * 100)}%)`,
      });
    }
  }

  score = Math.max(-100, Math.min(100, Math.round(score)));
  const signal: TechnicalSignal["signal"] =
    score >= 50
      ? "STRONG BUY"
      : score >= 18
      ? "BUY"
      : score <= -50
      ? "STRONG SELL"
      : score <= -18
      ? "SELL"
      : "HOLD";

  const trend: TechnicalSignal["trend"] =
    score >= 18 ? "Bullish" : score <= -18 ? "Bearish" : "Sideways";

  const confidence = Math.min(96, Math.max(38, Math.round(45 + Math.abs(score) * 0.52)));

  return {
    signal,
    score,
    confidence,
    trend,
    rsi14,
    ema9,
    ema21,
    sma50,
    macd: latestMacd
      ? {
          line: latestMacd.macd,
          signal: latestMacd.signal,
          histogram: latestMacd.histogram,
        }
      : null,
    bollinger,
    atr14,
    support,
    resistance,
    reasons,
  };
}
