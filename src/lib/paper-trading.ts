import type {
  AssetClass,
  OpenOrder,
  OrderSide,
  OrderType,
  PaperAccount,
  TradeFill,
} from "./types";

export const STARTING_PAPER_CASH = 100_000;

export function createInitialPaperAccount(): PaperAccount {
  const now = Date.now();
  return {
    startingCash: STARTING_PAPER_CASH,
    cash: STARTING_PAPER_CASH,
    positions: {},
    openOrders: [],
    tradeHistory: [],
    equityCurve: [
      { time: now - 86400 * 1000 * 6, value: STARTING_PAPER_CASH },
      { time: now, value: STARTING_PAPER_CASH },
    ],
    aiLogs: [],
  };
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export interface PlaceOrderParams {
  symbol: string;
  assetClass: AssetClass;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  marketPrice: number;
  limitPrice?: number;
  feeRateBps: number;
  source?: "manual" | "ai-bot" | "limit-fill";
}

export interface PlaceOrderResult {
  account: PaperAccount;
  error?: string;
  message?: string;
}

export function executePaperOrder(
  account: PaperAccount,
  params: PlaceOrderParams
): PlaceOrderResult {
  const { symbol, assetClass, side, type, quantity, marketPrice, limitPrice, feeRateBps } = params;
  const source = params.source ?? "manual";

  if (!Number.isFinite(quantity) || quantity <= 0) {
    return { account, error: "Quantity must be greater than zero." };
  }
  if (!Number.isFinite(marketPrice) || marketPrice <= 0) {
    return { account, error: "Waiting for a valid market price." };
  }

  // Handle limit orders that should sit open until price hits target
  if (type === "limit") {
    if (!limitPrice || !Number.isFinite(limitPrice) || limitPrice <= 0) {
      return { account, error: "Please enter a valid limit price." };
    }
    const shouldFillImmediately =
      (side === "buy" && limitPrice >= marketPrice) ||
      (side === "sell" && limitPrice <= marketPrice);

    if (!shouldFillImmediately) {
      // Reserve check
      if (side === "buy") {
        const estimatedCost = quantity * limitPrice * (1 + feeRateBps / 10000);
        if (estimatedCost > account.cash) {
          return { account, error: "Insufficient paper cash balance for this limit buy." };
        }
      } else {
        const held = account.positions[symbol]?.quantity ?? 0;
        if (quantity > held + 1e-9) {
          return { account, error: `Insufficient ${symbol} balance (holding ${held.toFixed(6)}).` };
        }
      }

      const openOrder: OpenOrder = {
        id: createId("ord"),
        symbol,
        side,
        type: "limit",
        quantity,
        limitPrice,
        createdAt: Date.now(),
        status: "open",
      };
      return {
        account: {
          ...account,
          openOrders: [openOrder, ...account.openOrders],
        },
        message: `Limit ${side.toUpperCase()} placed: ${quantity} ${symbol} @ $${limitPrice}`,
      };
    }
  }

  // Immediate market fill
  const fillPrice = type === "limit" && limitPrice ? limitPrice : marketPrice;
  const notional = quantity * fillPrice;
  const fee = notional * (feeRateBps / 10000);
  const nextPositions = { ...account.positions };
  let nextCash = account.cash;
  let realizedPnl: number | undefined;

  if (side === "buy") {
    const totalDebit = notional + fee;
    if (totalDebit > nextCash + 1e-6) {
      return { account, error: "Insufficient paper cash balance." };
    }
    nextCash -= totalDebit;
    const existing = nextPositions[symbol];
    if (existing) {
      const newQty = existing.quantity + quantity;
      const newAvg = (existing.avgEntryPrice * existing.quantity + notional) / newQty;
      nextPositions[symbol] = { ...existing, quantity: newQty, avgEntryPrice: newAvg };
    } else {
      nextPositions[symbol] = {
        symbol,
        quantity,
        avgEntryPrice: fillPrice,
        assetClass,
        openedAt: Date.now(),
      };
    }
  } else {
    const existing = nextPositions[symbol];
    if (!existing || existing.quantity + 1e-9 < quantity) {
      return {
        account,
        error: `Insufficient ${symbol} position to sell (holding ${(existing?.quantity ?? 0).toFixed(6)}).`,
      };
    }
    const sellQty = Math.min(quantity, existing.quantity);
    realizedPnl = (fillPrice - existing.avgEntryPrice) * sellQty - fee;
    nextCash += sellQty * fillPrice - fee;
    const remaining = existing.quantity - sellQty;
    if (remaining <= 1e-8) {
      delete nextPositions[symbol];
    } else {
      nextPositions[symbol] = { ...existing, quantity: remaining };
    }
  }

  const fill: TradeFill = {
    id: createId("trd"),
    symbol,
    side,
    type,
    quantity,
    price: fillPrice,
    total: notional,
    fee,
    realizedPnl,
    source,
    timestamp: Date.now(),
  };

  return {
    account: {
      ...account,
      cash: Math.max(0, nextCash),
      positions: nextPositions,
      tradeHistory: [fill, ...account.tradeHistory].slice(0, 200),
    },
    message: `${side.toUpperCase()} filled: ${quantity.toFixed(4)} ${symbol} @ $${fillPrice.toFixed(2)}`,
  };
}

export function computePortfolioEquity(
  account: PaperAccount,
  prices: Record<string, number>
): { equity: number; positionsValue: number; unrealizedPnl: number; realizedPnl: number } {
  let positionsValue = 0;
  let unrealizedPnl = 0;

  for (const pos of Object.values(account.positions)) {
    const price = prices[pos.symbol] ?? pos.avgEntryPrice;
    const marketVal = pos.quantity * price;
    positionsValue += marketVal;
    unrealizedPnl += (price - pos.avgEntryPrice) * pos.quantity;
  }

  const realizedPnl = account.tradeHistory.reduce((sum, t) => sum + (t.realizedPnl ?? 0), 0);
  return {
    equity: account.cash + positionsValue,
    positionsValue,
    unrealizedPnl,
    realizedPnl,
  };
}
