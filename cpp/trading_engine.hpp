#pragma once

#include <algorithm>
#include <cmath>
#include <string>
#include <vector>

namespace apex {

struct Candle {
    long long time = 0;
    double open = 0.0;
    double high = 0.0;
    double low = 0.0;
    double close = 0.0;
    double volume = 0.0;
};

struct OrderFlowContext {
    double buyVolumeRatio = 0.5;   // 0..1 aggressive taker buy share
    double imbalance = 0.0;        // -1..+1 bid/ask order book skew
    double cvdSlope = 0.0;         // normalized cumulative volume delta slope (-1..+1)
};

struct NewsContext {
    double sentimentScore = 0.0;   // -1..+1 aggregated news sentiment
    int articleCount = 0;
};

struct TradeRecord {
    long long entryTime = 0;
    long long exitTime = 0;
    double entryPrice = 0.0;
    double exitPrice = 0.0;
    int direction = 1;             // +1 long, -1 short
    double pnlPct = 0.0;
    double pnlUsd = 0.0;
    std::string reason;
};

struct StrategyMetrics {
    std::string id;
    std::string name;
    std::string category;
    std::string inputs;            // e.g. "Price", "Price + Volume", "Order Flow + Price"
    std::string currentSignal;     // "BUY" | "SELL" | "HOLD"
    int confidence = 50;
    double totalReturnPct = 0.0;
    double netPnlUsd = 0.0;
    double winRatePct = 0.0;
    double profitFactor = 0.0;
    double sharpeRatio = 0.0;
    double maxDrawdownPct = 0.0;
    int totalTrades = 0;
    std::vector<double> equityCurve;
    std::vector<TradeRecord> trades;
};

struct BacktestConfig {
    double startingCapital = 10000.0;
    double feeRate = 0.0008;       // 0.08% per side
};

// Technical helper functions shared across strategies
inline std::vector<double> computeSMA(const std::vector<double>& vals, size_t period) {
    std::vector<double> out(vals.size(), std::nan(""));
    if (period == 0 || vals.size() < period) return out;
    double sum = 0.0;
    for (size_t i = 0; i < vals.size(); ++i) {
        sum += vals[i];
        if (i >= period) sum -= vals[i - period];
        if (i + 1 >= period) out[i] = sum / static_cast<double>(period);
    }
    return out;
}

inline std::vector<double> computeEMA(const std::vector<double>& vals, size_t period) {
    std::vector<double> out(vals.size(), std::nan(""));
    if (period == 0 || vals.size() < period) return out;
    double k = 2.0 / (static_cast<double>(period) + 1.0);
    double sum = 0.0;
    for (size_t i = 0; i < period; ++i) sum += vals[i];
    double ema = sum / static_cast<double>(period);
    out[period - 1] = ema;
    for (size_t i = period; i < vals.size(); ++i) {
        ema = vals[i] * k + ema * (1.0 - k);
        out[i] = ema;
    }
    return out;
}

inline std::vector<double> computeStdDev(const std::vector<double>& vals, size_t period, const std::vector<double>& sma) {
    std::vector<double> out(vals.size(), std::nan(""));
    if (period == 0 || vals.size() < period) return out;
    for (size_t i = period - 1; i < vals.size(); ++i) {
        double mean = sma[i];
        double var = 0.0;
        for (size_t j = i + 1 - period; j <= i; ++j) {
            double d = vals[j] - mean;
            var += d * d;
        }
        out[i] = std::sqrt(var / static_cast<double>(period));
    }
    return out;
}

inline std::vector<double> computeRSI(const std::vector<Candle>& candles, size_t period = 14) {
    std::vector<double> out(candles.size(), std::nan(""));
    if (candles.size() <= period) return out;
    double avgGain = 0.0, avgLoss = 0.0;
    for (size_t i = 1; i <= period; ++i) {
        double diff = candles[i].close - candles[i - 1].close;
        if (diff >= 0.0) avgGain += diff;
        else avgLoss -= diff;
    }
    avgGain /= static_cast<double>(period);
    avgLoss /= static_cast<double>(period);
    out[period] = (avgLoss == 0.0) ? 100.0 : 100.0 - 100.0 / (1.0 + avgGain / avgLoss);
    for (size_t i = period + 1; i < candles.size(); ++i) {
        double diff = candles[i].close - candles[i - 1].close;
        double g = diff > 0.0 ? diff : 0.0;
        double l = diff < 0.0 ? -diff : 0.0;
        avgGain = (avgGain * static_cast<double>(period - 1) + g) / static_cast<double>(period);
        avgLoss = (avgLoss * static_cast<double>(period - 1) + l) / static_cast<double>(period);
        out[i] = (avgLoss == 0.0) ? 100.0 : 100.0 - 100.0 / (1.0 + avgGain / avgLoss);
    }
    return out;
}

inline std::vector<double> computeATR(const std::vector<Candle>& candles, size_t period = 14) {
    std::vector<double> out(candles.size(), std::nan(""));
    if (candles.size() <= period) return out;
    std::vector<double> tr(candles.size(), 0.0);
    for (size_t i = 1; i < candles.size(); ++i) {
        double h_l = candles[i].high - candles[i].low;
        double h_pc = std::abs(candles[i].high - candles[i - 1].close);
        double l_pc = std::abs(candles[i].low - candles[i - 1].close);
        tr[i] = std::max({h_l, h_pc, l_pc});
    }
    double sum = 0.0;
    for (size_t i = 1; i <= period; ++i) sum += tr[i];
    double atr = sum / static_cast<double>(period);
    out[period] = atr;
    for (size_t i = period + 1; i < candles.size(); ++i) {
        atr = (atr * static_cast<double>(period - 1) + tr[i]) / static_cast<double>(period);
        out[i] = atr;
    }
    return out;
}

inline std::vector<double> extractCloses(const std::vector<Candle>& candles) {
    std::vector<double> c;
    c.reserve(candles.size());
    for (const auto& bar : candles) c.push_back(bar.close);
    return c;
}

// Evaluates a bar-by-bar signal vector (+1 long, -1 short, 0 flat)
inline StrategyMetrics evaluateSignals(
    const std::string& id,
    const std::string& name,
    const std::string& category,
    const std::string& inputs,
    const std::vector<Candle>& candles,
    const std::vector<int>& signals,
    const std::vector<std::string>& reasons,
    const BacktestConfig& cfg = {}
) {
    StrategyMetrics m;
    m.id = id;
    m.name = name;
    m.category = category;
    m.inputs = inputs;

    double equity = cfg.startingCapital;
    double peak = equity;
    double maxDd = 0.0;
    double grossWin = 0.0;
    double grossLoss = 0.0;
    int wins = 0;

    int pos = 0; // +1 long, -1 short, 0 flat
    double entryPrice = 0.0;
    long long entryTime = 0;
    std::string entryReason;
    std::vector<double> barReturns;

    m.equityCurve.reserve(candles.size());
    double prevEq = equity;

    for (size_t i = 0; i < candles.size(); ++i) {
        double price = candles[i].close;
        int desired = (i < signals.size()) ? signals[i] : 0;

        if (desired != pos) {
            // Close existing position
            if (pos != 0 && entryPrice > 0.0) {
                double rawRet = (price - entryPrice) / entryPrice * static_cast<double>(pos);
                double netRet = rawRet - 2.0 * cfg.feeRate;
                double pnlUsd = equity * netRet;
                equity += pnlUsd;
                if (pnlUsd > 0.0) {
                    wins++;
                    grossWin += pnlUsd;
                } else {
                    grossLoss += std::abs(pnlUsd);
                }
                m.trades.push_back({
                    entryTime,
                    candles[i].time,
                    entryPrice,
                    price,
                    pos,
                    netRet * 100.0,
                    pnlUsd,
                    entryReason
                });
            }
            // Open new position
            if (desired != 0) {
                pos = desired;
                entryPrice = price;
                entryTime = candles[i].time;
                entryReason = (i < reasons.size()) ? reasons[i] : "Signal entry";
            } else {
                pos = 0;
                entryPrice = 0.0;
            }
        }

        double markEq = equity;
        if (pos != 0 && entryPrice > 0.0) {
            double openRet = (price - entryPrice) / entryPrice * static_cast<double>(pos);
            markEq = equity * (1.0 + openRet);
        }
        m.equityCurve.push_back(markEq);
        if (prevEq > 0.0) barReturns.push_back((markEq - prevEq) / prevEq);
        prevEq = markEq;

        if (markEq > peak) peak = markEq;
        if (peak > 0.0) {
            double dd = (peak - markEq) / peak * 100.0;
            if (dd > maxDd) maxDd = dd;
        }
    }

    // Close open trade at last bar for realized PnL accounting
    if (pos != 0 && !candles.empty() && entryPrice > 0.0) {
        double lastPrice = candles.back().close;
        double rawRet = (lastPrice - entryPrice) / entryPrice * static_cast<double>(pos);
        double netRet = rawRet - 2.0 * cfg.feeRate;
        double pnlUsd = equity * netRet;
        equity += pnlUsd;
        if (pnlUsd > 0.0) {
            wins++;
            grossWin += pnlUsd;
        } else {
            grossLoss += std::abs(pnlUsd);
        }
        m.trades.push_back({
            entryTime,
            candles.back().time,
            entryPrice,
            lastPrice,
            pos,
            netRet * 100.0,
            pnlUsd,
            entryReason + " (open mark)"
        });
    }

    m.totalTrades = static_cast<int>(m.trades.size());
    m.netPnlUsd = equity - cfg.startingCapital;
    m.totalReturnPct = (m.netPnlUsd / cfg.startingCapital) * 100.0;
    m.winRatePct = m.totalTrades > 0 ? (static_cast<double>(wins) / static_cast<double>(m.totalTrades)) * 100.0 : 0.0;
    m.profitFactor = grossLoss > 1e-6 ? grossWin / grossLoss : (grossWin > 0.0 ? 3.5 : 0.0);
    m.maxDrawdownPct = maxDd;

    // Annualized-style Sharpe approximation from bar returns
    if (barReturns.size() > 2) {
        double mean = 0.0;
        for (double r : barReturns) mean += r;
        mean /= static_cast<double>(barReturns.size());
        double var = 0.0;
        for (double r : barReturns) {
            double d = r - mean;
            var += d * d;
        }
        double sd = std::sqrt(var / static_cast<double>(barReturns.size()));
        m.sharpeRatio = sd > 1e-9 ? (mean / sd) * std::sqrt(252.0) : 0.0;
    }

    int lastSig = signals.empty() ? 0 : signals.back();
    m.currentSignal = (lastSig > 0) ? "BUY" : (lastSig < 0 ? "SELL" : "HOLD");
    m.confidence = std::min(95, std::max(40, static_cast<int>(52.0 + m.winRatePct * 0.32 + std::clamp(m.sharpeRatio * 4.0, -10.0, 12.0))));

    return m;
}

} // namespace apex
