import type { Candle, StrategyMetrics, StrategyTrade } from "./types";
import { calcATR, calcEMAValues, calcRSI } from "./indicators";

export interface FlowCtx {
  buyVolumeRatio: number;
  imbalance: number;
  cvdSlope: number;
}

export interface NewsCtx {
  sentimentScore: number;
  articleCount: number;
}

function smaArr(vals: number[], p: number): (number | null)[] {
  const out: (number | null)[] = new Array(vals.length).fill(null);
  let sum = 0;
  for (let i = 0; i < vals.length; i++) {
    sum += vals[i];
    if (i >= p) sum -= vals[i - p];
    if (i >= p - 1) out[i] = sum / p;
  }
  return out;
}

function stdArr(vals: number[], p: number, sma: (number | null)[]): (number | null)[] {
  const out: (number | null)[] = new Array(vals.length).fill(null);
  for (let i = p - 1; i < vals.length; i++) {
    const m = sma[i];
    if (m === null) continue;
    let v = 0;
    for (let j = i - p + 1; j <= i; j++) v += (vals[j] - m) ** 2;
    out[i] = Math.sqrt(v / p);
  }
  return out;
}

function rsiArr(candles: Candle[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  const series = calcRSI(candles, period);
  const byTime = new Map(series.map((p) => [p.time, p.value]));
  for (let i = 0; i < candles.length; i++) out[i] = byTime.get(candles[i].time) ?? null;
  return out;
}

function atrArr(candles: Candle[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length <= period) return out;
  const tr: number[] = [0];
  for (let i = 1; i < candles.length; i++) {
    tr.push(
      Math.max(
        candles[i].high - candles[i].low,
        Math.abs(candles[i].high - candles[i - 1].close),
        Math.abs(candles[i].low - candles[i - 1].close)
      )
    );
  }
  let atr = tr.slice(1, period + 1).reduce((a, b) => a + b, 0) / period;
  out[period] = atr;
  for (let i = period + 1; i < candles.length; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    out[i] = atr;
  }
  void calcATR;
  return out;
}

function evaluate(
  id: string,
  name: string,
  category: string,
  inputs: string,
  candles: Candle[],
  signals: number[],
  reasons: string[]
): StrategyMetrics {
  const startCap = 10_000;
  const feeRate = 0.0008;
  let equity = startCap;
  let peak = equity;
  let maxDd = 0;
  let grossWin = 0;
  let grossLoss = 0;
  let wins = 0;
  let pos = 0;
  let entryPrice = 0;
  let entryTime = 0;
  let entryReason = "";
  let prevEq = equity;
  const curve: number[] = [];
  const barReturns: number[] = [];
  const trades: StrategyTrade[] = [];

  for (let i = 0; i < candles.length; i++) {
    const px = candles[i].close;
    const desired = signals[i] ?? 0;
    if (desired !== pos) {
      if (pos !== 0 && entryPrice > 0) {
        const netRet = ((px - entryPrice) / entryPrice) * pos - 2 * feeRate;
        const pnlUsd = equity * netRet;
        equity += pnlUsd;
        if (pnlUsd > 0) {
          wins++;
          grossWin += pnlUsd;
        } else {
          grossLoss += Math.abs(pnlUsd);
        }
        trades.push({
          entryTime,
          exitTime: candles[i].time,
          entryPrice,
          exitPrice: px,
          direction: pos > 0 ? "LONG" : "SHORT",
          pnlPct: Number((netRet * 100).toFixed(2)),
          pnlUsd: Number(pnlUsd.toFixed(2)),
          reason: entryReason,
        });
      }
      if (desired !== 0) {
        pos = desired;
        entryPrice = px;
        entryTime = candles[i].time;
        entryReason = reasons[i] ?? "Signal entry";
      } else {
        pos = 0;
        entryPrice = 0;
      }
    }
    const markEq = pos !== 0 && entryPrice > 0 ? equity * (1 + ((px - entryPrice) / entryPrice) * pos) : equity;
    curve.push(Number(markEq.toFixed(2)));
    if (prevEq > 0) barReturns.push((markEq - prevEq) / prevEq);
    prevEq = markEq;
    if (markEq > peak) peak = markEq;
    if (peak > 0) maxDd = Math.max(maxDd, ((peak - markEq) / peak) * 100);
  }

  if (pos !== 0 && candles.length > 0 && entryPrice > 0) {
    const lastPx = candles.at(-1)!.close;
    const netRet = ((lastPx - entryPrice) / entryPrice) * pos - 2 * feeRate;
    const pnlUsd = equity * netRet;
    equity += pnlUsd;
    if (pnlUsd > 0) {
      wins++;
      grossWin += pnlUsd;
    } else {
      grossLoss += Math.abs(pnlUsd);
    }
    trades.push({
      entryTime,
      exitTime: candles.at(-1)!.time,
      entryPrice,
      exitPrice: lastPx,
      direction: pos > 0 ? "LONG" : "SHORT",
      pnlPct: Number((netRet * 100).toFixed(2)),
      pnlUsd: Number(pnlUsd.toFixed(2)),
      reason: `${entryReason} (open mark)`,
    });
  }

  const totalTrades = trades.length;
  const netPnlUsd = equity - startCap;
  const winRatePct = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;
  const profitFactor = grossLoss > 1e-6 ? grossWin / grossLoss : grossWin > 0 ? 3.5 : 0;
  let sharpeRatio = 0;
  if (barReturns.length > 2) {
    const mean = barReturns.reduce((a, b) => a + b, 0) / barReturns.length;
    const sd = Math.sqrt(barReturns.reduce((s, r) => s + (r - mean) ** 2, 0) / barReturns.length);
    sharpeRatio = sd > 1e-9 ? (mean / sd) * Math.sqrt(252) : 0;
  }
  const lastSig = signals.at(-1) ?? 0;
  const step = curve.length > 80 ? Math.floor(curve.length / 60) : 1;
  const sampled = curve.filter((_, idx) => idx % step === 0);

  return {
    id,
    name,
    category,
    inputs,
    currentSignal: lastSig > 0 ? "BUY" : lastSig < 0 ? "SELL" : "HOLD",
    confidence: Math.min(95, Math.max(40, Math.round(52 + winRatePct * 0.32 + Math.max(-10, Math.min(12, sharpeRatio * 4))))),
    totalReturnPct: Number(((netPnlUsd / startCap) * 100).toFixed(2)),
    netPnlUsd: Number(netPnlUsd.toFixed(2)),
    winRatePct: Number(winRatePct.toFixed(1)),
    profitFactor: Number(profitFactor.toFixed(2)),
    sharpeRatio: Number(sharpeRatio.toFixed(2)),
    maxDrawdownPct: Number(maxDd.toFixed(2)),
    totalTrades,
    equityCurve: sampled,
    trades: trades.slice(-25),
  };
}

export function runStrategiesMirror(candles: Candle[], flow: FlowCtx, news: NewsCtx): StrategyMetrics[] {
  const n = candles.length;
  const closes = candles.map((c) => c.close);
  const ema8 = calcEMAValues(closes, 8);
  const ema9 = calcEMAValues(closes, 9);
  const ema12 = calcEMAValues(closes, 12);
  const ema15 = calcEMAValues(closes, 15);
  const ema21 = calcEMAValues(closes, 21);
  const ema26 = calcEMAValues(closes, 26);
  const sma20 = smaArr(closes, 20);
  const sma50 = smaArr(closes, 50);
  const sd20 = stdArr(closes, 20, sma20);
  const rsi = rsiArr(candles, 14);
  const atr = atrArr(candles, 14);

  const out: StrategyMetrics[] = [];

  // 1. EMA Crossover
  out.push(
    evaluate(
      "ema_crossover", "EMA 9/21 Crossover", "Trend", "Price", candles,
      closes.map((_, i) => (ema9[i] !== null && ema21[i] !== null ? (ema9[i]! > ema21[i]! ? 1 : -1) : 0)),
      closes.map((_, i) => (ema9[i] !== null && ema21[i] !== null && ema9[i]! > ema21[i]! ? "EMA9 > EMA21 bullish" : "EMA9 < EMA21 bearish"))
    )
  );

  // 2. SMA 20/50
  out.push(
    evaluate(
      "sma_golden_cross", "SMA 20/50 Golden Cross", "Trend", "Price", candles,
      closes.map((_, i) => (sma20[i] !== null && sma50[i] !== null ? (sma20[i]! > sma50[i]! ? 1 : -1) : 0)),
      closes.map((_, i) => (sma20[i] !== null && sma50[i] !== null && sma20[i]! > sma50[i]! ? "Golden regime" : "Death regime"))
    )
  );

  // 3. RSI Mean Reversion
  {
    let st = 0;
    const sig = new Array(n).fill(0);
    const rs = new Array(n).fill("RSI band");
    for (let i = 0; i < n; i++) {
      const r = rsi[i];
      if (r !== null) {
        if (r < 32) { st = 1; rs[i] = "RSI oversold bounce"; }
        else if (r > 68) { st = -1; rs[i] = "RSI overbought fade"; }
        else if (st === 1 && r > 56) st = 0;
        else if (st === -1 && r < 44) st = 0;
      }
      sig[i] = st;
    }
    out.push(evaluate("rsi_mean_reversion", "RSI(14) Mean Reversion", "Mean Reversion", "Price", candles, sig, rs));
  }

  // 4. MACD Momentum
  {
    const macd = closes.map((_, i) => (ema12[i] !== null && ema26[i] !== null ? ema12[i]! - ema26[i]! : 0));
    const sigLine = calcEMAValues(macd, 9);
    const sig = closes.map((_, i) => (i >= 26 && sigLine[i] !== null ? (macd[i] > sigLine[i]! ? 1 : -1) : 0));
    out.push(evaluate("macd_momentum", "MACD Momentum Pulse", "Trend", "Price", candles, sig, sig.map((s) => (s > 0 ? "MACD hist +" : "MACD hist -"))));
  }

  // 5. Bollinger Snapback
  {
    let st = 0;
    const sig = new Array(n).fill(0);
    const rs = new Array(n).fill("Bollinger fade");
    for (let i = 0; i < n; i++) {
      if (sma20[i] !== null && sd20[i] !== null && sd20[i]! > 0) {
        if (closes[i] < sma20[i]! - 2 * sd20[i]!) { st = 1; rs[i] = "Below lower BB"; }
        else if (closes[i] > sma20[i]! + 2 * sd20[i]!) { st = -1; rs[i] = "Above upper BB"; }
        else if ((st === 1 && closes[i] >= sma20[i]!) || (st === -1 && closes[i] <= sma20[i]!)) st = 0;
      }
      sig[i] = st;
    }
    out.push(evaluate("bollinger_reversion", "Bollinger Snapback", "Mean Reversion", "Price", candles, sig, rs));
  }

  // 6. Bollinger Squeeze Breakout
  {
    let st = 0;
    const sig = new Array(n).fill(0);
    const rs = new Array(n).fill("BB squeeze");
    for (let i = 20; i < n; i++) {
      if (sma20[i] === null || sd20[i] === null || sma20[i]! <= 0) continue;
      const bw = (4 * sd20[i]!) / sma20[i]!;
      const prevBw = sma20[i - 1] && sd20[i - 1] ? (4 * sd20[i - 1]!) / sma20[i - 1]! : bw;
      if (bw > prevBw && closes[i] > sma20[i]! + 1.1 * sd20[i]!) { st = 1; rs[i] = "Squeeze breakout up"; }
      else if (bw > prevBw && closes[i] < sma20[i]! - 1.1 * sd20[i]!) { st = -1; rs[i] = "Squeeze breakout down"; }
      else if ((st === 1 && closes[i] < sma20[i]!) || (st === -1 && closes[i] > sma20[i]!)) st = 0;
      sig[i] = st;
    }
    out.push(evaluate("bollinger_squeeze", "Bollinger Squeeze Breakout", "Volatility", "Price", candles, sig, rs));
  }

  // 7. Donchian Turtle
  {
    let st = 0;
    const sig = new Array(n).fill(0);
    const rs = new Array(n).fill("Donchian channel");
    for (let i = 20; i < n; i++) {
      const slice = candles.slice(i - 20, i);
      const hi = Math.max(...slice.map((b) => b.high));
      const lo = Math.min(...slice.map((b) => b.low));
      if (closes[i] > hi) { st = 1; rs[i] = "20-bar high breakout"; }
      else if (closes[i] < lo) { st = -1; rs[i] = "20-bar low breakdown"; }
      sig[i] = st;
    }
    out.push(evaluate("donchian_turtle", "Donchian Turtle Breakout", "Volatility", "Price", candles, sig, rs));
  }

  // 8. ATR SuperTrend
  {
    let trail = 0;
    let dir = 1;
    const sig = new Array(n).fill(0);
    const rs = new Array(n).fill("SuperTrend ATR");
    for (let i = 14; i < n; i++) {
      if (atr[i] === null) continue;
      const hl2 = (candles[i].high + candles[i].low) / 2;
      const up = hl2 + 2.2 * atr[i]!;
      const lo = hl2 - 2.2 * atr[i]!;
      if (dir === 1) {
        trail = Math.max(trail, lo);
        if (closes[i] < trail) { dir = -1; trail = up; rs[i] = "ATR trail flipped short"; }
      } else {
        trail = trail === 0 ? up : Math.min(trail, up);
        if (closes[i] > trail) { dir = 1; trail = lo; rs[i] = "ATR trail flipped long"; }
      }
      sig[i] = dir;
    }
    out.push(evaluate("atr_trend_stop", "ATR SuperTrend", "Volatility", "Price + ATR", candles, sig, rs));
  }

  // 9. VWAP Reclaim
  {
    let cumPV = 0;
    let cumV = 0;
    const sig = new Array(n).fill(0);
    const rs = new Array(n).fill("VWAP reclaim");
    for (let i = 0; i < n; i++) {
      const tp = (candles[i].high + candles[i].low + candles[i].close) / 3;
      const v = Math.max(1, candles[i].volume);
      cumPV += tp * v;
      cumV += v;
      const vwap = cumPV / cumV;
      if (i >= 10) {
        sig[i] = closes[i] > vwap * 1.001 ? 1 : closes[i] < vwap * 0.999 ? -1 : 0;
        rs[i] = sig[i] > 0 ? "Above VWAP" : "Below VWAP";
      }
    }
    out.push(evaluate("vwap_reclaim", "VWAP Volume Reclaim", "Volume", "Price + Volume", candles, sig, rs));
  }

  // 10. OBV Trend
  {
    const obv = new Array(n).fill(0);
    for (let i = 1; i < n; i++) {
      const v = candles[i].volume > 0 ? candles[i].volume : 1;
      obv[i] = closes[i] > closes[i - 1] ? obv[i - 1] + v : closes[i] < closes[i - 1] ? obv[i - 1] - v : obv[i - 1];
    }
    const obvEma = calcEMAValues(obv, 14);
    const sig = obv.map((v, i) => (i >= 14 && obvEma[i] !== null ? (v > obvEma[i]! ? 1 : -1) : 0));
    out.push(evaluate("obv_divergence", "OBV Smart Accumulation", "Volume", "Price + Volume", candles, sig, sig.map((s) => (s > 0 ? "OBV accumulation" : "OBV distribution"))));
  }

  // 11. MFI 14
  {
    let st = 0;
    const sig = new Array(n).fill(0);
    const rs = new Array(n).fill("MFI flow");
    for (let i = 14; i < n; i++) {
      let posF = 0;
      let negF = 0;
      for (let j = i - 13; j <= i; j++) {
        const tp = (candles[j].high + candles[j].low + candles[j].close) / 3;
        const ptp = (candles[j - 1].high + candles[j - 1].low + candles[j - 1].close) / 3;
        const mf = tp * Math.max(1, candles[j].volume);
        if (tp >= ptp) posF += mf;
        else negF += mf;
      }
      const mfi = negF <= 1e-9 ? 100 : 100 - 100 / (1 + posF / negF);
      if (mfi < 26) { st = 1; rs[i] = "MFI oversold"; }
      else if (mfi > 74) { st = -1; rs[i] = "MFI overbought"; }
      sig[i] = st;
    }
    out.push(evaluate("mfi_smart_money", "MFI(14) Smart Money", "Volume", "Price + Volume", candles, sig, rs));
  }

  // 12. CVD Order Flow
  {
    const cvd = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      const range = Math.max(1e-8, candles[i].high - candles[i].low);
      const delta = ((candles[i].close - candles[i].open) / range) * Math.max(1, candles[i].volume);
      cvd[i] = (i === 0 ? 0 : cvd[i - 1]) + delta;
    }
    const cvdEma = calcEMAValues(cvd, 12);
    const sig = new Array(n).fill(0);
    const rs = new Array(n).fill("CVD delta");
    for (let i = 12; i < n; i++) {
      if (cvdEma[i] === null) continue;
      const liveBias = i + 3 >= n ? (flow.buyVolumeRatio - 0.5) * 2 + flow.cvdSlope : 0;
      if (cvd[i] > cvdEma[i]! && liveBias >= -0.15) { sig[i] = 1; rs[i] = "CVD buy surge"; }
      else if (cvd[i] < cvdEma[i]! && liveBias <= 0.15) { sig[i] = -1; rs[i] = "CVD sell pressure"; }
    }
    out.push(evaluate("cvd_orderflow", "CVD Order Flow Surge", "Order Flow", "Price + Volume + CVD", candles, sig, rs));
  }

  // 13. Order Book Imbalance
  {
    const sig = new Array(n).fill(0);
    const rs = new Array(n).fill("Depth skew");
    for (let i = 8; i < n; i++) {
      if (ema8[i] === null) continue;
      const range = Math.max(1e-8, candles[i].high - candles[i].low);
      const closePos = ((closes[i] - candles[i].low) / range) * 2 - 1;
      const skew = i + 5 >= n ? 0.55 * flow.imbalance + 0.45 * closePos : closePos;
      if (skew > 0.22 && closes[i] >= ema8[i]!) { sig[i] = 1; rs[i] = "Bid imbalance"; }
      else if (skew < -0.22 && closes[i] <= ema8[i]!) { sig[i] = -1; rs[i] = "Ask imbalance"; }
    }
    out.push(evaluate("imbalance_scalper", "Order Book Imbalance", "Order Flow", "Depth + Price", candles, sig, rs));
  }

  // 14. News Sentiment Catalyst
  {
    const sig = new Array(n).fill(0);
    const rs = new Array(n).fill("News catalyst");
    for (let i = 15; i < n; i++) {
      if (ema15[i] === null) continue;
      const mom = (closes[i] - closes[i - 3]) / Math.max(1e-8, closes[i - 3]);
      const sent = i + 8 >= n ? news.sentimentScore : Math.max(-1, Math.min(1, mom * 18));
      if (sent > 0.14 && closes[i] >= ema15[i]!) { sig[i] = 1; rs[i] = "Bullish news catalyst"; }
      else if (sent < -0.14 && closes[i] <= ema15[i]!) { sig[i] = -1; rs[i] = "Bearish news catalyst"; }
    }
    out.push(evaluate("news_sentiment_alpha", "News Sentiment Catalyst", "News", "News + Price", candles, sig, rs));
  }

  // 15. Hybrid Multi-Factor Alpha
  {
    const avgVol = Math.max(1, candles.reduce((s, b) => s + b.volume, 0) / Math.max(1, n));
    const sig = new Array(n).fill(0);
    const rs = new Array(n).fill("Multi-factor");
    for (let i = 21; i < n; i++) {
      if (ema9[i] === null || ema21[i] === null || rsi[i] === null) continue;
      let sc = ema9[i]! > ema21[i]! ? 1 : -1;
      if (rsi[i]! < 35) sc += 0.8;
      else if (rsi[i]! > 65) sc -= 0.8;
      else sc += rsi[i]! > 50 ? 0.3 : -0.3;
      if (candles[i].volume > avgVol * 1.15) sc += closes[i] >= candles[i].open ? 0.6 : -0.6;
      if (i + 10 >= n) {
        sc += (flow.buyVolumeRatio - 0.5) * 1.8 + flow.imbalance * 0.7 + news.sentimentScore * 1.2;
      }
      if (sc >= 1.15) { sig[i] = 1; rs[i] = "Hybrid bullish alignment"; }
      else if (sc <= -1.15) { sig[i] = -1; rs[i] = "Hybrid bearish alignment"; }
    }
    out.push(evaluate("hybrid_ai_quant", "Hybrid Multi-Factor Alpha", "Hybrid", "Price + Vol + Flow + News", candles, sig, rs));
  }

  return out;
}
