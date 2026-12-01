/** Admin-only helpers: dynamic games/categories, player bans, staff accounts. */
import { ref, set, get, update, remove } from 'firebase/database';
import { initializeApp, getApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'firebase/auth';
import { db, auth } from '../config/firebase';
import { friendlyError, OpResult } from './wallet';
import { logAudit } from './audit';
import { makeId } from '../utils/format';
import type { BannerItem, SocialLink, ReferralConfig, BonusConfig, VipConfig, WithdrawalConfig } from '../types';

/* ------------------------------ games / categories ------------------------------ */
export interface GameDoc {
  id: string;
  name: string;
  tagline: string;
  kind?: 'Tournament' | 'Esports';
  image: string;
  bannerColor: string;
  thumbnail: string;
  order: number;
  createdAt?: number;
}

export const BANNER_COLORS = [
  'from-emerald-950 to-teal-900',
  'from-amber-950 to-orange-900',
  'from-cyan-950 to-blue-900',
  'from-purple-950 to-fuchsia-900',
  'from-rose-950 to-red-900',
];

export async function adminSaveGame(g: Partial<GameDoc> & { name: string }, nextOrder: number): Promise<OpResult<{ id: string }>> {
  const name = g.name.trim();
  if (name.length < 2) return { ok: false, error: 'Enter a category name.' };
  const id = g.id || makeId('G').toLowerCase();
  try {
    const doc: GameDoc = {
      id,
      name,
      tagline: g.tagline?.trim() || 'Custom Rooms & Tournaments',
      image: (g.image || '').trim(),
      bannerColor: g.bannerColor || BANNER_COLORS[nextOrder % BANNER_COLORS.length],
      thumbnail: g.thumbnail || name.slice(0, 8).toUpperCase(),
      order: g.order ?? nextOrder,
      createdAt: g.createdAt || Date.now(),
    };
    await set(ref(db, `games/${id}`), doc);
    await set(ref(db, 'config/gamesConfigured'), true).catch(() => {});
    void logAudit(g.id ? 'category.edit' : 'category.create', name);
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminDeleteGame(g: GameDoc, activeMatches: number): Promise<OpResult> {
  if (activeMatches > 0) return { ok: false, error: `${activeMatches} active match(es) are running in "${g.name}". Cancel/finish them first.` };
  try {
    await remove(ref(db, `games/${g.id}`));
    await set(ref(db, 'config/gamesConfigured'), true).catch(() => {}); // deleting everything must NOT bring the built-in defaults back
    void logAudit('category.delete', g.name);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminMoveGame(list: GameDoc[], index: number, dir: -1 | 1): Promise<void> {
  const j = index + dir;
  if (j < 0 || j >= list.length) return;
  const next = [...list];
  [next[index], next[j]] = [next[j], next[index]];
  // rewrite every position so the order is always 0..n-1 (no gaps / duplicates after deletions)
  const upd: Record<string, number> = {};
  next.forEach((g, i) => {
    upd[`games/${g.id}/order`] = i;
  });
  await update(ref(db), upd);
}

/* ------------------------------------ bans ------------------------------------ */
export async function adminBanUser(uid: string, name: string, email: string, reason: string): Promise<OpResult> {
  try {
    await set(ref(db, `bans/${uid}`), { uid, name, email, reason: reason.trim() || 'Violation of rules', at: Date.now() });
    void logAudit('user.ban', `${name} (${email}) – ${reason || 'no reason'}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminUnbanUser(uid: string, name: string): Promise<OpResult> {
  try {
    await remove(ref(db, `bans/${uid}`));
    void logAudit('user.unban', name);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/* ------------------------------------ staff ------------------------------------ */
export const PERM_LIST: { key: string; label: string; hint: string }[] = [
  { key: 'overview', label: 'Overview', hint: 'see the Overview dashboard (only the numbers their other permissions allow)' },
  { key: 'matches', label: 'Matches', hint: 'create / run matches of the ticked categories' },
  { key: 'categories', label: 'Categories', hint: 'add, edit, delete game categories' },
  { key: 'money', label: 'Money', hint: 'see deposits & withdrawals only' },
  { key: 'players', label: 'Players', hint: 'see players, wallets, ban, history' },
  { key: 'store', label: 'Store', hint: 'store orders & products' },
  { key: 'duels', label: 'Duels', hint: 'challenge mode rooms & disputes' },
  { key: 'grandleague', label: 'Grand League', hint: 'Sahensha Grand League: create, run stages, release rooms, declare results' },
  { key: 'draw', label: 'Lucky Draw', hint: 'create & draw lucky draws' },
  { key: 'codes', label: 'Codes', hint: 'promo codes' },
  { key: 'broadcast', label: 'Broadcast', hint: 'send notifications to everyone' },
  { key: 'content', label: 'Banners & Links', hint: 'home banners, social & support links' },
];

export interface StaffDoc {
  id?: string;
  perms?: Record<string, boolean>;
  uid: string;
  name: string;
  username: string;
  email: string;
  active: boolean;
  cats: Record<string, boolean>;
  createdAt: number;
}

export const generatePassword = () => `Staff@${Math.floor(100000 + Math.random() * 900000)}`;

/**
 * Creates the staff login. A second, temporary Firebase app is used so the admin stays logged in
 * (creating a user on the main app would sign the admin out).
 */
export async function adminCreateStaff(input: { name: string; username: string; email: string; password: string; categories: string[]; perms: Record<string, boolean> }): Promise<OpResult<{ uid: string }>> {
  const email = input.email.trim().toLowerCase();
  if (input.name.trim().length < 2 || !email || input.password.length < 6) return { ok: false, error: 'Enter name, a valid email and a password of 6+ characters.' };
  if (!Object.values(input.perms).some(Boolean)) return { ok: false, error: 'Tick at least one permission for this staff member.' };
  if (input.perms.matches && input.categories.length === 0) return { ok: false, error: 'Matches permission needs at least one category.' };
  const secName = `staff-creator-${Date.now()}`;
  const sec = initializeApp(getApp().options, secName);
  try {
    const secAuth = getAuth(sec);
    const cred = await createUserWithEmailAndPassword(secAuth, email, input.password);
    const uid = cred.user.uid;
    await signOut(secAuth);
    const doc: StaffDoc = {
      uid,
      name: input.name.trim(),
      username: input.username.trim() || email.split('@')[0],
      email,
      active: true,
      cats: Object.fromEntries((input.perms.matches ? input.categories : []).map((c) => [c, true])),
      perms: Object.fromEntries(Object.entries(input.perms).filter(([, v]) => v)),
      createdAt: Date.now(),
    };
    await set(ref(db, `staff/${uid}`), doc);
    void logAudit('staff.create', `${doc.name} (${email}) → ${input.categories.length} categories`);
    return { ok: true, uid };
  } catch (e: any) {
    const code = String(e?.code || '');
    if (code.includes('email-already-in-use')) return { ok: false, error: 'This email already has an account. Use a new email for staff.' };
    return { ok: false, error: friendlyError(e) };
  } finally {
    deleteApp(sec).catch(() => {});
  }
}

export async function adminUpdateStaff(s: StaffDoc, patch: Partial<Pick<StaffDoc, 'active' | 'name' | 'username'>> & { categories?: string[]; perms?: Record<string, boolean> }): Promise<OpResult> {
  try {
    const upd: Record<string, any> = {};
    if (patch.active !== undefined) upd.active = patch.active;
    if (patch.name) upd.name = patch.name;
    if (patch.username) upd.username = patch.username;
    if (patch.categories) upd.cats = Object.fromEntries(patch.categories.map((c) => [c, true]));
    if (patch.perms) upd.perms = Object.fromEntries(Object.entries(patch.perms).filter(([, v]) => v));
    await update(ref(db, `staff/${s.uid}`), upd);
    if (patch.categories) await set(ref(db, `staff/${s.uid}/cats`), upd.cats);
    if (patch.perms) await set(ref(db, `staff/${s.uid}/perms`), upd.perms);
    void logAudit('staff.update', `${s.name}: ${Object.keys(patch).join(', ')}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/**
 * Removes the STAFF ROLE only. The person's login account is not touched – they just lose every
 * staff permission and can no longer open the staff panel. (Their Firebase login stays, so they can
 * still use the app as a normal player.)
 */
export async function adminDeleteStaff(s: StaffDoc): Promise<OpResult> {
  try {
    await remove(ref(db, `staff/${s.uid}`));
    void logAudit('staff.delete', `${s.name} (${s.email}) – staff role removed`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminStaffPasswordReset(email: string): Promise<OpResult> {
  try {
    await sendPasswordResetEmail(auth, email);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export const readStaff = async (uid: string): Promise<StaffDoc | null> => {
  try {
    const s = await get(ref(db, `staff/${uid}`));
    return s.exists() ? (s.val() as StaffDoc) : null;
  } catch {
    return null;
  }
};

/* ----------------------------- banners ----------------------------- */
export async function adminSaveBanner(b: Partial<BannerItem> & { type: BannerItem['type'] }, nextOrder: number): Promise<OpResult<{ id: string }>> {
  if (b.type === 'image' && !(b.image || '').trim()) return { ok: false, error: 'Paste the banner image link.' };
  if (b.type === 'text' && !(b.title || '').trim()) return { ok: false, error: 'Enter a banner title.' };
  const id = b.id || makeId('BN');
  try {
    const doc: BannerItem = {
      id,
      type: b.type,
      image: (b.image || '').trim(),
      title: (b.title || '').trim(),
      subtitle: (b.subtitle || '').trim(),
      theme: b.theme || 'emerald',
      section: b.section || 'home',
      linkType: b.linkType || 'none',
      linkValue: (b.linkValue || '').trim(),
      active: b.active !== false,
      order: b.order ?? nextOrder,
      createdAt: b.createdAt || Date.now(),
    };
    await set(ref(db, `banners/${id}`), doc);
    await set(ref(db, 'config/bannersConfigured'), true).catch(() => {});
    void logAudit(b.id ? 'banner.edit' : 'banner.create', doc.title || doc.image || id);
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminDeleteBanner(id: string): Promise<OpResult> {
  try {
    await remove(ref(db, `banners/${id}`));
    await set(ref(db, 'config/bannersConfigured'), true).catch(() => {});
    void logAudit('banner.delete', id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Swap two neighbours and rewrite the order 0..n-1 (same logic for banners and links). */
export async function adminMoveOrdered(path: 'banners' | 'socialLinks', list: { id: string }[], index: number, dir: -1 | 1): Promise<void> {
  const j = index + dir;
  if (j < 0 || j >= list.length) return;
  const next = [...list];
  [next[index], next[j]] = [next[j], next[index]];
  const upd: Record<string, number> = {};
  next.forEach((x, i) => {
    upd[`${path}/${x.id}/order`] = i;
  });
  await update(ref(db), upd);
}

/* ----------------------------- social / support links ----------------------------- */
export async function adminSaveLink(l: Partial<SocialLink> & { title: string; url: string }, nextOrder: number): Promise<OpResult<{ id: string }>> {
  const title = l.title.trim();
  let url = l.url.trim();
  if (title.length < 2) return { ok: false, error: 'Enter a name for the link.' };
  if (!url) return { ok: false, error: 'Enter the link.' };
  if (!/^(https?:\/\/|mailto:|tel:)/i.test(url)) url = `https://${url}`;
  const id = l.id || makeId('LK');
  try {
    const doc: SocialLink = {
      id,
      title,
      url,
      icon: l.icon || 'link',
      iconUrl: (l.iconUrl || '').trim() || undefined,
      kind: l.kind || 'channel',
      note: (l.note || '').trim() || undefined,
      active: l.active !== false,
      order: l.order ?? nextOrder,
    } as SocialLink;
    await set(ref(db, `socialLinks/${id}`), JSON.parse(JSON.stringify(doc)));
    void logAudit(l.id ? 'link.edit' : 'link.create', `${title} (${doc.kind})`);
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminDeleteLink(id: string, title: string): Promise<OpResult> {
  try {
    await remove(ref(db, `socialLinks/${id}`));
    void logAudit('link.delete', title);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminSaveReferralConfig(c: ReferralConfig): Promise<OpResult> {
  const clean: ReferralConfig = {
    enabled: !!c.enabled,
    welcomeAmount: Math.max(0, Math.min(500, Number(c.welcomeAmount) || 0)),
    referrerReward: Math.max(0, Math.min(1000, Number(c.referrerReward) || 0)),
    minDeposit: Math.max(0, Math.min(10000, Number(c.minDeposit) || 0)),
    minMatches: Math.max(0, Math.min(20, Math.floor(Number(c.minMatches) || 0))),
  };
  try {
    await set(ref(db, 'config/referral'), clean);
    void logAudit('referral.config', `welcome ${clean.welcomeAmount} Coins, referrer ${clean.referrerReward} Coins, min deposit ${clean.minDeposit} Coins, ${clean.minMatches} match`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/* ------------------------------------------------------------------ */
/* Bonus wallet + VIP pass settings                                     */
/* ------------------------------------------------------------------ */

export async function adminSaveBonusConfig(c: BonusConfig): Promise<OpResult> {
  const clean: BonusConfig = {
    signupAmount: Math.max(0, Math.min(1000, Number(c.signupAmount) || 0)),
    matchPct: Math.max(0, Math.min(100, Number(c.matchPct) || 0)),
  };
  try {
    await set(ref(db, 'config/bonus'), clean);
    void logAudit('bonus.config', `signup ${clean.signupAmount} Coins, entry-fee bonus ${clean.matchPct}%`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminSaveVipConfig(c: VipConfig): Promise<OpResult> {
  const benefits = (c.benefits || []).map((b) => String(b).trim()).filter(Boolean).slice(0, 20);
  const clean: VipConfig = {
    enabled: !!c.enabled,
    weeklyPrice: Math.max(1, Math.min(100000, Number(c.weeklyPrice) || 0)),
    weeklyDays: Math.max(1, Math.min(3650, Math.floor(Number(c.weeklyDays) || 0))),
    monthlyPrice: Math.max(1, Math.min(100000, Number(c.monthlyPrice) || 0)),
    monthlyDays: Math.max(1, Math.min(3650, Math.floor(Number(c.monthlyDays) || 0))),
    entryDiscountPct: Math.max(0, Math.min(90, Math.round((Number(c.entryDiscountPct) || 0) * 100) / 100)),
    depositBonusPct: Math.max(0, Math.min(100, Math.round((Number(c.depositBonusPct) || 0) * 100) / 100)),
    taxDiscountPct: Math.max(0, Math.min(100, Math.round((Number(c.taxDiscountPct) || 0) * 100) / 100)),
    benefits,
  };
  try {
    await set(ref(db, 'config/vip'), clean);
    void logAudit('vip.config', `weekly ${clean.weeklyPrice} Coins/${clean.weeklyDays}d, monthly ${clean.monthlyPrice} Coins/${clean.monthlyDays}d, entry -${clean.entryDiscountPct}%, deposit +${clean.depositBonusPct}%, tax -${clean.taxDiscountPct}%${clean.enabled ? '' : ' (OFF)'}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Instant-withdrawal tax % (config/withdrawal). The database rules enforce it, so a player cannot send a lower fee. */
export async function adminSaveWithdrawalConfig(c: WithdrawalConfig): Promise<OpResult> {
  const pct = Number(c.instantTaxPercent);
  if (!Number.isFinite(pct) || pct < 0 || pct > 20) return { ok: false, error: 'Tax % must be between 0 and 20.' };
  const clean: WithdrawalConfig = { instantTaxPercent: Math.round(pct * 100) / 100 };
  try {
    await set(ref(db, 'config/withdrawal'), clean);
    void logAudit('withdrawal.config', `instant withdrawal tax ${clean.instantTaxPercent}%`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}
