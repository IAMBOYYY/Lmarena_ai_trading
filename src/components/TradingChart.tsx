"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  type Time,
} from "lightweight-charts";
import {
  AreaChart,
  CandlestickChart as CandleIcon,
  LineChart,
  Maximize2,
  RefreshCw,
} from "lucide-react";
import type { Candle, Timeframe } from "@/lib/types";
import { TIMEFRAMES } from "@/lib/symbols";
import { calcBollingerBands, calcEMA, calcRSI, calcSMA } from "@/lib/indicators";
import { formatPrice, formatVolume } from "@/lib/format";
import { cn } from "@/lib/utils";

type ChartMode = "candles" | "line" | "area";

interface TradingChartProps {
  symbol: string;
  decimals: number;
  candles: Candle[];
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  onRefresh: () => void;
  loading: boolean;
  isLive: boolean;
  source: string;
  notice?: string;
}

export function TradingChart({
  symbol,
  decimals,
  candles,
  timeframe,
  onTimeframeChange,
  onRefresh,
  loading,
  notice,
}: TradingChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const [mode, setMode] = useState<ChartMode>("candles");
  const [showEma9, setShowEma9] = useState(true);
  const [showEma21, setShowEma21] = useState(true);
  const [showSma50, setShowSma50] = useState(false);
  const [showBB, setShowBB] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showRsi, setShowRsi] = useState(true);
  const [hovered, setHovered] = useState<Candle | null>(null);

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

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: "#0b0f16" },
        textColor: "#8b98ae",
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace',
        fontSize: 11,
        panes: {
          separatorColor: "#1d2533",
          separatorHoverColor: "#38bdf8",
        },
      },
      grid: {
        vertLines: { color: "rgba(29, 37, 51, 0.55)" },
        horzLines: { color: "rgba(29, 37, 51, 0.55)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(56, 189, 248, 0.45)", width: 1, style: LineStyle.Dashed },
        horzLine: { color: "rgba(56, 189, 248, 0.45)", width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: "#1d2533",
        scaleMargins: {
          top: 0.08,
          bottom: showVolume ? 0.24 : 0.08,
        },
      },
      timeScale: {
        borderColor: "#1d2533",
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

    // Main price series
    if (mode === "candles") {
      const series = chart.addSeries(CandlestickSeries, {
        upColor: "#10b981",
        downColor: "#f43f5e",
        borderUpColor: "#10b981",
        borderDownColor: "#f43f5e",
        wickUpColor: "#10b981",
        wickDownColor: "#f43f5e",
        priceFormat,
      });
      series.setData(
        candles.map((c) => ({
          time: c.time as Time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
    } else if (mode === "line") {
      const series = chart.addSeries(LineSeries, {
        color: "#38bdf8",
        lineWidth: 2,
        priceFormat,
      });
      series.setData(candles.map((c) => ({ time: c.time as Time, value: c.close })));
    } else {
      const series = chart.addSeries(AreaSeries, {
        lineColor: "#38bdf8",
        topColor: "rgba(56, 189, 248, 0.28)",
        bottomColor: "rgba(56, 189, 248, 0.01)",
        lineWidth: 2,
        priceFormat,
      });
      series.setData(candles.map((c) => ({ time: c.time as Time, value: c.close })));
    }

    // Volume overlay
    if (showVolume && candles.some((c) => c.volume > 0)) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        priceScaleId: "",
      });
      volSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.78, bottom: 0 },
      });
      volSeries.setData(
        candles.map((c) => ({
          time: c.time as Time,
          value: c.volume,
          color: c.close >= c.open ? "rgba(16, 185, 129, 0.28)" : "rgba(244, 63, 94, 0.28)",
        }))
      );
    }

    // Moving average overlays
    if (showEma9 && indicators.ema9.length > 0) {
      const s = chart.addSeries(LineSeries, {
        color: "#38bdf8",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(indicators.ema9.map((p) => ({ time: p.time as Time, value: p.value })));
    }
    if (showEma21 && indicators.ema21.length > 0) {
      const s = chart.addSeries(LineSeries, {
        color: "#f59e0b",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(indicators.ema21.map((p) => ({ time: p.time as Time, value: p.value })));
    }
    if (showSma50 && indicators.sma50.length > 0) {
      const s = chart.addSeries(LineSeries, {
        color: "#a78bfa",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(indicators.sma50.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    // Bollinger Bands
    if (showBB && indicators.bb.upper.length > 0) {
      const upper = chart.addSeries(LineSeries, {
        color: "rgba(148, 163, 184, 0.55)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      const lower = chart.addSeries(LineSeries, {
        color: "rgba(148, 163, 184, 0.55)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      upper.setData(indicators.bb.upper.map((p) => ({ time: p.time as Time, value: p.value })));
      lower.setData(indicators.bb.lower.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    // RSI (14) sub-pane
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
      rsiSeries.createPriceLine({
        price: 70,
        color: "rgba(244, 63, 94, 0.45)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "70",
      });
      rsiSeries.createPriceLine({
        price: 30,
        color: "rgba(16, 185, 129, 0.45)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "30",
      });
      const panes = chart.panes();
      if (panes[1]) {
        panes[1].setHeight(105);
      }
    }

    chart.timeScale().fitContent();

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== "number") {
        setHovered(null);
        return;
      }
      setHovered(byTime.get(param.time) ?? null);
    });

    const observer = new ResizeObserver(() => {
      if (!containerRef.current) return;
      chart.applyOptions({
        width: containerRef.current.clientWidth,
        height: containerRef.current.clientHeight,
      });
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, decimals, mode, showEma9, showEma21, showSma50, showBB, showVolume, showRsi, timeframe, indicators]);

  const handleFit = () => {
    chartRef.current?.timeScale().fitContent();
  };

  const barPositive = activeBar ? activeBar.close >= activeBar.open : true;
  const barPct =
    activeBar && activeBar.open > 0 ? ((activeBar.close - activeBar.open) / activeBar.open) * 100 : 0;

  return (
    <div className="flex flex-col rounded-xl border border-[#1d2533] bg-[#0b0f16] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1d2533] px-3 py-2 bg-[#0d121b]">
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
                  : "text-[#8b98ae] hover:text-white hover:bg-[#151c29] border border-transparent"
              )}
            >
              {tf.label}
            </button>
          ))}
        </div>

        {/* Chart mode & indicator toggles */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center rounded-md border border-[#1d2533] bg-[#090d14] p-0.5">
            {(
              [
                { id: "candles", Icon: CandleIcon, title: "Candlestick" },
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
                  mode === id ? "bg-[#1a2436] text-sky-300" : "text-[#6e7b91] hover:text-white"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 text-[10px] font-semibold">
            <ToggleChip active={showEma9} onClick={() => setShowEma9((v) => !v)} color="text-sky-400">
              EMA9
            </ToggleChip>
            <ToggleChip active={showEma21} onClick={() => setShowEma21((v) => !v)} color="text-amber-400">
              EMA21
            </ToggleChip>
            <ToggleChip active={showSma50} onClick={() => setShowSma50((v) => !v)} color="text-violet-400">
              SMA50
            </ToggleChip>
            <ToggleChip active={showBB} onClick={() => setShowBB((v) => !v)} color="text-slate-300">
              BB
            </ToggleChip>
            <ToggleChip active={showVolume} onClick={() => setShowVolume((v) => !v)} color="text-emerald-400">
              VOL
            </ToggleChip>
            <ToggleChip active={showRsi} onClick={() => setShowRsi((v) => !v)} color="text-violet-400">
              RSI
            </ToggleChip>
          </div>

          <div className="flex items-center gap-1 pl-1 border-l border-[#1d2533]">
            <button
              onClick={handleFit}
              title="Reset zoom / Fit screen"
              className="rounded-md p-1.5 text-[#8b98ae] hover:text-white hover:bg-[#151c29] transition-colors"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={onRefresh}
              title="Refresh candles"
              className="rounded-md p-1.5 text-[#8b98ae] hover:text-white hover:bg-[#151c29] transition-colors"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin text-sky-400")} />
            </button>
          </div>
        </div>
      </div>

      {/* OHLCV Readout Bar */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-1.5 border-b border-[#141a24] bg-[#0b0f16] text-[11px] font-mono tabular-nums">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span className="font-sans font-semibold text-white">{symbol}</span>
          <span className="text-[#64748b]">{timeframe}</span>
          {activeBar && (
            <>
              <span className="text-[#8b98ae]">
                O <span className={barPositive ? "text-emerald-400" : "text-rose-400"}>{formatPrice(activeBar.open, decimals)}</span>
              </span>
              <span className="text-[#8b98ae]">
                H <span className={barPositive ? "text-emerald-400" : "text-rose-400"}>{formatPrice(activeBar.high, decimals)}</span>
              </span>
              <span className="text-[#8b98ae]">
                L <span className={barPositive ? "text-emerald-400" : "text-rose-400"}>{formatPrice(activeBar.low, decimals)}</span>
              </span>
              <span className="text-[#8b98ae]">
                C <span className={barPositive ? "text-emerald-400" : "text-rose-400"}>{formatPrice(activeBar.close, decimals)}</span>
              </span>
              <span className={cn("font-semibold", barPositive ? "text-emerald-400" : "text-rose-400")}>
                {barPct >= 0 ? "+" : ""}
                {barPct.toFixed(2)}%
              </span>
              {activeBar.volume > 0 && (
                <span className="text-[#8b98ae]">
                  Vol <span className="text-slate-300">{formatVolume(activeBar.volume)}</span>
                </span>
              )}
            </>
          )}
        </div>
        {showRsi && indicators.rsi.length > 0 && (
          <span className="text-[#8b98ae]">
            RSI(14) <span className="text-violet-400">{indicators.rsi.at(-1)!.value.toFixed(1)}</span>
          </span>
        )}
      </div>

      {/* Notice Banner (only when falling back to demo data) */}
      {notice && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-amber-500/8 border-b border-amber-500/20 text-[11px] text-amber-300/90">
          <span className="truncate">{notice}</span>
        </div>
      )}

      {/* Chart Canvas */}
      <div className="relative h-[420px] sm:h-[460px] w-full bg-[#0b0f16]">
        {candles.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-[#8b98ae]">
            Loading candlestick chart...
          </div>
        ) : (
          <div ref={containerRef} className="h-full w-full" />
        )}
      </div>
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
          ? `bg-[#151e2d] border-[#2a3850] ${color}`
          : "bg-transparent border-transparent text-[#5e6b80] hover:text-[#94a3b8]"
      )}
    >
      {children}
    </button>
  );
}
