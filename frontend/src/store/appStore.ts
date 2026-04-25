import { create } from "zustand";

type AppState = {
  selectedSymbol: string;
  setSelectedSymbol: (symbol: string) => void;
  refreshTick: number;
  bumpRefresh: () => void;
};

export const useAppStore = create<AppState>((set) => ({
  selectedSymbol: "BTCUSDT",
  setSelectedSymbol: (symbol) => set({ selectedSymbol: symbol }),
  refreshTick: 0,
  bumpRefresh: () => set((state) => ({ refreshTick: state.refreshTick + 1 }))
}));
