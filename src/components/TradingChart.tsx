"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type SeriesType,
  type Time,
} from "lightweight-charts";
import {
  AreaChart,
  CandlestickChart as CandleIcon,
  Layers,
  LineChart,
  Maximize2,
  Minus,
  MousePointer2,
  MoveUpRight,
  RefreshCw,
  Square,
  Trash2,
  TrendingUp,
  Undo2,
} from "lucide-react";
import type {
  Candle,
  ChartDrawing,
  ChartDrawingPoint,
  DrawingToolType,
  MarketProviderId,
  ProviderSourceSummary,
  Timeframe,
} from "@/lib/types";
import { TIMEFRAMES } from "@/lib/symbols";
import { calcBollingerBands, calcEMA, calcRSI, calcSMA } from "@/lib/indicators";
import { formatPrice, formatVolume } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useApp } from "@/lib/store";

type ChartMode = "candles" | "line" | "area";

const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
const TOOL_COLOR: Record<Exclude<DrawingToolType, "cursor">, string> = {
  hline: "#38bdf8",
  trendline: "#f59e0b",
  ray: "#10b981",
  rect: "#8b5cf6",
  fib: "#38bdf8",
};

interface TradingChartProps {
  symbolKey: string;
  symbol: string;
  decimals: number;
  candles: Candle[];
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  onRefresh: () => void;
  loading: boolean;
  isLive: boolean;
  source: string;
  sources?: ProviderSourceSummary[];
  consensusSpreadPct?: number;
  notice?: string;
}

export function TradingChart({
  symbolKey,
  symbol,
  decimals,
  candles,
  timeframe,
  onTimeframeChange,
  onRefresh,
  loading,
  sources,
  consensusSpreadPct,
  notice,
}: TradingChartProps) {
  const { settings, updateSettings, drawingsBySymbol, addDrawing, undoDrawing, clearDrawings } = useApp();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);

  const [mode, setMode] = useState<ChartMode>("candles");
  const [showEma9, setShowEma9] = useState(true);
  const [showEma21, setShowEma21] = useState(true);
  const [showSma50, setShowSma50] = useState(false);
  const [showBB, setShowBB] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showRsi, setShowRsi] = useState(true);
  const [hovered, setHovered] = useState<Candle | null>(null);

  const [tool, setTool] = useState<DrawingToolType>("cursor");
  const [pendingPoint, setPendingPoint] = useState<ChartDrawingPoint | null>(null);
  const [cursorPoint, setCursorPoint] = useState<ChartDrawingPoint | null>(null);

  const drawings = useMemo(() => drawingsBySymbol[symbolKey] ?? [], [drawingsBySymbol, symbolKey]);
  const latest = candles.at(-1) ?? null;
  const activeBar = hovered ?? latest;

  const indicators = useMemo(() => {
    return {
      ema9: calcEMA(candles, 9),
      ema21: calcEMA(candles, 21),
      sma50: calcSMA(candles, 50),
      bb: calcBollingerBands(candles, 20, 2),
      rsi: calcRSI(candles, 14),
    };
  }, [candles]);

  // Draw graphic overlays onto synchronized canvas
  const renderDrawings = useCallback(() => {
    const canvas = canvasRef.current;
    const chart = chartRef.current;
    const series = mainSeriesRef.current;
    if (!canvas || !chart || !series) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const timeScale = chart.timeScale();
    const toX = (t: number) => timeScale.timeToCoordinate(t as Time);
    const toY = (p: number) => series.priceToCoordinate(p);

    const drawSingle = (d: ChartDrawing, isPreview = false) => {
      ctx.save();
      ctx.strokeStyle = d.color;
      ctx.fillStyle = d.color;
      ctx.lineWidth = isPreview ? 1.5 : 1.75;
      if (isPreview) ctx.setLineDash([5, 4]);

      if (d.type === "hline" && d.points[0]) {
        const y = toY(d.points[0].price);
        if (y !== null) {
          ctx.beginPath();
          ctx.setLineDash([6, 4]);
          ctx.moveTo(0, y);
          ctx.lineTo(width - 62, y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = "600 10px ui-monospace, monospace";
          ctx.fillStyle = d.color;
          ctx.fillRect(width - 64, y - 8, 62, 16);
          ctx.fillStyle = "#061019";
          ctx.fillText(formatPrice(d.points[0].price, decimals), width - 60, y + 3.5);
        }
      } else if ((d.type === "trendline" || d.type === "ray") && d.points.length >= 2) {
        const x1 = toX(d.points[0].time);
        const y1 = toY(d.points[0].price);
        const x2 = toX(d.points[1].time);
        const y2 = toY(d.points[1].price);
        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          if (d.type === "ray" && Math.abs(x2 - x1) > 1) {
            const slope = (y2 - y1) / (x2 - x1);
            const endX = x2 >= x1 ? width : 0;
            const endY = y1 + slope * (endX - x1);
            ctx.lineTo(endX, endY);
          } else {
            ctx.lineTo(x2, y2);
          }
          ctx.stroke();

          // Anchor dots
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(x1, y1, 3, 0, Math.PI * 2);
          ctx.arc(x2, y2, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (d.type === "rect" && d.points.length >= 2) {
        const x1 = toX(d.points[0].time);
        const y1 = toY(d.points[0].price);
        const x2 = toX(d.points[1].time);
        const y2 = toY(d.points[1].price);
        if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
          const rx = Math.min(x1, x2);
          const ry = Math.min(y1, y2);
          const rw = Math.abs(x2 - x1);
          const rh = Math.abs(y2 - y1);
          ctx.fillStyle = "rgba(139, 92, 246, 0.14)";
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeStyle = d.color;
          ctx.strokeRect(rx, ry, rw, rh);
        }
      } else if (d.type === "fib" && d.points.length >= 2) {
        const x1 = toX(d.points[0].time);
        const x2 = toX(d.points[1].time);
        const p1 = d.points[0].price;
        const p2 = d.points[1].price;
        const leftX = x1 !== null && x2 !== null ? Math.min(x1, x2) : 0;
        const rightX = x1 !== null && x2 !== null ? Math.max(x1, x2, width * 0.65) : width - 64;
        const diff = p2 - p1;
        ctx.font = "600 10px ui-monospace, monospace";
        for (const lvl of FIB_LEVELS) {
          const px = p2 - diff * lvl;
          const y = toY(px);
          if (y === null) continue;
          const isGolden = lvl === 0.618 || lvl === 0.5;
          ctx.strokeStyle = isGolden ? "#f59e0b" : "rgba(56, 189, 248, 0.65)";
          ctx.lineWidth = isGolden ? 1.5 : 1;
          ctx.setLineDash(isGolden ? [] : [4, 4]);
          ctx.beginPath();
          ctx.moveTo(leftX, y);
          ctx.lineTo(rightX, y);
          ctx.stroke();
          ctx.fillStyle = isGolden ? "#f59e0b" : "#93c5fd";
          ctx.fillText(`${(lvl * 100).toFixed(1)}% · $${formatPrice(px, decimals)}`, leftX + 6, y - 3);
        }
      }

      ctx.restore();
    };

    for (const d of drawings) drawSingle(d);

    // Live interactive preview while placing 2nd point
    if (tool !== "cursor" && tool !== "hline" && pendingPoint && cursorPoint) {
      drawSingle(
        {
          id: "preview",
          symbol: symbolKey,
          type: tool,
          points: [pendingPoint, cursorPoint],
          color: TOOL_COLOR[tool],
        },
        true
      );
    }
  }, [drawings, decimals, pendingPoint, cursorPoint, symbolKey, tool]);

  // Build / refresh lightweight-charts instance
  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: "#0b0f16" },
        textColor: "#8492a6",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, monospace",
        fontSize: 11,
        panes: {
          separatorColor: "#1a2230",
          separatorHoverColor: "#38bdf8",
        },
      },
      grid: {
        vertLines: { color: "rgba(26, 34, 48, 0.5)" },
        horzLines: { color: "rgba(26, 34, 48, 0.5)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(56, 189, 248, 0.45)", width: 1, style: LineStyle.Dashed },
        horzLine: { color: "rgba(56, 189, 248, 0.45)", width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: "#1a2230",
        scaleMargins: { top: 0.08, bottom: showVolume ? 0.24 : 0.08 },
      },
      timeScale: {
        borderColor: "#1a2230",
        timeVisible: timeframe !== "1d",
        secondsVisible: false,
      },
    });
    chartRef.current = chart;

    const priceFormat = {
      type: "price" as const,
      precision: decimals,
      minMove: 1 / 10 ** decimals,
    };

    const byTime = new Map<number, Candle>();
    candles.forEach((c) => byTime.set(c.time, c));

    let mainSeries: ISeriesApi<SeriesType>;
    if (mode === "candles") {
      mainSeries = chart.addSeries(CandlestickSeries, {
        upColor: "#10b981",
        downColor: "#f43f5e",
        borderUpColor: "#10b981",
        borderDownColor: "#f43f5e",
        wickUpColor: "#10b981",
        wickDownColor: "#f43f5e",
        priceFormat,
      });
      mainSeries.setData(
        candles.map((c) => ({
          time: c.time as Time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
    } else if (mode === "line") {
      mainSeries = chart.addSeries(LineSeries, { color: "#38bdf8", lineWidth: 2, priceFormat });
      mainSeries.setData(candles.map((c) => ({ time: c.time as Time, value: c.close })));
    } else {
      mainSeries = chart.addSeries(AreaSeries, {
        lineColor: "#38bdf8",
        topColor: "rgba(56, 189, 248, 0.28)",
        bottomColor: "rgba(56, 189, 248, 0.01)",
        lineWidth: 2,
        priceFormat,
      });
      mainSeries.setData(candles.map((c) => ({ time: c.time as Time, value: c.close })));
    }
    mainSeriesRef.current = mainSeries;

    if (showVolume && candles.some((c) => c.volume > 0)) {
      const vol = chart.addSeries(HistogramSeries, { priceFormat: { type: "volume" }, priceScaleId: "" });
      vol.priceScale().applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });
      vol.setData(
        candles.map((c) => ({
          time: c.time as Time,
          value: c.volume,
          color: c.close >= c.open ? "rgba(16, 185, 129, 0.26)" : "rgba(244, 63, 94, 0.26)",
        }))
      );
    }

    if (showEma9 && indicators.ema9.length > 0) {
      const s = chart.addSeries(LineSeries, { color: "#38bdf8", lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      s.setData(indicators.ema9.map((p) => ({ time: p.time as Time, value: p.value })));
    }
    if (showEma21 && indicators.ema21.length > 0) {
      const s = chart.addSeries(LineSeries, { color: "#f59e0b", lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      s.setData(indicators.ema21.map((p) => ({ time: p.time as Time, value: p.value })));
    }
    if (showSma50 && indicators.sma50.length > 0) {
      const s = chart.addSeries(LineSeries, { color: "#a78bfa", lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      s.setData(indicators.sma50.map((p) => ({ time: p.time as Time, value: p.value })));
    }
    if (showBB && indicators.bb.upper.length > 0) {
      const u = chart.addSeries(LineSeries, { color: "rgba(148,163,184,0.5)", lineWidth: 1, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false });
      const l = chart.addSeries(LineSeries, { color: "rgba(148,163,184,0.5)", lineWidth: 1, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false });
      u.setData(indicators.bb.upper.map((p) => ({ time: p.time as Time, value: p.value })));
      l.setData(indicators.bb.lower.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    if (showRsi && indicators.rsi.length > 0) {
      const rsiSeries = chart.addSeries(
        LineSeries,
        {
          color: "#a78bfa",
          lineWidth: 2,
          priceLineVisible: false,
          priceFormat: { type: "price", precision: 1, minMove: 0.1 },
        },
        1
      );
      rsiSeries.setData(indicators.rsi.map((p) => ({ time: p.time as Time, value: p.value })));
      rsiSeries.createPriceLine({ price: 70, color: "rgba(244,63,94,0.45)", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "70" });
      rsiSeries.createPriceLine({ price: 30, color: "rgba(16,185,129,0.45)", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "30" });
      const panes = chart.panes();
      if (panes[1]) panes[1].setHeight(100);
    }

    chart.timeScale().fitContent();

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== "number") {
        setHovered(null);
        return;
      }
      setHovered(byTime.get(param.time) ?? null);
    });

    chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      renderDrawings();
    });

    const observer = new ResizeObserver(() => {
      if (!containerRef.current) return;
      chart.applyOptions({
        width: containerRef.current.clientWidth,
        height: containerRef.current.clientHeight,
      });
      renderDrawings();
    });
    observer.observe(el);

    requestAnimationFrame(renderDrawings);

    return () => {
      observer.disconnect();
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
    };
  }, [candles, decimals, mode, showEma9, showEma21, showSma50, showBB, showVolume, showRsi, timeframe, indicators, renderDrawings]);

  useEffect(() => {
    renderDrawings();
  }, [renderDrawings]);

  // Convert mouse click on drawing overlay into real (time, price)
  const coordToPoint = (clientX: number, clientY: number): ChartDrawingPoint | null => {
    const chart = chartRef.current;
    const series = mainSeriesRef.current;
    const canvas = canvasRef.current;
    if (!chart || !series || !canvas || candles.length === 0) return null;

    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const price = series.coordinateToPrice(y);
    if (price === null || !Number.isFinite(price)) return null;

    const rawTime = chart.timeScale().coordinateToTime(x);
    let time = typeof rawTime === "number" ? rawTime : candles.at(-1)!.time;
    if (typeof rawTime !== "number") {
      // Fallback: estimate closest bar time from coordinate ratio
      const logical = chart.timeScale().coordinateToLogical(x);
      if (logical !== null) {
        const idx = Math.max(0, Math.min(candles.length - 1, Math.round(logical)));
        time = candles[idx].time;
      }
    }
    return { time, price: Number(price) };
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool === "cursor") return;
    const pt = coordToPoint(e.clientX, e.clientY);
    if (!pt) return;

    if (tool === "hline") {
      addDrawing(symbolKey, {
        id: `drw_${Date.now().toString(36)}`,
        symbol: symbolKey,
        type: "hline",
        points: [pt],
        color: TOOL_COLOR.hline,
      });
      setTool("cursor");
      return;
    }

    if (!pendingPoint) {
      setPendingPoint(pt);
      setCursorPoint(pt);
    } else {
      addDrawing(symbolKey, {
        id: `drw_${Date.now().toString(36)}`,
        symbol: symbolKey,
        type: tool,
        points: [pendingPoint, pt],
        color: TOOL_COLOR[tool],
      });
      setPendingPoint(null);
      setCursorPoint(null);
      setTool("cursor");
    }
  };

  const handleCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool === "cursor" || !pendingPoint) return;
    const pt = coordToPoint(e.clientX, e.clientY);
    if (pt) setCursorPoint(pt);
  };

  const barPositive = activeBar ? activeBar.close >= activeBar.open : true;
  const barPct =
    activeBar && activeBar.open > 0 ? ((activeBar.close - activeBar.open) / activeBar.open) * 100 : 0;

  return (
    <div className="flex flex-col rounded-xl border border-[#1a2230] bg-[#0b0f16] overflow-hidden">
      {/* Clean Top Chart Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2230] px-3 py-2 bg-[#0d121b]">
        {/* Timeframes */}
        <div className="flex items-center gap-1">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf.id}
              onClick={() => onTimeframeChange(tf.id)}
              className={cn(
                "rounded-md px-2 py-1 text-[11px] font-semibold font-mono transition-colors",
                timeframe === tf.id
                  ? "bg-sky-500/20 text-sky-300 border border-sky-500/35"
                  : "text-[#8492a6] hover:text-white hover:bg-[#151c29] border border-transparent"
              )}
            >
              {tf.label}
            </button>
          ))}
        </div>

        {/* Multi-Chart Feed Switcher + Chart Mode + Indicators */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md border border-[#1a2230] bg-[#080c12] px-2 py-1">
            <Layers className="h-3 w-3 text-sky-400 shrink-0" />
            <select
              value={settings.preferredMarketProvider}
              onChange={(e) =>
                updateSettings({ preferredMarketProvider: e.target.value as MarketProviderId })
              }
              aria-label="Chart data source"
              className="bg-transparent text-[10px] font-semibold text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="combined" className="bg-[#0b0f16]">Combined Best</option>
              <option value="binance" className="bg-[#0b0f16]">Binance Public</option>
              <option value="twelvedata" className="bg-[#0b0f16]">Twelve Data</option>
              <option value="finnhub" className="bg-[#0b0f16]">Finnhub</option>
              <option value="alphavantage" className="bg-[#0b0f16]">Alpha Vantage</option>
              <option value="coingecko" className="bg-[#0b0f16]">CoinGecko</option>
              <option value="demo" className="bg-[#0b0f16]">Demo Sim</option>
            </select>
          </div>

          <div className="flex items-center rounded-md border border-[#1a2230] bg-[#080c12] p-0.5">
            {(
              [
                { id: "candles", Icon: CandleIcon, title: "Candles" },
                { id: "line", Icon: LineChart, title: "Line" },
                { id: "area", Icon: AreaChart, title: "Area" },
              ] as const
            ).map(({ id, Icon, title }) => (
              <button
                key={id}
                onClick={() => setMode(id)}
                title={title}
                className={cn(
                  "rounded p-1 transition-colors",
                  mode === id ? "bg-[#192335] text-sky-300" : "text-[#64748b] hover:text-white"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>

          <div className="hidden sm:flex items-center gap-1 text-[10px] font-semibold">
            <ToggleChip active={showEma9} onClick={() => setShowEma9((v) => !v)} color="text-sky-400">EMA9</ToggleChip>
            <ToggleChip active={showEma21} onClick={() => setShowEma21((v) => !v)} color="text-amber-400">EMA21</ToggleChip>
            <ToggleChip active={showSma50} onClick={() => setShowSma50((v) => !v)} color="text-violet-400">SMA50</ToggleChip>
            <ToggleChip active={showBB} onClick={() => setShowBB((v) => !v)} color="text-slate-300">BB</ToggleChip>
            <ToggleChip active={showVolume} onClick={() => setShowVolume((v) => !v)} color="text-emerald-400">VOL</ToggleChip>
            <ToggleChip active={showRsi} onClick={() => setShowRsi((v) => !v)} color="text-violet-400">RSI</ToggleChip>
          </div>

          <div className="flex items-center gap-0.5 pl-1 border-l border-[#1a2230]">
            <button onClick={() => chartRef.current?.timeScale().fitContent()} title="Reset zoom" className="rounded p-1.5 text-[#8492a6] hover:text-white hover:bg-[#151c29]">
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button onClick={onRefresh} title="Refresh chart" className="rounded p-1.5 text-[#8492a6] hover:text-white hover:bg-[#151c29]">
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin text-sky-400")} />
            </button>
          </div>
        </div>
      </div>

      {/* OHLCV Readout + Multi-Source Consensus Strip */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-1.5 border-b border-[#141a24] bg-[#0b0f16] text-[11px] font-mono tabular-nums">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span className="font-sans font-semibold text-white">{symbol}</span>
          {activeBar && (
            <>
              <span className="text-[#78869e]">O <span className={barPositive ? "text-emerald-400" : "text-rose-400"}>{formatPrice(activeBar.open, decimals)}</span></span>
              <span className="text-[#78869e]">H <span className={barPositive ? "text-emerald-400" : "text-rose-400"}>{formatPrice(activeBar.high, decimals)}</span></span>
              <span className="text-[#78869e]">L <span className={barPositive ? "text-emerald-400" : "text-rose-400"}>{formatPrice(activeBar.low, decimals)}</span></span>
              <span className="text-[#78869e]">C <span className={barPositive ? "text-emerald-400" : "text-rose-400"}>{formatPrice(activeBar.close, decimals)}</span></span>
              <span className={cn("font-semibold", barPositive ? "text-emerald-400" : "text-rose-400")}>
                {barPct >= 0 ? "+" : ""}{barPct.toFixed(2)}%
              </span>
              {activeBar.volume > 0 && (
                <span className="text-[#78869e]">V <span className="text-slate-300">{formatVolume(activeBar.volume)}</span></span>
              )}
            </>
          )}
        </div>
        <div className="flex items-center gap-2 text-[10px]">
          {tool !== "cursor" && (
            <span className="text-sky-300 font-sans font-medium">
              {tool === "hline" ? "Click chart to place line" : pendingPoint ? "Click 2nd point to finish" : "Click start point"}
            </span>
          )}
          {sources && sources.length > 1 && (
            <span className="text-emerald-400 font-sans">
              {sources.length} feeds · Δ {consensusSpreadPct?.toFixed(3)}%
            </span>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-3 py-1.5 bg-amber-500/8 border-b border-amber-500/20 text-[11px] text-amber-300/90 truncate">
          {notice}
        </div>
      )}

      {/* Main Chart Body with Left Drawing Toolbar */}
      <div className="flex h-[440px] sm:h-[490px] w-full">
        {/* Vertical Graphic Drawing Rail */}
        <div className="w-10 shrink-0 flex flex-col items-center gap-1 py-2 border-r border-[#1a2230] bg-[#0a0e15]">
          {(
            [
              { id: "cursor", Icon: MousePointer2, label: "Pointer / Pan" },
              { id: "hline", Icon: Minus, label: "Horizontal Line (S/R)" },
              { id: "trendline", Icon: TrendingUp, label: "Trendline (2 clicks)" },
              { id: "ray", Icon: MoveUpRight, label: "Extended Ray (2 clicks)" },
              { id: "rect", Icon: Square, label: "Price Zone Box (2 clicks)" },
            ] as const
          ).map(({ id, Icon, label }) => (
            <button
              key={id}
              onClick={() => {
                setTool(id);
                setPendingPoint(null);
              }}
              title={label}
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-md transition-colors",
                tool === id
                  ? "bg-sky-500/22 text-sky-300 border border-sky-500/40"
                  : "text-[#78869e] hover:text-white hover:bg-[#141b27]"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}

          {/* Fibonacci Retracement button */}
          <button
            onClick={() => {
              setTool("fib");
              setPendingPoint(null);
            }}
            title="Fibonacci Retracement (2 clicks)"
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-md text-[10px] font-bold font-mono transition-colors",
              tool === "fib"
                ? "bg-sky-500/22 text-sky-300 border border-sky-500/40"
                : "text-[#78869e] hover:text-white hover:bg-[#141b27]"
            )}
          >
            Fib
          </button>

          <div className="my-1 h-px w-5 bg-[#1a2230]" />

          <button
            onClick={() => undoDrawing(symbolKey)}
            disabled={drawings.length === 0}
            title="Undo last drawing"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#78869e] hover:text-white hover:bg-[#141b27] disabled:opacity-30"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => clearDrawings(symbolKey)}
            disabled={drawings.length === 0}
            title="Clear all drawings"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#78869e] hover:text-rose-400 hover:bg-[#141b27] disabled:opacity-30"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Chart Canvas + Drawing Overlay */}
        <div className="relative flex-1 min-w-0 h-full bg-[#0b0f16]">
          {candles.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-[#8492a6]">
              Loading candlestick chart...
            </div>
          ) : (
            <div ref={containerRef} className="h-full w-full" />
          )}
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            onMouseMove={handleCanvasMove}
            className={cn(
              "absolute inset-0 h-full w-full z-10",
              tool === "cursor" ? "pointer-events-none" : "cursor-crosshair"
            )}
          />
        </div>
      </div>

      {/* Subtle Multi-Chart Consensus Footer (shown when multiple feeds return data) */}
      {sources && sources.length > 1 && (
        <div className="flex flex-wrap items-center gap-3 px-3 py-1.5 border-t border-[#1a2230] bg-[#0a0e15] text-[10px] font-mono">
          <span className="font-sans font-semibold text-[#8492a6] uppercase tracking-wider">Feed Consensus:</span>
          {sources.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1.5 text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {s.name}: <strong>${formatPrice(s.lastClose, decimals)}</strong>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function ToggleChip({
  active,
  onClick,
  color,
  children,
}: {
  active: boolean;
  onClick: () => void;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "rounded px-1.5 py-0.5 border transition-colors",
        active
          ? `bg-[#141d2b] border-[#29374f] ${color}`
          : "bg-transparent border-transparent text-[#5e6b80] hover:text-[#94a3b8]"
      )}
    >
      {children}
    </button>
  );
}
