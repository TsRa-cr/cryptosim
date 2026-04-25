"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, BrainCircuit } from "lucide-react";
import { api } from "@/lib/api";
import type { StrategyInfo, StrategySignal, SymbolInfo } from "@/lib/types";
import { marketCategories } from "@/lib/types";
import { timeOnly } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { ErrorBlock } from "@/components/ErrorBlock";
import { LoadingBlock } from "@/components/LoadingBlock";
import { PageHeader } from "@/components/PageHeader";
import { SimulationStrip } from "@/components/SimulationStrip";

export default function StrategiesPage() {
  const [strategies, setStrategies] = useState<StrategyInfo[]>([]);
  const [symbols, setSymbols] = useState<SymbolInfo[]>([]);
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [signals, setSignals] = useState<Record<string, StrategySignal>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const { t } = useI18n();

  async function load() {
    try {
      const [strategyData, symbolData] = await Promise.all([api.strategies(), api.symbols()]);
      setStrategies(strategyData);
      setSymbols(symbolData);
      const signalData = await Promise.all(strategyData.map((strategy) => api.strategySignal(strategy.id, symbol)));
      setSignals(Object.fromEntries(signalData.map((signal) => [signal.strategy_id, signal])));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common", "errorGeneric"));
    } finally {
      setLoading(false);
    }
  }

  async function execute(strategyId: string) {
    try {
      const trade = await api.executeStrategy(strategyId, symbol, 1000);
      setSuccess(`${trade.reason} · ${trade.side} ${trade.symbol}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common", "errorGeneric"));
    }
  }

  useEffect(() => {
    setLoading(true);
    load();
  }, [symbol]);

  return (
    <div className="space-y-5">
      <PageHeader title={t("strategies", "title")} subtitle={t("strategies", "subtitle")} />
      <SimulationStrip />
      <section className="rounded-md border border-amber/35 bg-amber/10 p-3 text-sm text-amber">
        <div className="flex items-start gap-2">
          <AlertTriangle size={18} aria-hidden="true" />
          <p>{t("strategies", "warning")}</p>
        </div>
      </section>
      {error ? <ErrorBlock message={error} /> : null}
      {success ? <div className="rounded-md border border-mint/35 bg-mint/10 p-3 text-sm font-semibold text-mint">{success}</div> : null}

      <label className="block rounded-md border border-line bg-panel p-3 text-sm text-slate-400">
        {t("strategies", "selectSymbol")}
        <select value={symbol} onChange={(event) => setSymbol(event.target.value)} className="mt-2 h-12 w-full rounded-md border border-line bg-ink px-3 font-semibold text-white">
          {symbols.map((item) => (
            <option key={item.symbol} value={item.symbol}>
              {item.symbol} · {item.name}
            </option>
          ))}
        </select>
      </label>

      {loading ? (
        <LoadingBlock label={t("strategies", "loading")} />
      ) : (
        <section className="space-y-3">
          {strategies.map((strategy) => {
            const signal = signals[strategy.id];
            const positive = signal?.signal === "BUY";
            const negative = signal?.signal === "SELL";
            return (
              <article key={strategy.id} className="rounded-md border border-line bg-panel p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <BrainCircuit size={18} className="text-mint" aria-hidden="true" />
                      <h2 className="font-semibold text-white">{strategy.name}</h2>
                    </div>
                    <p className="mt-2 text-sm leading-5 text-slate-400">{strategy.description}</p>
                  </div>
                  <span className="rounded bg-panelSoft px-2 py-1 text-xs font-semibold text-slate-300">{strategy.risk_level}</span>
                </div>
                {signal ? (
                  <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-md bg-ink p-3">
                      <p className="text-slate-500">{t("strategies", "signal")}</p>
                      <p className={positive ? "mt-1 font-semibold text-mint" : negative ? "mt-1 font-semibold text-danger" : "mt-1 font-semibold text-amber"}>{signal.signal}</p>
                    </div>
                    <div className="rounded-md bg-ink p-3">
                      <p className="text-slate-500">{t("strategies", "confidence")}</p>
                      <p className="mt-1 font-semibold text-white">{signal.confidence.toFixed(0)}%</p>
                    </div>
                  </div>
                ) : null}
                <p className="mt-3 text-sm leading-5 text-slate-300">{signal?.reason}</p>
                <p className="mt-2 text-xs text-slate-500">
                  {t("strategies", "indicators")}: {strategy.indicators.join(", ")}
                  {signal ? ` · ${t("strategies", "calculated")}: ${timeOnly(signal.calculated_at)}` : ""}
                </p>
                <button
                  disabled={!signal?.executable}
                  onClick={() => execute(strategy.id)}
                  className="mt-4 min-h-11 w-full rounded-md bg-mint px-4 font-semibold text-ink disabled:opacity-50"
                >
                  {t("strategies", "execute")}
                </button>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
