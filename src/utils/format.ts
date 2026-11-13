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

/** Only plain http(s) links are allowed to open from the app (blocks javascript: / data: links). Returns the clean URL or null. */
export const safeExternalUrl = (raw?: string | null): string | null => {
  const v = String(raw || '').trim();
  if (!v) return null;
  const withProto = /^https?:\/\//i.test(v) ? v : /^[a-z0-9.-]+\.[a-z]{2,}(\/|$|\?)/i.test(v) ? `https://${v}` : '';
  if (!withProto) return null;
  try {
    const u = new URL(withProto);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
};

const SITE_NAMES: [RegExp, string][] = [
  [/amazon\.|amzn\./i, 'Amazon'],
  [/flipkart\.|fkrt\./i, 'Flipkart'],
  [/meesho\./i, 'Meesho'],
  [/myntra\./i, 'Myntra'],
  [/ajio\./i, 'Ajio'],
  [/snapdeal\./i, 'Snapdeal'],
  [/nykaa\./i, 'Nykaa'],
  [/tatacliq\./i, 'Tata CLiQ'],
  [/croma\./i, 'Croma'],
  [/jiomart\./i, 'JioMart'],
];

/** "Amazon", "Flipkart" … or the plain domain name for any other shop. */
export const siteName = (url?: string | null): string => {
  const safe = safeExternalUrl(url);
  if (!safe) return '';
  const host = new URL(safe).hostname.replace(/^www\./, '');
  return SITE_NAMES.find(([re]) => re.test(host))?.[1] || host;
};

/** VIP status of a player profile. Old admin-granted VIPs (no vipUntil) stay active until the admin removes them. */
export const vipStatus = (p?: { isVip?: boolean; vipDaysLeft?: number; vipUntil?: number } | null, now = Date.now()): { active: boolean; daysLeft: number; until?: number } => {
  if (!p || !p.isVip) return { active: false, daysLeft: 0 };
  const until = num(p.vipUntil);
  if (until > 0) {
    const left = until - now;
    return left > 0 ? { active: true, daysLeft: Math.max(1, Math.ceil(left / 86400000)), until } : { active: false, daysLeft: 0, until };
  }
  return { active: true, daysLeft: Math.max(0, num(p.vipDaysLeft)) };
};

/** Database key for a seat's player name (prefixed so Firebase never turns the map into an array). */
export const seatKey = (n: number) => `s${n}`;

/**
 * Accepts only real YouTube links (watch / live / shorts / youtu.be / embed) and returns a clean https URL,
 * '' for an empty input, or null when the text is not a YouTube link. Blocks javascript: / other sites on purpose.
 */
export function cleanYoutubeUrl(input: string): string | null {
  const raw = String(input || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (host !== 'youtube.com' && host !== 'youtu.be' && host !== 'youtube-nocookie.com') return null;
    u.protocol = 'https:';
    return u.toString().slice(0, 300);
  } catch {
    return null;
  }
}
