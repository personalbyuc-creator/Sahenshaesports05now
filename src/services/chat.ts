/**
 * Live chat + friends + personal chat (text only).
 *
 * Everything runs on the Realtime Database with security rules (database.rules.json) – no server needed.
 *
 *   liveChat/messages/{id}        public room, newest 60 are shown
 *   liveChat/lastSent/{uid}       the 5 second delay is enforced by the DATABASE RULES, not only by the app
 *   friendRequests/{to}/{from}    incoming requests      friendOutbox/{from}/{to}  requests I sent
 *   friends/{uid}/{friendUid}     accepted friends (stored on both sides)
 *   chatBlocks/{uid}/{blocked}    people I blocked: their live messages are hidden for me, no friend request / DM
 *   dm/{uid}/{friendUid}/{id}     personal chat (each side keeps a copy)   dmInbox / dmRead = last message + unread
 *   chatPresence/{uid}            who is inside the live chat right now
 *   chatMuted/{uid}               admin mute
 */
import { ref, update, set, remove, push, serverTimestamp, onDisconnect } from 'firebase/database';
import { db } from '../config/firebase';

export const LIVE_COOLDOWN_MS = 5000;
export const DM_COOLDOWN_MS = 1500;
export const MAX_LIVE_LEN = 200;
export const MAX_DM_LEN = 500;
export const LIVE_VISIBLE = 60;
export const DM_VISIBLE = 120;

export interface ChatResult {
  ok: boolean;
  error?: string;
}

export interface Me {
  uid: string;
  name: string;
}

/** collapse spaces / line breaks, trim */
export const cleanText = (t: string): string => String(t || '').replace(/\s+/g, ' ').trim();

/** The public room never allows links (keeps scam links out of a money app). */
const LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]{2,}\.(com|in|net|org|me|co|io|xyz|app|link|gg|ly|tk|ml|ga|cf|top|site|online|vip|bet|win|club|live|info|shop|store|cc|to)\b)/i;
export const hasLink = (t: string): boolean => LINK_RE.test(t);

const mapError = (e: any, fallback: string): string => {
  const code = String(e?.code || e?.message || '');
  if (/permission/i.test(code)) return fallback;
  if (/network|offline|disconnected/i.test(code)) return 'Network problem. Please check your internet connection.';
  return fallback;
};

/* ------------------------------------------------------------------ */
/* Live chat                                                            */
/* ------------------------------------------------------------------ */

export async function sendLiveMessage(me: Me, text: string, isAdmin: boolean): Promise<ChatResult> {
  const t = cleanText(text);
  if (!t) return { ok: false, error: 'Type a message first.' };
  if (t.length > MAX_LIVE_LEN) return { ok: false, error: `Message is too long (max ${MAX_LIVE_LEN} characters).` };
  if (hasLink(t)) return { ok: false, error: 'Links are not allowed in live chat. Send text only.' };
  try {
    const id = push(ref(db, 'liveChat/messages')).key as string;
    const msg: Record<string, unknown> = { uid: me.uid, name: me.name, text: t, createdAt: serverTimestamp() };
    if (isAdmin) msg.admin = true;
    // ONE atomic write: the message + the "last sent" stamp. The rules reject it when the previous message is under 5 seconds old.
    await update(ref(db), {
      [`liveChat/messages/${id}`]: msg,
      [`liveChat/lastSent/${me.uid}`]: serverTimestamp(),
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: mapError(e, 'Could not send. Wait 5 seconds between messages and make sure you are not muted.') };
  }
}

export async function deleteLiveMessage(id: string): Promise<ChatResult> {
  try {
    await remove(ref(db, `liveChat/messages/${id}`));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: mapError(e, 'Could not delete this message.') };
  }
}

/** Admin only. */
export async function setMuted(uid: string, muted: boolean): Promise<ChatResult> {
  try {
    if (muted) await set(ref(db, `chatMuted/${uid}`), { at: serverTimestamp() });
    else await remove(ref(db, `chatMuted/${uid}`));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: mapError(e, 'Could not change the mute.') };
  }
}

/** Marks me as "inside the live chat". Removed automatically when the app is closed. Returns a cleanup function. */
export function joinPresence(uid: string): () => void {
  const r = ref(db, `chatPresence/${uid}`);
  set(r, serverTimestamp()).catch(() => {});
  onDisconnect(r).remove().catch(() => {});
  return () => {
    remove(r).catch(() => {});
  };
}

/* ------------------------------------------------------------------ */
/* Friends                                                              */
/* ------------------------------------------------------------------ */

export async function sendFriendRequest(me: Me, other: Me): Promise<ChatResult> {
  if (me.uid === other.uid) return { ok: false, error: 'You cannot add yourself.' };
  try {
    await update(ref(db), {
      [`friendRequests/${other.uid}/${me.uid}`]: { from: me.uid, name: me.name, createdAt: serverTimestamp() },
      [`friendOutbox/${me.uid}/${other.uid}`]: { to: other.uid, name: other.name, createdAt: serverTimestamp() },
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: mapError(e, 'Could not send the request. This player may not accept requests.') };
  }
}

export async function cancelFriendRequest(me: Me, otherUid: string): Promise<ChatResult> {
  try {
    await update(ref(db), {
      [`friendRequests/${otherUid}/${me.uid}`]: null,
      [`friendOutbox/${me.uid}/${otherUid}`]: null,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: mapError(e, 'Could not cancel the request.') };
  }
}

export async function declineFriendRequest(me: Me, fromUid: string): Promise<ChatResult> {
  try {
    await update(ref(db), {
      [`friendRequests/${me.uid}/${fromUid}`]: null,
      [`friendOutbox/${fromUid}/${me.uid}`]: null,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: mapError(e, 'Could not decline the request.') };
  }
}

export async function acceptFriendRequest(me: Me, from: { uid: string; name: string }): Promise<ChatResult> {
  try {
    await update(ref(db), {
      [`friends/${me.uid}/${from.uid}`]: { uid: from.uid, name: from.name, since: serverTimestamp() },
      [`friends/${from.uid}/${me.uid}`]: { uid: me.uid, name: me.name, since: serverTimestamp() },
      // request is done (also clears a crossed request if both players asked each other)
      [`friendRequests/${me.uid}/${from.uid}`]: null,
      [`friendOutbox/${from.uid}/${me.uid}`]: null,
      [`friendRequests/${from.uid}/${me.uid}`]: null,
      [`friendOutbox/${me.uid}/${from.uid}`]: null,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: mapError(e, 'Could not accept the request. Please try again.') };
  }
}

export async function removeFriend(me: Me, otherUid: string): Promise<ChatResult> {
  try {
    await update(ref(db), {
      [`friends/${me.uid}/${otherUid}`]: null,
      [`friends/${otherUid}/${me.uid}`]: null,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: mapError(e, 'Could not remove this friend.') };
  }
}

/* ------------------------------------------------------------------ */
/* Block                                                                */
/* ------------------------------------------------------------------ */

/** Blocking hides their live messages for me, ends the friendship / pending requests and stops personal chat. They are not told. */
export async function blockUser(me: Me, other: Me): Promise<ChatResult> {
  if (me.uid === other.uid) return { ok: false, error: 'You cannot block yourself.' };
  try {
    await update(ref(db), {
      [`chatBlocks/${me.uid}/${other.uid}`]: { name: other.name, at: serverTimestamp() },
      [`friends/${me.uid}/${other.uid}`]: null,
      [`friends/${other.uid}/${me.uid}`]: null,
      [`friendRequests/${me.uid}/${other.uid}`]: null,
      [`friendOutbox/${other.uid}/${me.uid}`]: null,
      [`friendRequests/${other.uid}/${me.uid}`]: null,
      [`friendOutbox/${me.uid}/${other.uid}`]: null,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: mapError(e, 'Could not block this player. Please try again.') };
  }
}

export async function unblockUser(me: Me, otherUid: string): Promise<ChatResult> {
  try {
    await remove(ref(db, `chatBlocks/${me.uid}/${otherUid}`));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: mapError(e, 'Could not unblock. Please try again.') };
  }
}

/* ------------------------------------------------------------------ */
/* Personal chat (friends only, text only)                              */
/* ------------------------------------------------------------------ */

export async function sendDm(me: Me, friendUid: string, text: string): Promise<ChatResult> {
  const t = cleanText(text);
  if (!t) return { ok: false, error: 'Type a message first.' };
  if (t.length > MAX_DM_LEN) return { ok: false, error: `Message is too long (max ${MAX_DM_LEN} characters).` };
  try {
    const id = push(ref(db, `dm/${me.uid}/${friendUid}`)).key as string;
    const msg = { from: me.uid, text: t, createdAt: serverTimestamp() };
    const inbox = { lastText: t.slice(0, 80), lastAt: serverTimestamp(), lastFrom: me.uid };
    await update(ref(db), {
      [`dm/${me.uid}/${friendUid}/${id}`]: msg,
      [`dm/${friendUid}/${me.uid}/${id}`]: msg,
      [`dmInbox/${me.uid}/${friendUid}`]: inbox,
      [`dmInbox/${friendUid}/${me.uid}`]: inbox,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: mapError(e, 'Could not send. You can only message your friends.') };
  }
}

export async function markDmRead(meUid: string, friendUid: string): Promise<void> {
  try {
    await set(ref(db, `dmRead/${meUid}/${friendUid}`), serverTimestamp());
  } catch {
    /* cosmetic */
  }
}

/** Clears the chat on MY side only. */
export async function clearDm(meUid: string, friendUid: string): Promise<ChatResult> {
  try {
    await update(ref(db), { [`dm/${meUid}/${friendUid}`]: null, [`dmInbox/${meUid}/${friendUid}`]: null });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: mapError(e, 'Could not clear the chat.') };
  }
}
