/** Small formatting helpers shared by services and views. */

export const r2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;

export const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "21 Oct, 04:30 pm" */
export const formatTs = (ms: number): string => {
  const d = new Date(ms);
  let h = d.getHours();
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${String(h).padStart(2, '0')}:${mm} ${ampm}`;
};

/** Value for <input type="datetime-local"> from epoch ms (local time). */
export const toLocalInput = (ms: number): string => {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
};

export const fromLocalInput = (v: string): number => new Date(v).getTime();

/** Human readable "in 2h 10m" / "Started 5m ago". */
export const relativeTime = (ms: number, now = Date.now()): string => {
  const diff = ms - now;
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60000);
  const days = Math.floor(mins / 1440);
  const hrs = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  const parts = days > 0 ? `${days}d ${hrs}h` : hrs > 0 ? `${hrs}h ${m}m` : `${m}m`;
  return diff >= 0 ? `in ${parts}` : `${parts} ago`;
};

/** Collision-safe id, safe to use as a Firebase key (no . # $ [ ] /). */
export const makeId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

/** Convert Firebase "object of objects" into an array, injecting the key as `id` when missing. */
export const toList = <T extends { id?: string }>(val: unknown): T[] => {
  if (!val || typeof val !== 'object') return [];
  return Object.entries(val as Record<string, any>)
    .filter(([, v]) => v && typeof v === 'object')
    .map(([k, v]) => ({ ...v, id: v.id ?? k })) as T[];
};

/** "Today 08:30 PM" / "Tomorrow 02:00 PM" / "25 Oct, 09:00 PM" – computed at render time so it never goes stale. */
export const scheduleLabel = (ms?: number, fallback = 'TBA', now = Date.now()): string => {
  if (!ms) return fallback;
  const d = new Date(ms);
  let h = d.getHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  const time = `${String(h).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${ampm}`;
  const startOf = (t: number) => {
    const x = new Date(t);
    x.setHours(0, 0, 0, 0);
    return x.getTime();
  };
  const dayDiff = Math.round((startOf(ms) - startOf(now)) / 86400000);
  if (dayDiff === 0) return `Today ${time}`;
  if (dayDiff === 1) return `Tomorrow ${time}`;
  if (dayDiff === -1) return `Yesterday ${time}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${time}`;
};
