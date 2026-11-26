import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ref, onValue, query, orderByChild, limitToLast } from 'firebase/database';
import { ArrowLeft, MoreVertical, Trash2, Ban } from 'lucide-react';
import { db } from '../../config/firebase';
import { useApp } from '../../context/AppContext';
import { useChat } from '../../context/ChatContext';
import { usePublicProfiles } from '../../hooks/usePublicProfiles';
import { ChatAvatar, Composer, fmtTime, dayKey, dayLabel } from './shared';
import { sendDm, markDmRead, clearDm, blockUser, DM_COOLDOWN_MS, DM_VISIBLE, MAX_DM_LEN } from '../../services/chat';

interface DmMsg { id: string; from: string; text: string; createdAt: number }

/** Personal chat with one friend – text only. */
export const DmThread: React.FC<{ friendUid: string; onBack: () => void }> = ({ friendUid, onBack }) => {
  const { firebaseUser, user } = useApp();
  const chat = useChat();
  const me = { uid: firebaseUser?.uid || '', name: user?.name || 'Player' };
  const friend = chat.friends.find((f) => f.uid === friendUid);
  const friendName = friend?.name || chat.blocks.find((b) => b.uid === friendUid)?.name || 'Chat';
  const profile = usePublicProfiles([friendUid])[friendUid];
  const [msgs, setMsgs] = useState<DmMsg[]>([]);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState<'' | 'clear' | 'block'>('');
  const [err, setErr] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useEffect(() => {
    if (!me.uid) return;
    const q = query(ref(db, `dm/${me.uid}/${friendUid}`), orderByChild('createdAt'), limitToLast(DM_VISIBLE));
    return onValue(q, (s) => {
      const v = (s.val() || {}) as Record<string, any>;
      setMsgs(Object.entries(v).filter(([, m]) => m && typeof m.text === 'string').map(([id, m]) => ({ id, from: String(m.from), text: m.text, createdAt: Number(m.createdAt) || Date.now() })).sort((a, b) => a.createdAt - b.createdAt));
    }, () => {});
  }, [me.uid, friendUid]);

  // mark as read whenever something new from the friend is on screen
  const lastFromFriend = [...msgs].reverse().find((m) => m.from === friendUid)?.createdAt || 0;
  useEffect(() => {
    if (me.uid && lastFromFriend > (chat.reads[friendUid] || 0)) void markDmRead(me.uid, friendUid);
  }, [lastFromFriend, me.uid, friendUid]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs.length]);

  const rows = useMemo(() => msgs, [msgs]);

  return (
    <div className="absolute inset-0 z-[45] flex flex-col bg-[#060b09]">
      <header className="shrink-0 flex items-center gap-3 px-3 py-2.5 bg-[#07100d] border-b border-emerald-950/60">
        <button type="button" onClick={onBack} aria-label="Back" className="p-1 text-slate-300 active:scale-90">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <ChatAvatar src={profile?.avatarUrl} name={friendName} uid={friendUid} size={38} vip={profile?.isVip} />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="font-heading font-black text-base text-slate-100 truncate">{friendName}</p>
          <p className="text-[10px] text-slate-400">Personal chat • text only</p>
        </div>
        <div className="relative">
          <button type="button" onClick={() => setMenu((v) => !v)} aria-label="More" className="p-2 text-slate-300 active:scale-90">
            <MoreVertical className="w-5 h-5" />
          </button>
          {menu && (
            <div className="absolute right-0 top-full mt-1 w-44 rounded-2xl bg-[#0a1411] border border-emerald-950 shadow-2xl overflow-hidden z-10">
              <button type="button" onClick={() => { setMenu(false); setConfirm('clear'); }} className="w-full flex items-center gap-2 px-4 py-3 text-sm text-slate-200 active:bg-emerald-900/30"><Trash2 className="w-4 h-4" /> Clear chat</button>
              <button type="button" onClick={() => { setMenu(false); setConfirm('block'); }} className="w-full flex items-center gap-2 px-4 py-3 text-sm text-red-300 active:bg-red-900/30"><Ban className="w-4 h-4" /> Block</button>
            </div>
          )}
        </div>
      </header>

      <div
        ref={scroller}
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
        className="flex-1 overflow-y-auto px-3 py-3 space-y-1.5"
      >
        {rows.length === 0 && <p className="text-center text-xs text-slate-500 py-16">No messages yet. Say hi to {friendName} 👋</p>}
        {rows.map((m, i) => {
          const mine = m.from === me.uid;
          const newDay = i === 0 || dayKey(rows[i - 1].createdAt) !== dayKey(m.createdAt);
          return (
            <React.Fragment key={m.id}>
              {newDay && <div className="text-center py-2"><span className="text-[10px] font-bold text-slate-500 bg-[#0a1411] border border-emerald-950 rounded-full px-3 py-1">{dayLabel(m.createdAt)}</span></div>}
              <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-sm leading-snug break-words select-text ${mine ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-[#03110c] rounded-br-md' : 'bg-[#0d1b17] border border-emerald-950/80 text-slate-100 rounded-bl-md'}`}>
                  <span className="whitespace-pre-wrap">{m.text}</span>
                  <span className={`block text-[9px] mt-0.5 text-right ${mine ? 'text-emerald-950/70' : 'text-slate-500'}`}>{fmtTime(m.createdAt)}</span>
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {err && <p className="shrink-0 text-[11px] text-red-300 px-4 py-1 bg-[#07100d]">{err}</p>}

      <Composer
        storeKey={`dm:${friendUid}`}
        placeholder={`Message ${friendName}`}
        maxLen={MAX_DM_LEN}
        cooldownMs={DM_COOLDOWN_MS}
        blockedText={friend ? undefined : 'You are not friends any more, so this chat is closed.'}
        onSend={(t) => sendDm(me, friendUid, t)}
        onSent={() => { stick.current = true; }}
      />

      {confirm && (
        <div className="absolute inset-0 z-50 bg-black/75 flex items-center justify-center p-6" onClick={() => setConfirm('')}>
          <div className="w-full max-w-xs rounded-3xl bg-[#07100d] border border-emerald-500/30 p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <p className="text-sm text-slate-200 leading-relaxed">
              {confirm === 'clear' ? 'Clear this chat on your side? Your friend keeps their copy.' : `Block ${friendName}? You will stop being friends and they cannot message you.`}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirm('')} className="py-2.5 rounded-2xl bg-[#0a1411] border border-emerald-950 text-slate-200 text-sm font-bold active:scale-95">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  const kind = confirm;
                  setConfirm('');
                  const r = kind === 'clear' ? await clearDm(me.uid, friendUid) : await blockUser(me, { uid: friendUid, name: friendName });
                  if (!r.ok) setErr(r.error || 'Failed.');
                  else if (kind === 'block') onBack();
                }}
                className="py-2.5 rounded-2xl bg-red-600 text-white text-sm font-bold active:scale-95"
              >
                {confirm === 'clear' ? 'Clear' : 'Block'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
