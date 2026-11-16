import { ref, set } from 'firebase/database';
import { db } from '../config/firebase';
import { formatTs, makeId } from '../utils/format';
import { pushBroadcast } from './push';

export type NotifType = 'system' | 'match' | 'reward';

/** Personal notification for one player. Only the admin (or rules-approved writers) can create these. */
export async function notifyUser(
  uid: string,
  title: string,
  message: string,
  type: NotifType = 'system',
  id: string = makeId('N')
): Promise<void> {
  const now = Date.now();
  try {
    await set(ref(db, `userNotifs/${uid}/${id}`), {
      id,
      title,
      message,
      type,
      createdAt: now,
      time: formatTs(now),
    });
  } catch {
    /* a failed notification must never break a money operation */
  }
}

/** Broadcast to every player (admin only). */
export async function broadcastNotification(
  title: string,
  message: string,
  type: NotifType = 'system'
): Promise<number> {
  const id = makeId('B');
  const now = Date.now();
  await set(ref(db, `notifications/${id}`), {
    id,
    title,
    message,
    type,
    createdAt: now,
    time: formatTs(now),
  });
  // + a real phone notification (Firebase Cloud Messaging) for everyone who has the app; the in-app one above is always saved
  return pushBroadcast(title, message);
}
