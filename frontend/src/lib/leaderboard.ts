import { API_BASE_URL } from "@/lib/config";

export type LeaderboardMode = "pro" | "sprint_7d" | "accuracy" | "meme" | "high_risk";

export type LeaderboardEntry = {
  rank: number;
  account_id: string | number | null;
  display_name: string;
  total_equity: number;
  starting_balance: number;
  total_return_pct: number;
  return_7d_pct: number | null;
  realized_pnl: number;
  unrealized_pnl: number;
  max_drawdown_pct: number;
  win_rate_pct: number | null;
  trade_count: number;
  trade_count_7d: number | null;
  profit_factor: number | null;
  stability_score: number;
  risk_score: number;
  final_score: number;
  mode_score: number;
  risk_level: string;
  badges: string[];
  last_active_at: string | null;
};

export type LeaderboardMe = {
  rank: number | null;
  total_participants: number;
  ahead_of_count: number;
  ahead_of_pct: number;
  gap_to_next_score: number | null;
  gap_to_next_return_pct: number | null;
  risk_level: string;
  total_return_pct: number;
  final_score: number;
};

export type LeaderboardResponse = {
  mode: LeaderboardMode;
  title: string;
  description: string;
  warning: string | null;
  updated_at: string;
  starting_balance: number;
  entries: LeaderboardEntry[];
  me: LeaderboardMe | null;
};

export const leaderboardModes: Array<{ mode: LeaderboardMode; label: string }> = [
  { mode: "pro", label: "Pro" },
  { mode: "sprint_7d", label: "7D Sprint" },
  { mode: "accuracy", label: "Accuracy" },
  { mode: "meme", label: "Meme Hunter" },
  { mode: "high_risk", label: "High Risk" }
];

export async function fetchLeaderboard(mode: LeaderboardMode): Promise<LeaderboardResponse> {
  const response = await fetch(`${API_BASE_URL}/api/leaderboard?mode=${mode}&limit=50`, {
    cache: "no-store"
  });
  if (!response.ok) {
    let message = `Leaderboard request failed with ${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload.detail) message = payload.detail;
    } catch {
      // Keep fallback message.
    }
    throw new Error(message);
  }
  return response.json() as Promise<LeaderboardResponse>;
}
