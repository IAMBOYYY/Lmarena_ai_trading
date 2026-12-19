import type { ApiKeysConfig, NewsArticle, NewsResponse, SymbolInfo } from "./types";
import { generateDemoNews } from "./demo-data";

const TIMEOUT_MS = 4500;

const BULL_WORDS = [
  "surge", "rally", "breakout", "bull", "bullish", "gain", "record", "inflow",
  "adopt", "approval", "etf", "upgrade", "beat", "growth", "soar", "accumulate",
  "partnership", "launch", "support", "high", "buy", "optimism", "recovery",
];

const BEAR_WORDS = [
  "crash", "drop", "plunge", "bear", "bearish", "fall", "hack", "outflow",
  "lawsuit", "ban", "downgrade", "miss", "warning", "selloff", "sell-off",
  "liquidat", "fear", "slump", "sec", "fine", "low", "dump", "decline", "risk",
];

export function scoreHeadlineSentiment(text: string): { score: number; sentiment: NewsArticle["sentiment"] } {
  const lower = text.toLowerCase();
  let score = 0;
  for (const w of BULL_WORDS) if (lower.includes(w)) score += 0.28;
  for (const w of BEAR_WORDS) if (lower.includes(w)) score -= 0.28;
  const clamped = Math.max(-1, Math.min(1, Number(score.toFixed(2))));
  return {
    score: clamped,
    sentiment: clamped >= 0.16 ? "bullish" : clamped <= -0.16 ? "bearish" : "neutral",
  };
}

function parseRssItems(xml: string, sourceName: string, limit = 8): NewsArticle[] {
  const articles: NewsArticle[] = [];
  const itemRegex = /<item[\s\S]*?<\/item>/gi;
  const matches = xml.match(itemRegex) ?? [];
  for (let i = 0; i < matches.length && articles.length < limit; i++) {
    const block = matches[i];
    const titleMatch = block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
    const linkMatch = block.match(/<link>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i);
    const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const title = titleMatch?.[1]?.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
    if (!title) continue;
    const { score, sentiment } = scoreHeadlineSentiment(title);
    const ts = dateMatch?.[1] ? Date.parse(dateMatch[1].trim()) : Date.now();
    articles.push({
      id: `rss_${sourceName}_${i}_${Math.floor(ts / 1000)}`,
      title,
      source: sourceName,
      url: linkMatch?.[1]?.trim() || "#",
      publishedAt: Number.isFinite(ts) ? ts : Date.now(),
      sentiment,
      score,
    });
  }
  return articles;
}

export async function resolveMarketNews(
  info: SymbolInfo,
  keys: ApiKeysConfig
): Promise<NewsResponse> {
  const collected: NewsArticle[] = [];
  const sourcesUsed = new Set<string>();
  const queryTerm = info.assetClass === "crypto" ? info.name : info.symbol;

  const jobs: Promise<void>[] = [];

  // 1. Free CryptoCompare News (zero key needed, higher limits with optional key)
  if (info.assetClass === "crypto") {
    jobs.push(
      (async () => {
        const ticker = info.symbol.replace(/USDT$|BTC$/, "");
        const url = `https://min-api.cryptocompare.com/data/v2/news/?lang=EN&categories=${encodeURIComponent(ticker)}`;
        const headers: Record<string, string> = {};
        if (keys.cryptocompareApiKey) headers["authorization"] = `Apikey ${keys.cryptocompareApiKey}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store", headers });
        if (!res.ok) return;
        const data = (await res.json()) as {
          Data?: { id: string; title: string; url: string; published_on: number; source_info?: { name?: string }; body?: string }[];
        };
        if (!Array.isArray(data.Data)) return;
        for (const item of data.Data.slice(0, 6)) {
          const { score, sentiment } = scoreHeadlineSentiment(`${item.title} ${item.body ?? ""}`);
          collected.push({
            id: `cc_${item.id}`,
            title: item.title,
            source: item.source_info?.name || "CryptoCompare",
            url: item.url,
            publishedAt: item.published_on * 1000,
            sentiment,
            score,
          });
        }
        if (data.Data.length > 0) sourcesUsed.add("CryptoCompare");
      })().catch(() => {})
    );

    // Zero-key RSS feeds (CoinDesk)
    jobs.push(
      (async () => {
        const res = await fetch("https://www.coindesk.com/arc/outboundfeeds/rss/", {
          signal: AbortSignal.timeout(TIMEOUT_MS),
          cache: "no-store",
        });
        if (!res.ok) return;
        const xml = await res.text();
        const items = parseRssItems(xml, "CoinDesk RSS", 6);
        if (items.length > 0) {
          collected.push(...items);
          sourcesUsed.add("CoinDesk RSS");
        }
      })().catch(() => {})
    );
  }

  // 2. Free Finnhub Company / General News
  if (keys.finnhubApiKey) {
    jobs.push(
      (async () => {
        const now = new Date();
        const from = new Date(now.getTime() - 7 * 86400 * 1000).toISOString().slice(0, 10);
        const to = now.toISOString().slice(0, 10);
        const url =
          info.assetClass === "stock"
            ? `https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(info.symbol)}&from=${from}&to=${to}&token=${encodeURIComponent(keys.finnhubApiKey)}`
            : `https://finnhub.io/api/v1/news?category=crypto&token=${encodeURIComponent(keys.finnhubApiKey)}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
        if (!res.ok) return;
        const rows = (await res.json()) as { id: number; headline: string; url: string; source: string; datetime: number; summary?: string }[];
        if (!Array.isArray(rows)) return;
        for (const r of rows.slice(0, 6)) {
          const { score, sentiment } = scoreHeadlineSentiment(`${r.headline} ${r.summary ?? ""}`);
          collected.push({
            id: `fh_${r.id}`,
            title: r.headline,
            source: r.source || "Finnhub",
            url: r.url,
            publishedAt: (r.datetime || Math.floor(Date.now() / 1000)) * 1000,
            sentiment,
            score,
          });
        }
        if (rows.length > 0) sourcesUsed.add("Finnhub News");
      })().catch(() => {})
    );
  }

  // 3. Free NewsAPI.org
  if (keys.newsApiKey) {
    jobs.push(
      (async () => {
        const url = `https://newsapi.org/v2/everything?q=${encodeURIComponent(queryTerm + " market")}&sortBy=publishedAt&pageSize=6&language=en&apiKey=${encodeURIComponent(keys.newsApiKey)}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          articles?: { title: string; url: string; publishedAt: string; source?: { name?: string }; description?: string }[];
        };
        if (!Array.isArray(data.articles)) return;
        for (let i = 0; i < data.articles.length; i++) {
          const a = data.articles[i];
          if (!a.title || a.title === "[Removed]") continue;
          const { score, sentiment } = scoreHeadlineSentiment(`${a.title} ${a.description ?? ""}`);
          collected.push({
            id: `na_${i}_${Date.parse(a.publishedAt || "") || Date.now()}`,
            title: a.title,
            source: a.source?.name || "NewsAPI",
            url: a.url,
            publishedAt: Date.parse(a.publishedAt || "") || Date.now(),
            sentiment,
            score,
          });
        }
        if (data.articles.length > 0) sourcesUsed.add("NewsAPI");
      })().catch(() => {})
    );
  }

  // 4. Free GNews.io
  if (keys.gnewsApiKey) {
    jobs.push(
      (async () => {
        const url = `https://gnews.io/api/v4/search?q=${encodeURIComponent(queryTerm)}&lang=en&max=6&apikey=${encodeURIComponent(keys.gnewsApiKey)}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          articles?: { title: string; url: string; publishedAt: string; source?: { name?: string }; description?: string }[];
        };
        if (!Array.isArray(data.articles)) return;
        for (let i = 0; i < data.articles.length; i++) {
          const a = data.articles[i];
          const { score, sentiment } = scoreHeadlineSentiment(`${a.title} ${a.description ?? ""}`);
          collected.push({
            id: `gn_${i}_${Date.parse(a.publishedAt || "") || Date.now()}`,
            title: a.title,
            source: a.source?.name || "GNews",
            url: a.url,
            publishedAt: Date.parse(a.publishedAt || "") || Date.now(),
            sentiment,
            score,
          });
        }
        if (data.articles.length > 0) sourcesUsed.add("GNews");
      })().catch(() => {})
    );
  }

  // 5. Yahoo Finance RSS fallback (zero key, great for stocks/forex)
  if (info.assetClass !== "crypto") {
    jobs.push(
      (async () => {
        const ticker = info.assetClass === "forex" ? `${info.symbol}=X` : info.symbol;
        const url = `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(ticker)}&region=US&lang=en-US`;
        const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
        if (!res.ok) return;
        const xml = await res.text();
        const items = parseRssItems(xml, "Yahoo Finance RSS", 6);
        if (items.length > 0) {
          collected.push(...items);
          sourcesUsed.add("Yahoo Finance RSS");
        }
      })().catch(() => {})
    );
  }

  await Promise.allSettled(jobs);

  if (collected.length === 0) {
    return generateDemoNews(info);
  }

  // Deduplicate by normalized title prefix
  const seen = new Set<string>();
  const unique = collected
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .filter((a) => {
      const k = a.title.toLowerCase().slice(0, 48);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 14);

  const avg = unique.reduce((s, a) => s + a.score, 0) / unique.length;
  return {
    symbol: info.symbol,
    articles: unique,
    sentimentScore: Number(avg.toFixed(3)),
    sentimentLabel: avg >= 0.12 ? "Bullish" : avg <= -0.12 ? "Bearish" : "Neutral",
    sourcesUsed: Array.from(sourcesUsed),
    isLive: true,
    updatedAt: Date.now(),
  };
}
