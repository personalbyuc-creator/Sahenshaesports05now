/**
 * Hall of Fame rewards – shared settings + the browser side of the server-made boards.
 * The prizes themselves are paid by the server (api/leaderboard/[action].ts, every Sunday at midnight IST).
 * Settings live in the database at config/leaderboard (all optional – these defaults apply when it is empty).
 */
import { auth } from '../config/firebase';

export interface LeaderboardConfig {
  enabled: boolean;
  /** minimum earning a normal player needs before the weekly prize is paid */
  minEarning: number;
  /** minimum earning a VIP player needs (lower than normal players) */
  vipMinEarning: number;
  /** 'total' = lifetime match earnings count, 'weekly' = only this week's earnings */
  eligibilityBy: 'total' | 'weekly';
  weeklyPrizes: number[];
  rank1VipDays: number;
  depositPrizes: number[];
  withdrawPrizes: number[];
}

export const DEFAULT_LB_CONFIG: LeaderboardConfig = {
  enabled: true,
  minEarning: 400,
  vipMinEarning: 300,
  eligibilityBy: 'total',
  weeklyPrizes: [100, 50, 30, 10, 10, 10, 10, 10, 10, 10],
  rank1VipDays: 7,
  depositPrizes: [30, 20, 10],
  withdrawPrizes: [30, 20, 10],
};

const toNums = (v: unknown, fallback: number[]): number[] => {
  const arr = Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v as object) : null;
  if (!arr) return fallback;
  const out = arr.map((x) => Number(x)).filter((x) => Number.isFinite(x) && x >= 0);
  return out.length ? out : fallback;
};

export function normalizeLbConfig(c: any): LeaderboardConfig {
  const d = DEFAULT_LB_CONFIG;
  const n = (v: unknown, f: number) => (v !== undefined && v !== null && Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : f);
  return {
    enabled: c?.enabled !== false,
    minEarning: n(c?.minEarning, d.minEarning),
    vipMinEarning: n(c?.vipMinEarning, d.vipMinEarning),
    eligibilityBy: c?.eligibilityBy === 'weekly' ? 'weekly' : 'total',
    weeklyPrizes: toNums(c?.weeklyPrizes, d.weeklyPrizes),
    rank1VipDays: Math.floor(n(c?.rank1VipDays, d.rank1VipDays)),
    depositPrizes: toNums(c?.depositPrizes, d.depositPrizes),
    withdrawPrizes: toNums(c?.withdrawPrizes, d.withdrawPrizes),
  };
}

export interface MoneyBoardRow {
  uid: string;
  name: string;
  value: number;
}
export interface MoneyBoards {
  deposit: MoneyBoardRow[];
  withdrawal: MoneyBoardRow[];
}

/** Top Deposit / Top Withdrawal of the last 7 days. Built by the server (other players' money is private in the database). */
export async function fetchMoneyBoards(): Promise<MoneyBoards | null> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return null;
    const res = await fetch('/api/leaderboard/board', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: '{}' });
    const j = await res.json().catch(() => null);
    if (!j?.ok) return null;
    return { deposit: Array.isArray(j.deposit) ? j.deposit : [], withdrawal: Array.isArray(j.withdrawal) ? j.withdrawal : [] };
  } catch {
    return null;
  }
}

export interface ArchivePlayer { uid: string; name: string; matches: number; wins: number; earned: number; weekly: number }

/** Stats of RESULT matches the admin deleted – kept forever so the Hall of Fame never loses them (built by the server). */
export async function fetchArchiveStats(): Promise<ArchivePlayer[]> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return [];
    const res = await fetch('/api/leaderboard/archive', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: '{}' });
    const j = await res.json().catch(() => null);
    return j?.ok && Array.isArray(j.players) ? j.players : [];
  } catch {
    return [];
  }
}

/** Prize text for a rank, e.g. "100 Coins + VIP" (empty = no prize at that rank). */
export const prizeLabel = (amount: number | undefined, vipDays = 0): string => {
  const a = Number(amount) || 0;
  if (a <= 0 && vipDays <= 0) return '';
  return `${a > 0 ? `${a} Coins` : ''}${a > 0 && vipDays > 0 ? ' + ' : ''}${vipDays > 0 ? 'VIP' : ''}`;
};
