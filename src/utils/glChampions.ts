/**
 * Sahensha Grand League – Hall of Champions helpers (pure functions, no Firebase).
 * Records live at `glChampions/<championshipId>` (permanent – they stay even if the admin deletes the championship).
 */
import type { GLMode } from '../services/grandLeague';

export interface GLPlace { uid: string; name: string; /** duo / squad: every member's game name */ members?: string; prize?: number }
export interface GLChampionRecord {
  id: string;
  title: string;
  mode: GLMode;
  endedAt: number;
  first: GLPlace;
  second?: GLPlace;
  /** uid of everybody that played this championship (used to reset a streak only when a player really lost) */
  participants?: string[];
}

export interface GLTitleStats {
  /** total Grand League cups won (all modes, 1st place) */
  cups: number;
  /** current back-to-back wins (best mode) */
  streak: number;
  streakMode?: GLMode;
  runnerUps: number;
  lastWinAt?: number;
  lastWinTitle?: string;
  lastWinMode?: GLMode;
}

export const fmtDate = (t?: number) => (t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** "🏆 3x CHAMPION" */
export const cupsLabel = (n: number) => `🏆 ${n}x CHAMPION`;
/** 2 → 🔥 2x STREAK • 3 → 🔥 HAT-TRICK CHAMPION • 4+ → 👑 UNDEFEATED EMPEROR (nothing for 0 / 1) */
export const streakLabel = (n: number): string => (n >= 4 ? '👑 UNDEFEATED EMPEROR' : n === 3 ? '🔥 HAT-TRICK CHAMPION' : n === 2 ? '🔥 2x STREAK' : '');

/** Cups + streak of one player (uid). A streak only breaks when the player played a later championship of the same mode and did not win it. */
export function titleStatsOf(uid: string, records: GLChampionRecord[]): GLTitleStats {
  const out: GLTitleStats = { cups: 0, streak: 0, runnerUps: 0 };
  if (!uid) return out;
  (['solo', 'duo', 'squad'] as GLMode[]).forEach((m) => {
    let run = 0;
    [...records].filter((r) => r.mode === m).sort((a, b) => a.endedAt - b.endedAt).forEach((r) => {
      if (r.first.uid === uid) {
        out.cups += 1;
        run += 1;
        if (!out.lastWinAt || r.endedAt >= out.lastWinAt) { out.lastWinAt = r.endedAt; out.lastWinTitle = r.title; out.lastWinMode = m; }
      } else if (r.second?.uid === uid) { out.runnerUps += 1; run = 0; }
      else if (r.participants?.includes(uid)) run = 0;
    });
    if (run > out.streak) { out.streak = run; out.streakMode = m; }
  });
  return out;
}

/** every champion (uid) with cups + streak, best first – used by the leaderboard */
export function championBoard(records: GLChampionRecord[]): (GLTitleStats & { uid: string; name: string; members?: string; mode: GLMode })[] {
  const seen = new Map<string, { uid: string; name: string; members?: string; mode: GLMode; at: number }>();
  records.forEach((r) => { const p = seen.get(r.first.uid); if (!p || r.endedAt >= p.at) seen.set(r.first.uid, { uid: r.first.uid, name: r.first.name, members: r.first.members, mode: r.mode, at: r.endedAt }); });
  return Array.from(seen.values())
    .map((p) => ({ ...p, ...titleStatsOf(p.uid, records) }))
    .sort((a, b) => b.cups - a.cups || b.streak - a.streak || (b.lastWinAt || 0) - (a.lastWinAt || 0));
}

/** merge the permanent records with ended championships that were finished before this feature existed */
export function buildRecords(saved: Record<string, any> | null | undefined, champs: Record<string, any> | null | undefined): GLChampionRecord[] {
  const out = new Map<string, GLChampionRecord>();
  Object.entries(champs || {}).forEach(([id, c]) => {
    if (!c || c.status !== 'ended' || !c.winnerUid) return;
    const slotOf = (uid?: string) => Object.values<any>(c.slots || {}).find((s) => s?.uid === uid);
    const w = slotOf(c.winnerUid), r = c.runnerUpUid ? slotOf(c.runnerUpUid) : null;
    out.set(id, {
      id, title: c.title || `${String(c.mode || 'solo').toUpperCase()} GRAND LEAGUE`, mode: c.mode || 'solo',
      endedAt: Number(c.endedAt) || Number(c.startAt) || 0,
      first: { uid: c.winnerUid, name: c.winner || w?.name || 'Champion', members: w?.members, prize: Number(c.prize1) || 0 },
      ...(c.runnerUpUid ? { second: { uid: c.runnerUpUid, name: c.runnerUp || r?.name || 'Runner-up', members: r?.members, prize: Number(c.prize2) || 0 } } : {}),
      participants: Object.values<any>(c.slots || {}).map((s) => s?.uid).filter(Boolean),
    });
  });
  Object.entries(saved || {}).forEach(([id, r]) => { if (r?.first?.uid) out.set(id, { ...(out.get(id) || {}), ...r, id } as GLChampionRecord); });
  return Array.from(out.values()).sort((a, b) => b.endedAt - a.endedAt);
}
