"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Search } from "lucide-react";
import { api } from "@/lib/api";
import type { PriceResponse, SymbolInfo } from "@/lib/types";
import { marketCategories } from "@/lib/types";
import { compactNumber, marketPrice, percent, timeOnly } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { ErrorBlock } from "@/components/ErrorBlock";
import { PageHeader } from "@/components/PageHeader";
import { SimulationStrip } from "@/components/SimulationStrip";
import { useAppStore } from "@/store/appStore";

type SortMode = "Default" | "Symbol/name" | "Price high to low" | "Price low to high" | "24h change" | "24h volume";

const sortModes: SortMode[] = ["Default", "Symbol/name", "Price high to low", "Price low to high", "24h change", "24h volume"];

export default function MarketsPage() {
  const [symbols, setSymbols] = useState<SymbolInfo[]>([]);
  const [prices, setPrices] = useState<Record<string, PriceResponse>>({});
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<(typeof marketCategories)[number]>("All");
  const [sortMode, setSortMode] = useState<SortMode>("Default");
  const [loadingSymbols, setLoadingSymbols] = useState(true);
  const [loadingPrices, setLoadingPrices] = useState(true);
  const [error, setError] = useState("");
  const [priceError, setPriceError] = useState("");
  const setSelectedSymbol = useAppStore((state) => state.setSelectedSymbol);
  const { t } = useI18n();

  async function loadSymbols() {
    try {
      const symbolData = await api.symbols();
      setSymbols(symbolData);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("markets", "error"));
    } finally {
      setLoadingSymbols(false);
    }
  }

  async function loadPrices(symbolData = symbols) {
    if (!symbolData.length) return;
    setLoadingPrices(true);
    try {
      const priceData = await api.prices(symbolData.map((item) => item.symbol));
      setPrices(Object.fromEntries(priceData.map((item) => [item.symbol, item])));
      setPriceError("");
    } catch (err) {
      setPriceError(err instanceof Error ? err.message : t("markets", "priceUnavailable"));
      console.error("Batch price load failed", err);
    } finally {
      setLoadingPrices(false);
    }
  }

  useEffect(() => {
    loadSymbols();
  }, []);

  useEffect(() => {
    if (!symbols.length) return;
    loadPrices(symbols);
    const id = window.setInterval(() => loadPrices(symbols), 3000);
    return () => window.clearInterval(id);
  }, [symbols]);

  const visibleSymbols = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = symbols.filter((item) => {
      const matchesCategory = category === "All" || item.category === category;
      const matchesSearch =
        !query ||
        item.symbol.toLowerCase().includes(query) ||
        item.base.toLowerCase().includes(query) ||
        item.name.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
    return [...filtered].sort((a, b) => {
      if (sortMode === "Symbol/name") return `${a.symbol}${a.name}`.localeCompare(`${b.symbol}${b.name}`);
      if (sortMode === "Price high to low") return (prices[b.symbol]?.price ?? -1) - (prices[a.symbol]?.price ?? -1);
      if (sortMode === "Price low to high") return (prices[a.symbol]?.price ?? Number.MAX_VALUE) - (prices[b.symbol]?.price ?? Number.MAX_VALUE);
      if (sortMode === "24h change") return (prices[b.symbol]?.change24h ?? -999) - (prices[a.symbol]?.change24h ?? -999);
      if (sortMode === "24h volume") return (prices[b.symbol]?.volume24h ?? -1) - (prices[a.symbol]?.volume24h ?? -1);
      return symbols.indexOf(a) - symbols.indexOf(b);
    });
  }, [category, prices, search, sortMode, symbols]);

  return (
    <div className="space-y-5">
      <PageHeader title={t("markets", "title")} subtitle={t("markets", "subtitle")} />
      <SimulationStrip />
      {error ? <ErrorBlock message={error} /> : null}
      {priceError ? <ErrorBlock message={priceError} /> : null}

      <section className="rounded-md border border-line bg-panel p-3">
        <label className="flex min-h-12 items-center gap-2 rounded-md border border-line bg-ink px-3 text-sm text-slate-300">
          <Search size={18} className="text-slate-500" aria-hidden="true" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("markets", "searchPlaceholder")}
            className="w-full bg-transparent text-base text-white outline-none placeholder:text-slate-500"
          />
        </label>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {marketCategories.map((item) => (
            <button
              key={item}
              onClick={() => setCategory(item)}
              className={`min-h-10 shrink-0 rounded-md border px-3 text-sm font-semibold ${
                category === item ? "border-mint bg-mint/15 text-mint" : "border-line bg-ink text-slate-300"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <label className="mt-3 block text-sm text-slate-400">
          {t("markets", "sort")}
          <select
            value={sortMode}
            onChange={(event) => setSortMode(event.target.value as SortMode)}
            className="mt-2 h-11 w-full rounded-md border border-line bg-ink px-3 font-semibold text-white"
          >
            {sortModes.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="space-y-3">
        {loadingSymbols ? (
          Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="h-28 animate-pulse rounded-md border border-line bg-panel" />
          ))
        ) : visibleSymbols.length === 0 ? (
          <div className="rounded-md border border-line bg-panel p-5 text-sm text-slate-400">
            {t("markets", "noMatches")}
          </div>
        ) : (
          visibleSymbols.map((item) => {
            const price = prices[item.symbol];
            const change = price?.change24h ?? null;
            return (
              <article key={item.symbol} className="rounded-md border border-line bg-panel p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-white">{item.symbol}</h2>
                      <span className="rounded bg-panelSoft px-2 py-1 text-xs font-semibold text-slate-300">{item.category}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-400">{item.name}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      Vol {price?.volume24h ? compactNumber(price.volume24h) : "—"}
                    </p>
                  </div>
                  <div className="text-right">
                    {price ? (
                      <>
                        <p className="number-tabular text-lg font-semibold text-white">{marketPrice(price.price)}</p>
                        <p className={change !== null && change >= 0 ? "mt-1 text-sm font-semibold text-mint" : "mt-1 text-sm font-semibold text-danger"}>
                          {change === null ? "—" : percent(change)}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {price.source}{price.is_stale ? " · stale" : ""} · {timeOnly(price.last_updated)}
                        </p>
                      </>
                    ) : loadingPrices ? (
                      <div className="ml-auto h-12 w-28 animate-pulse rounded bg-panelSoft" />
                    ) : (
                      <div className="flex items-center justify-end gap-1 text-sm font-semibold text-amber">
                        <AlertTriangle size={15} aria-hidden="true" />
                        {t("common", "unavailable")}
                      </div>
                    )}
                  </div>
                </div>
                <Link
                  href={`/trade?symbol=${item.symbol}`}
                  onClick={() => setSelectedSymbol(item.symbol)}
                  className="mt-4 block min-h-11 rounded-md bg-mint px-4 py-3 text-center font-semibold text-ink"
                >
                  {t("markets", "trade")}
                </Link>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
