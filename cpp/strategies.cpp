#include "strategies.hpp"

#include <algorithm>
#include <cmath>
#include <numeric>

namespace apex {

namespace {

inline bool valid(double x) {
    return !std::isnan(x) && std::isfinite(x);
}

// 1. EMA 9/21 Trend Crossover
StrategyMetrics stratEmaCrossover(const std::vector<Candle>& c) {
    auto closes = extractCloses(c);
    auto fast = computeEMA(closes, 9);
    auto slow = computeEMA(closes, 21);
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "EMA crossover");
    for (size_t i = 0; i < c.size(); ++i) {
        if (valid(fast[i]) && valid(slow[i])) {
            sig[i] = fast[i] > slow[i] ? 1 : -1;
            r[i] = fast[i] > slow[i] ? "EMA9 > EMA21 bullish cross" : "EMA9 < EMA21 bearish cross";
        }
    }
    return evaluateSignals("ema_crossover", "EMA 9/21 Crossover", "Trend", "Price", c, sig, r);
}

// 2. SMA 20/50 Regime Golden Cross
StrategyMetrics stratSmaGoldenCross(const std::vector<Candle>& c) {
    auto closes = extractCloses(c);
    auto s20 = computeSMA(closes, 20);
    auto s50 = computeSMA(closes, 50);
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "SMA regime");
    for (size_t i = 0; i < c.size(); ++i) {
        if (valid(s20[i]) && valid(s50[i])) {
            sig[i] = s20[i] > s50[i] ? 1 : -1;
            r[i] = s20[i] > s50[i] ? "Golden regime (SMA20 > SMA50)" : "Death regime (SMA20 < SMA50)";
        }
    }
    return evaluateSignals("sma_golden_cross", "SMA 20/50 Golden Cross", "Trend", "Price", c, sig, r);
}

// 3. RSI (14) Mean Reversion
StrategyMetrics stratRsiMeanReversion(const std::vector<Candle>& c) {
    auto rsi = computeRSI(c, 14);
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "RSI band");
    int state = 0;
    for (size_t i = 0; i < c.size(); ++i) {
        if (valid(rsi[i])) {
            if (rsi[i] < 32.0) { state = 1; r[i] = "RSI oversold bounce"; }
            else if (rsi[i] > 68.0) { state = -1; r[i] = "RSI overbought fade"; }
            else if (state == 1 && rsi[i] > 56.0) { state = 0; r[i] = "RSI normalized exit"; }
            else if (state == -1 && rsi[i] < 44.0) { state = 0; r[i] = "RSI normalized exit"; }
        }
        sig[i] = state;
    }
    return evaluateSignals("rsi_mean_reversion", "RSI(14) Mean Reversion", "Mean Reversion", "Price", c, sig, r);
}

// 4. MACD (12,26,9) Histogram Momentum
StrategyMetrics stratMacdMomentum(const std::vector<Candle>& c) {
    auto closes = extractCloses(c);
    auto f = computeEMA(closes, 12);
    auto s = computeEMA(closes, 26);
    std::vector<double> macd(c.size(), 0.0);
    for (size_t i = 0; i < c.size(); ++i) {
        if (valid(f[i]) && valid(s[i])) macd[i] = f[i] - s[i];
    }
    auto signalLine = computeEMA(macd, 9);
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "MACD hist");
    for (size_t i = 26; i < c.size(); ++i) {
        if (valid(signalLine[i])) {
            double h = macd[i] - signalLine[i];
            sig[i] = h > 0.0 ? 1 : (h < 0.0 ? -1 : 0);
            r[i] = h > 0.0 ? "MACD histogram positive" : "MACD histogram negative";
        }
    }
    return evaluateSignals("macd_momentum", "MACD Momentum Pulse", "Trend", "Price", c, sig, r);
}

// 5. Bollinger Band (20,2) Snapback Reversion
StrategyMetrics stratBollingerReversion(const std::vector<Candle>& c) {
    auto closes = extractCloses(c);
    auto mid = computeSMA(closes, 20);
    auto sd = computeStdDev(closes, 20, mid);
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "Bollinger fade");
    int state = 0;
    for (size_t i = 0; i < c.size(); ++i) {
        if (valid(mid[i]) && valid(sd[i]) && sd[i] > 0.0) {
            double upper = mid[i] + 2.0 * sd[i];
            double lower = mid[i] - 2.0 * sd[i];
            if (closes[i] < lower) { state = 1; r[i] = "Close below lower BB"; }
            else if (closes[i] > upper) { state = -1; r[i] = "Close above upper BB"; }
            else if ((state == 1 && closes[i] >= mid[i]) || (state == -1 && closes[i] <= mid[i])) {
                state = 0; r[i] = "Mean reversion target hit";
            }
        }
        sig[i] = state;
    }
    return evaluateSignals("bollinger_reversion", "Bollinger Snapback", "Mean Reversion", "Price", c, sig, r);
}

// 6. Bollinger Squeeze Volatility Breakout
StrategyMetrics stratBollingerSqueeze(const std::vector<Candle>& c) {
    auto closes = extractCloses(c);
    auto mid = computeSMA(closes, 20);
    auto sd = computeStdDev(closes, 20, mid);
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "BB squeeze");
    int state = 0;
    for (size_t i = 20; i < c.size(); ++i) {
        if (!valid(mid[i]) || !valid(sd[i]) || mid[i] <= 0.0) continue;
        double bw = (4.0 * sd[i]) / mid[i];
        double prevBw = valid(sd[i - 1]) && valid(mid[i - 1]) && mid[i - 1] > 0.0
            ? (4.0 * sd[i - 1]) / mid[i - 1] : bw;
        bool expanding = bw > prevBw;
        if (expanding && closes[i] > mid[i] + 1.1 * sd[i]) { state = 1; r[i] = "Volatility upside breakout"; }
        else if (expanding && closes[i] < mid[i] - 1.1 * sd[i]) { state = -1; r[i] = "Volatility downside breakout"; }
        else if ((state == 1 && closes[i] < mid[i]) || (state == -1 && closes[i] > mid[i])) state = 0;
        sig[i] = state;
    }
    return evaluateSignals("bollinger_squeeze", "Bollinger Squeeze Breakout", "Volatility", "Price", c, sig, r);
}

// 7. Donchian 20-Bar Turtle Breakout
StrategyMetrics stratDonchianTurtle(const std::vector<Candle>& c) {
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "Donchian channel");
    int state = 0;
    const size_t lookback = 20;
    for (size_t i = lookback; i < c.size(); ++i) {
        double hi = c[i - lookback].high;
        double lo = c[i - lookback].low;
        for (size_t j = i - lookback + 1; j < i; ++j) {
            hi = std::max(hi, c[j].high);
            lo = std::min(lo, c[j].low);
        }
        if (c[i].close > hi) { state = 1; r[i] = "20-bar high breakout"; }
        else if (c[i].close < lo) { state = -1; r[i] = "20-bar low breakdown"; }
        sig[i] = state;
    }
    return evaluateSignals("donchian_turtle", "Donchian Turtle Breakout", "Volatility", "Price", c, sig, r);
}

// 8. ATR Trailing SuperTrend
StrategyMetrics stratAtrSuperTrend(const std::vector<Candle>& c) {
    auto atr = computeATR(c, 14);
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "SuperTrend ATR");
    double trail = 0.0;
    int dir = 1;
    for (size_t i = 14; i < c.size(); ++i) {
        if (!valid(atr[i])) continue;
        double hl2 = (c[i].high + c[i].low) * 0.5;
        double upper = hl2 + 2.2 * atr[i];
        double lower = hl2 - 2.2 * atr[i];
        if (dir == 1) {
            trail = std::max(trail, lower);
            if (c[i].close < trail) { dir = -1; trail = upper; r[i] = "ATR trail flipped short"; }
            else r[i] = "ATR trail holding long";
        } else {
            trail = (trail == 0.0) ? upper : std::min(trail, upper);
            if (c[i].close > trail) { dir = 1; trail = lower; r[i] = "ATR trail flipped long"; }
            else r[i] = "ATR trail holding short";
        }
        sig[i] = dir;
    }
    return evaluateSignals("atr_trend_stop", "ATR SuperTrend", "Volatility", "Price + ATR", c, sig, r);
}

// 9. VWAP Volume Reclaim
StrategyMetrics stratVwapReclaim(const std::vector<Candle>& c) {
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "VWAP reclaim");
    double cumPV = 0.0, cumV = 0.0;
    for (size_t i = 0; i < c.size(); ++i) {
        double tp = (c[i].high + c[i].low + c[i].close) / 3.0;
        double v = std::max(1.0, c[i].volume);
        cumPV += tp * v;
        cumV += v;
        double vwap = cumPV / cumV;
        if (i >= 10) {
            if (c[i].close > vwap * 1.001) { sig[i] = 1; r[i] = "Trading above VWAP"; }
            else if (c[i].close < vwap * 0.999) { sig[i] = -1; r[i] = "Trading below VWAP"; }
        }
    }
    return evaluateSignals("vwap_reclaim", "VWAP Volume Reclaim", "Volume", "Price + Volume", c, sig, r);
}

// 10. OBV Accumulation / Distribution
StrategyMetrics stratObvTrend(const std::vector<Candle>& c) {
    std::vector<double> obv(c.size(), 0.0);
    for (size_t i = 1; i < c.size(); ++i) {
        double v = c[i].volume > 0.0 ? c[i].volume : 1.0;
        if (c[i].close > c[i - 1].close) obv[i] = obv[i - 1] + v;
        else if (c[i].close < c[i - 1].close) obv[i] = obv[i - 1] - v;
        else obv[i] = obv[i - 1];
    }
    auto obvEma = computeEMA(obv, 14);
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "OBV trend");
    for (size_t i = 14; i < c.size(); ++i) {
        if (valid(obvEma[i])) {
            sig[i] = obv[i] > obvEma[i] ? 1 : -1;
            r[i] = obv[i] > obvEma[i] ? "OBV accumulation rising" : "OBV distribution falling";
        }
    }
    return evaluateSignals("obv_divergence", "OBV Smart Accumulation", "Volume", "Price + Volume", c, sig, r);
}

// 11. Money Flow Index (MFI 14)
StrategyMetrics stratMfiSmartMoney(const std::vector<Candle>& c) {
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "MFI flow");
    const size_t p = 14;
    int state = 0;
    for (size_t i = p; i < c.size(); ++i) {
        double posFlow = 0.0, negFlow = 0.0;
        for (size_t j = i - p + 1; j <= i; ++j) {
            double tp = (c[j].high + c[j].low + c[j].close) / 3.0;
            double prevTp = (c[j - 1].high + c[j - 1].low + c[j - 1].close) / 3.0;
            double mf = tp * std::max(1.0, c[j].volume);
            if (tp >= prevTp) posFlow += mf;
            else negFlow += mf;
        }
        double mfi = negFlow <= 1e-9 ? 100.0 : 100.0 - 100.0 / (1.0 + posFlow / negFlow);
        if (mfi < 26.0) { state = 1; r[i] = "MFI institutional oversold"; }
        else if (mfi > 74.0) { state = -1; r[i] = "MFI exhaustion overbought"; }
        sig[i] = state;
    }
    return evaluateSignals("mfi_smart_money", "MFI(14) Smart Money", "Volume", "Price + Volume", c, sig, r);
}

// 12. CVD Order Flow Delta Surge (combines synthetic bar delta + live taker CVD context)
StrategyMetrics stratCvdOrderFlow(const std::vector<Candle>& c, const OrderFlowContext& flow) {
    std::vector<double> cvd(c.size(), 0.0);
    for (size_t i = 0; i < c.size(); ++i) {
        double range = std::max(1e-8, c[i].high - c[i].low);
        double bodyRatio = (c[i].close - c[i].open) / range; // -1..+1 aggressive delta proxy
        double vol = std::max(1.0, c[i].volume);
        double barDelta = bodyRatio * vol;
        cvd[i] = (i == 0 ? 0.0 : cvd[i - 1]) + barDelta;
    }
    auto cvdEma = computeEMA(cvd, 12);
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "CVD delta");
    for (size_t i = 12; i < c.size(); ++i) {
        if (!valid(cvdEma[i])) continue;
        double liveBias = (i + 3 >= c.size()) ? (flow.buyVolumeRatio - 0.5) * 2.0 + flow.cvdSlope : 0.0;
        if (cvd[i] > cvdEma[i] && liveBias >= -0.15) {
            sig[i] = 1;
            r[i] = "CVD taker buy surge";
        } else if (cvd[i] < cvdEma[i] && liveBias <= 0.15) {
            sig[i] = -1;
            r[i] = "CVD taker sell pressure";
        }
    }
    return evaluateSignals("cvd_orderflow", "CVD Order Flow Surge", "Order Flow", "Price + Volume + CVD", c, sig, r);
}

// 13. Order Book Imbalance Momentum
StrategyMetrics stratImbalanceScalper(const std::vector<Candle>& c, const OrderFlowContext& flow) {
    auto closes = extractCloses(c);
    auto ema8 = computeEMA(closes, 8);
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "Depth skew");
    for (size_t i = 8; i < c.size(); ++i) {
        if (!valid(ema8[i])) continue;
        double range = std::max(1e-8, c[i].high - c[i].low);
        double closePos = ((c[i].close - c[i].low) / range) * 2.0 - 1.0; // -1..+1 bar imbalance proxy
        double skew = (i + 5 >= c.size()) ? (0.55 * flow.imbalance + 0.45 * closePos) : closePos;
        if (skew > 0.22 && c[i].close >= ema8[i]) {
            sig[i] = 1; r[i] = "Bid imbalance + EMA8 support";
        } else if (skew < -0.22 && c[i].close <= ema8[i]) {
            sig[i] = -1; r[i] = "Ask imbalance + EMA8 resistance";
        }
    }
    return evaluateSignals("imbalance_scalper", "Order Book Imbalance", "Order Flow", "Depth + Price", c, sig, r);
}

// 14. News Sentiment Catalyst
StrategyMetrics stratNewsSentiment(const std::vector<Candle>& c, const NewsContext& news) {
    auto closes = extractCloses(c);
    auto ema15 = computeEMA(closes, 15);
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "News catalyst");
    double s = news.sentimentScore; // -1..+1
    for (size_t i = 15; i < c.size(); ++i) {
        if (!valid(ema15[i])) continue;
        // Historical bars use momentum-aligned catalyst proxy; recent bars apply live news sentiment!
        double barMom = (c[i].close - c[i - 3].close) / std::max(1e-8, c[i - 3].close);
        double sentiment = (i + 8 >= c.size()) ? s : std::clamp(barMom * 18.0, -1.0, 1.0);
        if (sentiment > 0.14 && c[i].close >= ema15[i]) {
            sig[i] = 1; r[i] = "Bullish news catalyst confirmed";
        } else if (sentiment < -0.14 && c[i].close <= ema15[i]) {
            sig[i] = -1; r[i] = "Bearish news catalyst confirmed";
        }
    }
    return evaluateSignals("news_sentiment_alpha", "News Sentiment Catalyst", "News", "News + Price", c, sig, r);
}

// 15. Hybrid Multi-Factor AI Quant (Price + Volume + Order Flow + News)
StrategyMetrics stratHybridAiQuant(const std::vector<Candle>& c, const OrderFlowContext& flow, const NewsContext& news) {
    auto closes = extractCloses(c);
    auto e9 = computeEMA(closes, 9);
    auto e21 = computeEMA(closes, 21);
    auto rsi = computeRSI(c, 14);
    std::vector<int> sig(c.size(), 0);
    std::vector<std::string> r(c.size(), "Multi-factor");

    double avgVol = 1.0;
    for (const auto& bar : c) avgVol += bar.volume;
    avgVol /= std::max<size_t>(1, c.size());

    for (size_t i = 21; i < c.size(); ++i) {
        if (!valid(e9[i]) || !valid(e21[i]) || !valid(rsi[i])) continue;
        double score = 0.0;
        score += (e9[i] > e21[i]) ? 1.0 : -1.0;
        if (rsi[i] < 35.0) score += 0.8;
        else if (rsi[i] > 65.0) score -= 0.8;
        else score += (rsi[i] > 50.0 ? 0.3 : -0.3);

        // Volume confirmation
        if (c[i].volume > avgVol * 1.15) {
            score += (c[i].close >= c[i].open ? 0.6 : -0.6);
        }
        // Order flow + news tilt on recent bars
        if (i + 10 >= c.size()) {
            score += (flow.buyVolumeRatio - 0.5) * 1.8;
            score += flow.imbalance * 0.7;
            score += news.sentimentScore * 1.2;
        }

        if (score >= 1.15) { sig[i] = 1; r[i] = "Hybrid quant bullish alignment"; }
        else if (score <= -1.15) { sig[i] = -1; r[i] = "Hybrid quant bearish alignment"; }
        else sig[i] = 0;
    }
    return evaluateSignals("hybrid_ai_quant", "Hybrid Multi-Factor Alpha", "Hybrid", "Price + Vol + Flow + News", c, sig, r);
}

} // namespace

std::vector<StrategyMetrics> runAllStrategies(
    const std::vector<Candle>& candles,
    const OrderFlowContext& flow,
    const NewsContext& news
) {
    std::vector<StrategyMetrics> results;
    results.reserve(15);
    results.push_back(stratEmaCrossover(candles));
    results.push_back(stratSmaGoldenCross(candles));
    results.push_back(stratRsiMeanReversion(candles));
    results.push_back(stratMacdMomentum(candles));
    results.push_back(stratBollingerReversion(candles));
    results.push_back(stratBollingerSqueeze(candles));
    results.push_back(stratDonchianTurtle(candles));
    results.push_back(stratAtrSuperTrend(candles));
    results.push_back(stratVwapReclaim(candles));
    results.push_back(stratObvTrend(candles));
    results.push_back(stratMfiSmartMoney(candles));
    results.push_back(stratCvdOrderFlow(candles, flow));
    results.push_back(stratImbalanceScalper(candles, flow));
    results.push_back(stratNewsSentiment(candles, news));
    results.push_back(stratHybridAiQuant(candles, flow, news));
    return results;
}

} // namespace apex
