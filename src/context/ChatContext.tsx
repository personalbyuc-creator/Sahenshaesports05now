import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from '../config/firebase';
import { useApp } from './AppContext';

export interface FriendItem { uid: string; name: string; since?: number }
export interface RequestItem { from: string; name: string; createdAt?: number }
export interface OutboxItem { to: string; name: string; createdAt?: number }
export interface BlockItem { uid: string; name: string; at?: number }
export interface InboxItem { lastText: string; lastAt: number; lastFrom: string }

interface ChatCtx {
  friends: FriendItem[];
  requests: RequestItem[];
  outbox: OutboxItem[];
  blocks: BlockItem[];
  inbox: Record<string, InboxItem>;
  reads: Record<string, number>;
  muted: boolean;
  isFriend: (uid: string) => boolean;
  isBlocked: (uid: string) => boolean;
  hasIncoming: (uid: string) => boolean;
  hasSent: (uid: string) => boolean;
  hasUnread: (friendUid: string) => boolean;
  unreadDm: number;
  /** friend requests + unread personal chats: shown on the live chat icon */
  badge: number;
}

const Ctx = createContext<ChatCtx | undefined>(undefined);

const listOf = <T,>(val: any, map: (k: string, v: any) => T | null): T[] => {
  if (!val || typeof val !== 'object') return [];
  return Object.entries(val).map(([k, v]) => map(k, v)).filter(Boolean) as T[];
};

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, isAuthenticated } = useApp();
  const uid = isAuthenticated ? firebaseUser?.uid || null : null;

  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [blocks, setBlocks] = useState<BlockItem[]>([]);
  const [inbox, setInbox] = useState<Record<string, InboxItem>>({});
  const [reads, setReads] = useState<Record<string, number>>({});
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!uid) {
      setFriends([]); setRequests([]); setOutbox([]); setBlocks([]); setInbox({}); setReads({}); setMuted(false);
      return;
    }
    const noop = () => {};
    const subs = [
      onValue(ref(db, `friends/${uid}`), (s) => setFriends(listOf<FriendItem>(s.val(), (k, v) => (v && typeof v === 'object' ? { uid: k, name: String(v.name || 'Player'), since: v.since } : null)).sort((a, b) => a.name.localeCompare(b.name))), noop),
      onValue(ref(db, `friendRequests/${uid}`), (s) => setRequests(listOf<RequestItem>(s.val(), (k, v) => (v && typeof v === 'object' ? { from: k, name: String(v.name || 'Player'), createdAt: v.createdAt } : null)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))), noop),
      onValue(ref(db, `friendOutbox/${uid}`), (s) => setOutbox(listOf<OutboxItem>(s.val(), (k, v) => (v && typeof v === 'object' ? { to: k, name: String(v.name || 'Player'), createdAt: v.createdAt } : null))), noop),
      onValue(ref(db, `chatBlocks/${uid}`), (s) => setBlocks(listOf<BlockItem>(s.val(), (k, v) => ({ uid: k, name: String(v?.name || 'Player'), at: v?.at }))), noop),
      onValue(ref(db, `dmInbox/${uid}`), (s) => setInbox((s.val() as Record<string, InboxItem>) || {}), noop),
      onValue(ref(db, `dmRead/${uid}`), (s) => setReads((s.val() as Record<string, number>) || {}), noop),
      onValue(ref(db, `chatMuted/${uid}`), (s) => setMuted(s.exists()), noop),
    ];
    return () => subs.forEach((u) => u());
  }, [uid]);

  const value = useMemo<ChatCtx>(() => {
    const friendSet = new Set(friends.map((f) => f.uid));
    const blockSet = new Set(blocks.map((b) => b.uid));
    const inSet = new Set(requests.map((r) => r.from));
    const outSet = new Set(outbox.map((o) => o.to));
    const hasUnread = (f: string) => {
      const i = inbox[f];
      return !!i && i.lastFrom === f && (i.lastAt || 0) > (reads[f] || 0);
    };
    const unreadDm = friends.filter((f) => hasUnread(f.uid)).length;
    return {
      friends, requests, outbox, blocks, inbox, reads, muted,
      isFriend: (u) => friendSet.has(u),
      isBlocked: (u) => blockSet.has(u),
      hasIncoming: (u) => inSet.has(u),
      hasSent: (u) => outSet.has(u),
      hasUnread,
      unreadDm,
      badge: requests.length + unreadDm,
    };
  }, [friends, requests, outbox, blocks, inbox, reads, muted]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export const useChat = (): ChatCtx => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useChat must be used inside ChatProvider');
  return c;
};
