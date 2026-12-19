import { NextResponse } from "next/server";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getSymbolInfo, TIMEFRAME_MAP } from "@/lib/symbols";
import { resolveServerKeys } from "@/lib/key-headers";
import { resolveCandles } from "@/lib/market-providers";
import { resolveOrderFlow } from "@/lib/orderflow";
import { resolveMarketNews } from "@/lib/news-providers";
import { runStrategiesMirror } from "@/lib/strategies-mirror";
import type { MarketProviderId, StrategiesResponse, StrategyMetrics, Timeframe } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const symbolParam = searchParams.get("symbol") || "BTCUSDT";
  const tfParam = (searchParams.get("timeframe") || "1h") as Timeframe;
  const provider = (searchParams.get("provider") || "combined") as MarketProviderId;

  const info = getSymbolInfo(symbolParam);
  const timeframe: Timeframe = TIMEFRAME_MAP[tfParam] ? tfParam : "1h";
  const keys = resolveServerKeys(req);

  const [candleData, flow, news] = await Promise.all([
    resolveCandles(info, timeframe, provider, keys),
    resolveOrderFlow(info, provider === "demo"),
    resolveMarketNews(info, keys),
  ]);

  const candles = candleData.candles;
  let strategies: StrategyMetrics[] = [];
  let engine: StrategiesResponse["engine"] = "ts-cpp-mirror";

  // Try executing the real compiled C++20 binary first!
  const binPath = path.join(process.cwd(), "cpp", "apex_strategies");
  if (fs.existsSync(binPath)) {
    try {
      const header = `${flow.buyVolumeRatio} ${flow.imbalance} ${flow.cvdSlope} ${news.sentimentScore} ${news.articles.length}\n`;
      const body = candles
        .map((c) => `${c.time} ${c.open} ${c.high} ${c.low} ${c.close} ${c.volume}`)
        .join("\n");
      const proc = spawnSync(binPath, {
        input: header + body + "\n",
        encoding: "utf8",
        timeout: 4000,
        maxBuffer: 4 * 1024 * 1024,
      });
      if (proc.status === 0 && proc.stdout) {
        const parsed = JSON.parse(proc.stdout) as { strategies?: StrategyMetrics[] };
        if (Array.isArray(parsed.strategies) && parsed.strategies.length > 0) {
          strategies = parsed.strategies;
          engine = "cpp20-native";
        }
      }
    } catch {
      // fall through cleanly to TS mirror (e.g. on Vercel serverless)
    }
  }

  if (strategies.length === 0) {
    strategies = runStrategiesMirror(
      candles,
      {
        buyVolumeRatio: flow.buyVolumeRatio,
        imbalance: flow.imbalance,
        cvdSlope: flow.cvdSlope,
      },
      {
        sentimentScore: news.sentimentScore,
        articleCount: news.articles.length,
      }
    );
    engine = "ts-cpp-mirror";
  }

  strategies.sort((a, b) => b.totalReturnPct - a.totalReturnPct);

  const response: StrategiesResponse = {
    symbol: info.symbol,
    timeframe,
    engine,
    strategies,
    newsSentiment: news.sentimentScore,
    buyVolumeRatio: flow.buyVolumeRatio,
    imbalance: flow.imbalance,
    updatedAt: Date.now(),
  };
  return NextResponse.json(response);
}
