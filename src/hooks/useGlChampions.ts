import { useMemo } from 'react';
import { useDbValue } from './useDb';
import { buildRecords, titleStatsOf, championBoard, GLChampionRecord, GLTitleStats } from '../utils/glChampions';

/** Hall of Champions: permanent records + old ended championships. */
export function useGlChampions(): GLChampionRecord[] {
  const saved = useDbValue<Record<string, any>>('glChampions').data;
  const champs = useDbValue<Record<string, any>>('crazyChampionships').data;
  return useMemo(() => buildRecords(saved, champs), [saved, champs]);
}

/** cups + streak of every player uid (for leaderboard rows and player cards) */
export function useGlTitleMap(): { records: GLChampionRecord[]; of: (uid: string) => GLTitleStats; board: ReturnType<typeof championBoard> } {
  const records = useGlChampions();
  return useMemo(() => ({ records, of: (uid: string) => titleStatsOf(uid, records), board: championBoard(records) }), [records]);
}
