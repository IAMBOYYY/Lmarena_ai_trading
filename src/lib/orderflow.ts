import type { FootprintLevel, OrderFlowData, SymbolInfo, WhalePrint } from "./types";
import { generateDemoOrderFlow } from "./demo-data";
import { fetchBinanceOrderBook } from "./market-providers";

const BINANCE_HOSTS = ["https://data-api.binance.vision", "https://api.binance.com"];

interface BinanceAggTrade {
  a: number; // aggTradeId
  p: string; // price
  q: string; // qty
  T: number; // timestamp ms
  m: boolean; // true = buyer is maker (so taker SOLD!)
}

export async function resolveOrderFlow(
  info: SymbolInfo,
  preferDemo = false,
  midPrice?: number
): Promise<OrderFlowData> {
  if (!preferDemo && info.binanceSymbol) {
    for (const host of BINANCE_HOSTS) {
      try {
        const [tradesRes, book] = await Promise.all([
          fetch(
            `${host}/api/v3/aggTrades?symbol=${encodeURIComponent(info.binanceSymbol)}&limit=250`,
            { signal: AbortSignal.timeout(4500), cache: "no-store" }
          ),
          fetchBinanceOrderBook(info).catch(() => null),
        ]);

        if (!tradesRes.ok) continue;
        const trades = (await tradesRes.json()) as BinanceAggTrade[];
        if (!Array.isArray(trades) || trades.length < 5) continue;

        let buyVol = 0;
        let sellVol = 0;
        let cvd = 0;
        const cvdSeries: number[] = [];
        const bucketMap = new Map<number, { buy: number; sell: number }>();

        const prices = trades.map((t) => Number(t.p));
        const minP = Math.min(...prices);
        const maxP = Math.max(...prices);
        const step = Math.max(1 / 10 ** info.decimals, (maxP - minP) / 8 || maxP * 0.0005);

        const whaleCandidates: WhalePrint[] = [];

        const sampleEvery = Math.max(1, Math.floor(trades.length / 32));
        trades.forEach((t, idx) => {
          const px = Number(t.p);
          const qty = Number(t.q);
          const isTakerBuy = !t.m;
          if (isTakerBuy) {
            buyVol += qty;
            cvd += qty;
          } else {
            sellVol += qty;
            cvd -= qty;
          }
          if (idx % sampleEvery === 0 || idx === trades.length - 1) {
            cvdSeries.push(Number(cvd.toFixed(4)));
          }

          const bucketKey = Math.round(px / step) * step;
          const b = bucketMap.get(bucketKey) ?? { buy: 0, sell: 0 };
          if (isTakerBuy) b.buy += qty;
          else b.sell += qty;
          bucketMap.set(bucketKey, b);

          whaleCandidates.push({
            id: `bt_${t.a}`,
            time: t.T,
            price: px,
            size: qty,
            usdValue: px * qty,
            side: isTakerBuy ? "buy" : "sell",
          });
        });

        const totalVol = buyVol + sellVol || 1;
        const buyVolumeRatio = buyVol / totalVol;

        let imbalance = (buyVolumeRatio - 0.5) * 2;
        if (book) {
          const bidSum = book.bids.reduce((s, l) => s + l.size, 0);
          const askSum = book.asks.reduce((s, l) => s + l.size, 0);
          const denom = bidSum + askSum || 1;
          imbalance = (bidSum - askSum) / denom;
        }

        const footprint: FootprintLevel[] = Array.from(bucketMap.entries())
          .sort((a, b) => b[0] - a[0])
          .slice(0, 9)
          .map(([price, v]) => ({
            price: Number(price.toFixed(info.decimals)),
            buyVol: Number(v.buy.toFixed(3)),
            sellVol: Number(v.sell.toFixed(3)),
            delta: Number((v.buy - v.sell).toFixed(3)),
          }));

        const whalePrints = whaleCandidates
          .sort((a, b) => b.usdValue - a.usdValue)
          .slice(0, 10)
          .sort((a, b) => b.time - a.time);

        const cvdSlope = cvdSeries.length >= 2
          ? Math.max(-1, Math.min(1, (cvdSeries.at(-1)! - cvdSeries[0]) / Math.max(1e-6, totalVol * 0.5)))
          : 0;

        return {
          symbol: info.symbol,
          buyVolume: Number(buyVol.toFixed(3)),
          sellVolume: Number(sellVol.toFixed(3)),
          buyVolumeRatio: Number(buyVolumeRatio.toFixed(4)),
          netDelta: Number((buyVol - sellVol).toFixed(3)),
          imbalance: Number(imbalance.toFixed(3)),
          cvdSlope: Number(cvdSlope.toFixed(3)),
          cvdSeries,
          footprint,
          whalePrints,
          source: "Binance Public Order Flow",
          isLive: true,
          updatedAt: Date.now(),
        };
      } catch {
        // try next host
      }
    }
  }
  return generateDemoOrderFlow(info, midPrice);
}
