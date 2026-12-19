# ApexTrade AI — Trading Dashboard & Bot Workspace.

A Vercel-ready **Next.js (App Router)** trading dashboard featuring interactive candlestick charts, free API key management directly in the web UI (with seamless migration to Vercel Environment Variables), live technical AI signals, and a built-in **$100,000 Paper Trading Engine**.

## Features

- **Interactive Candlestick Chart** (`lightweight-charts` v5)
  - Candlesticks, Line, and Area chart modes
  - Multi-timeframe switcher (`1m`, `5m`, `15m`, `1h`, `4h`, `1D`)
  - Toggleable overlays: **EMA 9**, **EMA 21**, **SMA 50**, **Bollinger Bands**, **Volume Histogram**, and synchronized **RSI (14)** sub-pane
  - Real-time OHLCV crosshair readout, auto-refresh, and reset zoom
- **Free API Keys Manager (Browser → Vercel Env Ready)**
  - Enter free keys directly inside **Settings → API Keys** (stored in browser `localStorage` only — never committed to Git)
  - Built-in **Test Connection** button for every provider
  - Every API route reads your browser override first and automatically falls back to **Vercel Environment Variables (`process.env`)** when deployed
  - One-click **Copy `.env` for Vercel** and **Download `.env.local`** helpers
- **Supported Free Providers**
  - **Crypto (No Key Needed):** Binance Public (`data-api.binance.vision`, Vercel US-friendly) + CoinGecko Demo fallback
  - **Stocks & Forex (Free API Keys):** Twelve Data, Finnhub, Alpha Vantage
  - **AI Signal Analysis:** Built-in Quant Engine (free, no key) + optional Google Gemini, Groq (Llama 3.3), OpenRouter free models, or OpenAI
  - **Paper Broker (Optional):** Built-in $100K paper engine + optional Alpaca Paper Trading connection test
- **Graceful Demo Fallback**
  - If an API key isn't configured or an upstream API is unreachable, the dashboard clearly badges **`DEMO`** and displays deterministic multi-timeframe simulated candles so you can always test the UI and paper trading flow.
- **Paper Trading Engine & Portfolio**
  - Market and Limit Buy/Sell orders with simulated fees, auto-fill check on limit orders, live unrealized/realized P&L, equity curve chart, open orders, trade history, and one-click reset.
- **AI Bot Lab (Phase 1 — Signal Mode)**
  - Multi-symbol technical scanner (EMA, SMA, RSI, MACD, Bollinger score) with one-click paper-trade execution and AI activity log.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Optionally copy `.env.example` to `.env.local` and add your free API keys.

## Deploying to Vercel

1. Push this repository to GitHub (already connected).
2. Go to [vercel.com/new](https://vercel.com/new) and import `IAMBOYYY/Lmarena_ai_trading`.
3. Click **Deploy** — Vercel auto-detects Next.js with zero extra config.
4. *(Optional, recommended later)* Move any keys you tested in the **Settings** page into **Vercel Project Settings → Environment Variables**:
   - `TWELVE_DATA_API_KEY`
   - `FINNHUB_API_KEY`
   - `ALPHA_VANTAGE_API_KEY`
   - `COINGECKO_API_KEY`
   - `ALPACA_API_KEY`, `ALPACA_API_SECRET`, `ALPACA_BASE_URL`
   - `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `OPENAI_API_KEY`
5. Redeploy in Vercel, then open **Settings → Check Vercel Env** — badges automatically switch to **`Vercel Env`**, and you can clear browser-stored keys.

## Roadmap

- **Phase 1 (Current):** Trading dashboard, candlesticks, indicators, free API keys manager, Vercel env readiness, AI signal scanner, and paper trading.
- **Phase 2 (Next):** Automated strategy backtesting, Alpaca live paper order routing, scheduled AI bot execution via Vercel Cron, and trade alerts (Telegram/Discord).

> **Disclaimer:** This project is for educational and paper-trading purposes only. Simulated signals are not financial advice.
