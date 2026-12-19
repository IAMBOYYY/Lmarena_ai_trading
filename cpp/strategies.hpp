#pragma once

#include "trading_engine.hpp"
#include <vector>

namespace apex {

std::vector<StrategyMetrics> runAllStrategies(
    const std::vector<Candle>& candles,
    const OrderFlowContext& flow,
    const NewsContext& news
);

} // namespace apex
