"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BrainCircuit, CandlestickChart, ChartPie, LineChart, Settings, Trophy, WalletCards } from "lucide-react";
import { useI18n } from "@/lib/i18n";

const items = [
  { href: "/", labelKey: "dashboard", icon: ChartPie },
  { href: "/markets", labelKey: "markets", icon: LineChart },
  { href: "/trade", labelKey: "trade", icon: CandlestickChart },
  { href: "/portfolio", labelKey: "portfolio", icon: WalletCards },
  { href: "/strategies", labelKey: "strategies", icon: BrainCircuit },
  { href: "/leaderboard", labelKey: "leaderboard", icon: Trophy },
  { href: "/review", labelKey: "review", icon: BarChart3 },
  { href: "/settings", labelKey: "settings", icon: Settings }
];

export function BottomNav() {
  const pathname = usePathname();
  const { t } = useI18n();
  if (pathname === "/login" || pathname === "/register") return null;
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[520px] border-t border-line bg-[#0b1017]/95 px-2 pt-2 backdrop-blur">
      <div className="grid grid-cols-4 gap-1">
        {items.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-md text-[10px] font-medium ${
                active ? "bg-panelSoft text-mint" : "text-slate-400"
              }`}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={21} aria-hidden="true" />
              <span>{t("nav", item.labelKey)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
