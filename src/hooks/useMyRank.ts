import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { fetchArchiveStats, ArchivePlayer } from '../utils/leaderboard';
import type { MatchResultRow } from '../types';

/**
 * The player's own place on the Hall of Fame boards (same numbers as the Top Players screen):
 *  overall = all-time earnings, weekly = earnings of the last 7 days. 0 = not ranked yet.
 */
export function useMyRank(): { overall: number; weekly: number; total: number; loading: boolean } {
  const { matches, firebaseUser } = useApp();
  const [archive, setArchive] = useState<ArchivePlayer[] | null>(null);
  useEffect(() => {
    let alive = true;
    fetchArchiveStats().then((a) => alive && setArchive(a));
    return () => { alive = false; };
  }, []);

  return useMemo(() => {
    const uid = firebaseUser?.uid || '';
    const map: Record<string, { earned: number; weekly: number }> = {};
    const weekAgo = Date.now() - 7 * 86400000;
    for (const m of matches) {
      if (m.status !== 'results' || !m.results) continue;
      const rows = (Array.isArray(m.results) ? m.results : Object.values(m.results)) as MatchResultRow[];
      const when = m.resultsAt || m.startAt || 0;
      for (const r of rows) {
        if (!r || !r.uid) continue;
        const row = (map[r.uid] ||= { earned: 0, weekly: 0 });
        const prize = Number(r.prize) || 0;
        row.earned += prize;
        if (when >= weekAgo) row.weekly += prize;
      }
    }
    for (const a of archive || []) {
      const row = (map[a.uid] ||= { earned: 0, weekly: 0 });
      row.earned += a.earned;
      row.weekly += a.weekly;
    }
    const rankOf = (key: 'earned' | 'weekly') => {
      const ranked = Object.entries(map).filter(([, v]) => v[key] > 0).sort((a, b) => b[1][key] - a[1][key]);
      return { idx: ranked.findIndex(([id]) => id === uid), n: ranked.length };
    };
    const o = rankOf('earned'), w = rankOf('weekly');
    return { overall: o.idx >= 0 ? o.idx + 1 : 0, weekly: w.idx >= 0 ? w.idx + 1 : 0, total: o.n, loading: archive === null };
  }, [matches, archive, firebaseUser?.uid]);
}
