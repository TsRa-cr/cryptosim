"use client";

import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  createChart,
  type IChartApi,
  type UTCTimestamp
} from "lightweight-charts";
import type { Kline } from "@/lib/types";
import { useSettings } from "@/lib/settings";

export function TradeChart({ data }: { data: Kline[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const { theme } = useSettings();

  useEffect(() => {
    if (!containerRef.current) return;
    const dark = theme === "dark";
    const chart = createChart(containerRef.current, {
      height: 300,
      layout: {
        background: { type: ColorType.Solid, color: dark ? "#111722" : "#ffffff" },
        textColor: dark ? "#96a3b5" : "#5f6b7a"
      },
      grid: {
        vertLines: { color: dark ? "#1d2836" : "#e6ebf2" },
        horzLines: { color: dark ? "#1d2836" : "#e6ebf2" }
      },
      rightPriceScale: {
        borderColor: dark ? "#263244" : "#d9e0ea"
      },
      timeScale: {
        borderColor: dark ? "#263244" : "#d9e0ea",
        timeVisible: true
      },
      crosshair: {
        mode: CrosshairMode.Normal
      }
    });
    chartRef.current = chart;
    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#31d7a1",
      downColor: "#ff6868",
      borderUpColor: "#31d7a1",
      borderDownColor: "#ff6868",
      wickUpColor: "#31d7a1",
      wickDownColor: "#ff6868"
    });
    series.setData(
      data.map((item) => ({
        time: item.time as UTCTimestamp,
        open: item.open,
        high: item.high,
        low: item.low,
        close: item.close
      }))
    );
    chart.timeScale().fitContent();

    const resize = () => {
      if (containerRef.current) chart.applyOptions({ width: containerRef.current.clientWidth });
    };
    resize();
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      chart.remove();
      chartRef.current = null;
    };
  }, [data, theme]);

  return <div ref={containerRef} className="h-[300px] w-full overflow-hidden rounded-md border border-line bg-panel" />;
}
