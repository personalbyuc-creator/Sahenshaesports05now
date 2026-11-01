import React, { useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { Challenge, needsSettle, settleOnServer, watchChallenges } from '../../services/challenge';

/**
 * Invisible helper (mounted once in App.tsx). Every 30 s it asks the server to settle the signed-in player's
 * own challenges when something is due: 5-min reminder, 10-min room timeout, refund after cancel, payout.
 * Admin / staff with the duels permission also sweep every challenge, so nothing waits for a player to open the app.
 */
export const CmAutomation: React.FC = () => {
  const { firebaseUser, isAdmin, isStaff, can } = useApp();
  const uid = firebaseUser?.uid || '';
  const sweeper = isAdmin || (isStaff && can('duels'));
  const list = useRef<Challenge[]>([]);
  const last = useRef<Record<string, number>>({});

  useEffect(() => (uid ? watchChallenges((l) => { list.current = l; }) : undefined), [uid]);
  useEffect(() => {
    if (!uid) return;
    const run = () => {
      const t = Date.now();
      for (const c of list.current) {
        if (!(sweeper || c.creatorUid === uid || c.opponentUid === uid)) continue;
        if (!needsSettle(c, t)) continue;
        if (t - (last.current[c.id] || 0) < 25_000) continue;
        last.current[c.id] = t;
        settleOnServer(c.id);
      }
    };
    const first = setTimeout(run, 3000);
    const iv = setInterval(run, 30_000);
    return () => { clearTimeout(first); clearInterval(iv); };
  }, [uid, sweeper]);
  return null;
};
