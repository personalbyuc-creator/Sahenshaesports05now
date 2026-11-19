import { useMemo } from 'react';
import { useDbValue } from './useDb';
import { num } from '../utils/format';

/** Bonus XP from Grand League stages, per player uid. */
export function useBonusXpMap(): Record<string, number> {
  const all = useDbValue<Record<string, any>>('crazyChampionships').data;
  return useMemo(() => {
    const m: Record<string, number> = {};
    Object.values(all || {}).forEach((c: any) => Object.values<any>(c?.slots || {}).forEach((s) => { if (s?.uid && num(s.bonusXp) > 0) m[s.uid] = (m[s.uid] || 0) + num(s.bonusXp); }));
    return m;
  }, [all]);
}
