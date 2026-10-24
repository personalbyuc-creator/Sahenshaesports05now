import { ref, set } from 'firebase/database';
import { db } from '../config/firebase';
import { formatTs, makeId } from '../utils/format';

export interface AuditActor {
  uid: string;
  name: string;
  role: 'admin' | 'staff';
}

let actor: AuditActor | null = null;
export const setAuditActor = (a: AuditActor | null) => {
  actor = a;
};

/** Writes one line to the audit log (who did what). Never throws – logging must not break a money action. */
export async function logAudit(action: string, detail: string): Promise<void> {
  if (!actor) return;
  const id = makeId('LOG');
  const now = Date.now();
  try {
    await set(ref(db, `auditLogs/${id}`), {
      id,
      action,
      detail,
      actorUid: actor.uid,
      actorName: actor.name,
      role: actor.role,
      createdAt: now,
      time: formatTs(now),
    });
  } catch {
    /* ignore */
  }
}
