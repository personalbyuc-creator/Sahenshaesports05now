import { useEffect, useState } from 'react';
import { ref, get } from 'firebase/database';
import { db } from '../config/firebase';

export interface PublicInfo { avatarUrl: string | null; isVip: boolean }
const cache = new Map<string, PublicInfo & { at: number }>();
const pending = new Set<string>();
const TTL = 5 * 60 * 1000;

/** Photo + VIP flag of players (from publicProfiles). Cached, fetched only for the people that are on screen. */
export function usePublicProfiles(uids: string[]): Record<string, PublicInfo> {
  const [, bump] = useState(0);
  const key = Array.from(new Set(uids)).sort().join(',');

  useEffect(() => {
    let alive = true;
    const need = key.split(',').filter((u) => u && !pending.has(u) && !(cache.get(u) && Date.now() - cache.get(u)!.at < TTL));
    if (!need.length) return;
    need.forEach((u) => pending.add(u));
    Promise.all(
      need.map((u) =>
        get(ref(db, `publicProfiles/${u}`))
          .then((s) => {
            const v = s.val() || {};
            cache.set(u, { avatarUrl: typeof v.avatarUrl === 'string' ? v.avatarUrl : null, isVip: v.isVip === true && (!v.vipUntil || v.vipUntil > Date.now()), at: Date.now() });
          })
          .catch(() => cache.set(u, { avatarUrl: null, isVip: false, at: Date.now() }))
          .finally(() => pending.delete(u))
      )
    ).then(() => alive && bump((n) => n + 1));
    return () => {
      alive = false;
    };
  }, [key]);

  const out: Record<string, PublicInfo> = {};
  key.split(',').forEach((u) => {
    const c = cache.get(u);
    if (u) out[u] = c ? { avatarUrl: c.avatarUrl, isVip: c.isVip } : { avatarUrl: null, isVip: false };
  });
  return out;
}
