#include "strategies.hpp"

#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

namespace {

std::string jsonEscape(const std::string& s) {
    std::ostringstream o;
    for (char ch : s) {
        switch (ch) {
            case '"': o << "\\\""; break;
            case '\\': o << "\\\\"; break;
            case '\n': o << "\\n"; break;
            case '\r': o << "\\r"; break;
            case '\t': o << "\\t"; break;
            default: o << ch;
        }
    }
    return o.str();
}

} // namespace

// Simple, ultra-fast stdin protocol:
// Line 1: <buyVolumeRatio> <imbalance> <cvdSlope> <newsSentiment> <articleCount>
// Remaining lines: <time> <open> <high> <low> <close> <volume>
int main() {
    std::ios::sync_with_stdio(false);
    std::cin.tie(nullptr);

    apex::OrderFlowContext flow;
    apex::NewsContext news;

    if (!(std::cin >> flow.buyVolumeRatio >> flow.imbalance >> flow.cvdSlope >> news.sentimentScore >> news.articleCount)) {
        std::cerr << "Invalid header input\n";
        return 1;
    }

    std::vector<apex::Candle> candles;
    apex::Candle bar;
    while (std::cin >> bar.time >> bar.open >> bar.high >> bar.low >> bar.close >> bar.volume) {
        candles.push_back(bar);
    }

    if (candles.size() < 5) {
        std::cerr << "Need at least 5 candles\n";
        return 1;
    }

    auto results = apex::runAllStrategies(candles, flow, news);

    std::cout << std::fixed << std::setprecision(4);
    std::cout << "{\"engine\":\"cpp20-native\",\"strategies\":[";
    for (size_t i = 0; i < results.size(); ++i) {
        const auto& m = results[i];
        if (i > 0) std::cout << ",";
        std::cout << "{";
        std::cout << "\"id\":\"" << jsonEscape(m.id) << "\",";
        std::cout << "\"name\":\"" << jsonEscape(m.name) << "\",";
        std::cout << "\"category\":\"" << jsonEscape(m.category) << "\",";
        std::cout << "\"inputs\":\"" << jsonEscape(m.inputs) << "\",";
        std::cout << "\"currentSignal\":\"" << jsonEscape(m.currentSignal) << "\",";
        std::cout << "\"confidence\":" << m.confidence << ",";
        std::cout << "\"totalReturnPct\":" << m.totalReturnPct << ",";
        std::cout << "\"netPnlUsd\":" << m.netPnlUsd << ",";
        std::cout << "\"winRatePct\":" << m.winRatePct << ",";
        std::cout << "\"profitFactor\":" << m.profitFactor << ",";
        std::cout << "\"sharpeRatio\":" << m.sharpeRatio << ",";
        std::cout << "\"maxDrawdownPct\":" << m.maxDrawdownPct << ",";
        std::cout << "\"totalTrades\":" << m.totalTrades << ",";

        std::cout << "\"equityCurve\":[";
        // Downsample curve cleanly if very long
        size_t step = m.equityCurve.size() > 80 ? m.equityCurve.size() / 60 : 1;
        bool firstEq = true;
        for (size_t k = 0; k < m.equityCurve.size(); k += step) {
            if (!firstEq) std::cout << ",";
            firstEq = false;
            std::cout << m.equityCurve[k];
        }
        std::cout << "],";

        std::cout << "\"trades\":[";
        size_t startTrade = m.trades.size() > 25 ? m.trades.size() - 25 : 0;
        for (size_t k = startTrade; k < m.trades.size(); ++k) {
            const auto& t = m.trades[k];
            if (k > startTrade) std::cout << ",";
            std::cout << "{"
                      << "\"entryTime\":" << t.entryTime << ","
                      << "\"exitTime\":" << t.exitTime << ","
                      << "\"entryPrice\":" << t.entryPrice << ","
                      << "\"exitPrice\":" << t.exitPrice << ","
                      << "\"direction\":\"" << (t.direction > 0 ? "LONG" : "SHORT") << "\","
                      << "\"pnlPct\":" << t.pnlPct << ","
                      << "\"pnlUsd\":" << t.pnlUsd << ","
                      << "\"reason\":\"" << jsonEscape(t.reason) << "\""
                      << "}";
        }
        std::cout << "]}";
    }
    std::cout << "]}\n";
    return 0;
}
