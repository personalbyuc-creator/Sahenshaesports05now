/** Admin-only helpers: dynamic games/categories, player bans, staff accounts. */
import { ref, set, get, update, remove } from 'firebase/database';
import { initializeApp, getApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'firebase/auth';
import { db } from '../config/firebase';
import { friendlyError, OpResult } from './wallet';
import { logAudit } from './audit';
import { makeId } from '../utils/format';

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
export interface StaffDoc {
  id?: string;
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
export async function adminCreateStaff(input: { name: string; username: string; email: string; password: string; categories: string[] }): Promise<OpResult<{ uid: string }>> {
  const email = input.email.trim().toLowerCase();
  if (input.name.trim().length < 2 || !email || input.password.length < 6) return { ok: false, error: 'Enter name, a valid email and a password of 6+ characters.' };
  if (input.categories.length === 0) return { ok: false, error: 'Select at least one category for this staff member.' };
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
      cats: Object.fromEntries(input.categories.map((c) => [c, true])),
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

export async function adminUpdateStaff(s: StaffDoc, patch: Partial<Pick<StaffDoc, 'active' | 'name' | 'username'>> & { categories?: string[] }): Promise<OpResult> {
  try {
    const upd: Record<string, any> = {};
    if (patch.active !== undefined) upd.active = patch.active;
    if (patch.name) upd.name = patch.name;
    if (patch.username) upd.username = patch.username;
    if (patch.categories) upd.cats = Object.fromEntries(patch.categories.map((c) => [c, true]));
    await update(ref(db, `staff/${s.uid}`), upd);
    if (patch.categories) await set(ref(db, `staff/${s.uid}/cats`), upd.cats);
    void logAudit('staff.update', `${s.name}: ${Object.keys(patch).join(', ')}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminStaffPasswordReset(email: string): Promise<OpResult> {
  try {
    const { auth } = await import('../config/firebase');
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
