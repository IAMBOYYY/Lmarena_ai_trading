import type { ApiKeysConfig } from "./types";

export const KEY_HEADERS = {
  alphaVantage: "x-apex-alpha-vantage-key",
  finnhub: "x-apex-finnhub-key",
  twelveData: "x-apex-twelve-data-key",
  coingecko: "x-apex-coingecko-key",
  alpacaKey: "x-apex-alpaca-key",
  alpacaSecret: "x-apex-alpaca-secret",
  alpacaBaseUrl: "x-apex-alpaca-base-url",
  gemini: "x-apex-gemini-key",
  groq: "x-apex-groq-key",
  openrouter: "x-apex-openrouter-key",
  openai: "x-apex-openai-key",
  newsApi: "x-apex-news-api-key",
  gnews: "x-apex-gnews-key",
  cryptocompare: "x-apex-cryptocompare-key",
} as const;

export function buildKeyHeaders(keys: Partial<ApiKeysConfig>): Record<string, string> {
  const headers: Record<string, string> = {};
  if (keys.alphaVantageApiKey?.trim()) headers[KEY_HEADERS.alphaVantage] = keys.alphaVantageApiKey.trim();
  if (keys.finnhubApiKey?.trim()) headers[KEY_HEADERS.finnhub] = keys.finnhubApiKey.trim();
  if (keys.twelveDataApiKey?.trim()) headers[KEY_HEADERS.twelveData] = keys.twelveDataApiKey.trim();
  if (keys.coingeckoApiKey?.trim()) headers[KEY_HEADERS.coingecko] = keys.coingeckoApiKey.trim();
  if (keys.alpacaApiKey?.trim()) headers[KEY_HEADERS.alpacaKey] = keys.alpacaApiKey.trim();
  if (keys.alpacaApiSecret?.trim()) headers[KEY_HEADERS.alpacaSecret] = keys.alpacaApiSecret.trim();
  if (keys.alpacaBaseUrl?.trim()) headers[KEY_HEADERS.alpacaBaseUrl] = keys.alpacaBaseUrl.trim();
  if (keys.geminiApiKey?.trim()) headers[KEY_HEADERS.gemini] = keys.geminiApiKey.trim();
  if (keys.groqApiKey?.trim()) headers[KEY_HEADERS.groq] = keys.groqApiKey.trim();
  if (keys.openrouterApiKey?.trim()) headers[KEY_HEADERS.openrouter] = keys.openrouterApiKey.trim();
  if (keys.openaiApiKey?.trim()) headers[KEY_HEADERS.openai] = keys.openaiApiKey.trim();
  if (keys.newsApiKey?.trim()) headers[KEY_HEADERS.newsApi] = keys.newsApiKey.trim();
  if (keys.gnewsApiKey?.trim()) headers[KEY_HEADERS.gnews] = keys.gnewsApiKey.trim();
  if (keys.cryptocompareApiKey?.trim()) headers[KEY_HEADERS.cryptocompare] = keys.cryptocompareApiKey.trim();
  return headers;
}

export function resolveServerKeys(req: Request): ApiKeysConfig {
  const h = req.headers;
  return {
    alphaVantageApiKey: h.get(KEY_HEADERS.alphaVantage)?.trim() || process.env.ALPHA_VANTAGE_API_KEY?.trim() || "",
    finnhubApiKey: h.get(KEY_HEADERS.finnhub)?.trim() || process.env.FINNHUB_API_KEY?.trim() || "",
    twelveDataApiKey: h.get(KEY_HEADERS.twelveData)?.trim() || process.env.TWELVE_DATA_API_KEY?.trim() || "",
    coingeckoApiKey: h.get(KEY_HEADERS.coingecko)?.trim() || process.env.COINGECKO_API_KEY?.trim() || "",
    alpacaApiKey: h.get(KEY_HEADERS.alpacaKey)?.trim() || process.env.ALPACA_API_KEY?.trim() || "",
    alpacaApiSecret: h.get(KEY_HEADERS.alpacaSecret)?.trim() || process.env.ALPACA_API_SECRET?.trim() || "",
    alpacaBaseUrl:
      h.get(KEY_HEADERS.alpacaBaseUrl)?.trim() ||
      process.env.ALPACA_BASE_URL?.trim() ||
      "https://paper-api.alpaca.markets",
    geminiApiKey: h.get(KEY_HEADERS.gemini)?.trim() || process.env.GEMINI_API_KEY?.trim() || "",
    groqApiKey: h.get(KEY_HEADERS.groq)?.trim() || process.env.GROQ_API_KEY?.trim() || "",
    openrouterApiKey: h.get(KEY_HEADERS.openrouter)?.trim() || process.env.OPENROUTER_API_KEY?.trim() || "",
    openaiApiKey: h.get(KEY_HEADERS.openai)?.trim() || process.env.OPENAI_API_KEY?.trim() || "",
    newsApiKey: h.get(KEY_HEADERS.newsApi)?.trim() || process.env.NEWS_API_KEY?.trim() || "",
    gnewsApiKey: h.get(KEY_HEADERS.gnews)?.trim() || process.env.GNEWS_API_KEY?.trim() || "",
    cryptocompareApiKey: h.get(KEY_HEADERS.cryptocompare)?.trim() || process.env.CRYPTOCOMPARE_API_KEY?.trim() || "",
  };
}
