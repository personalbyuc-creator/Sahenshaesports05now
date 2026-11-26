import React, { useState } from 'react';
import { ArrowLeft, Users, UserPlus, ShieldOff, Check, X, MessageCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useChat } from '../../context/ChatContext';
import { usePublicProfiles } from '../../hooks/usePublicProfiles';
import { ChatAvatar, fmtTime, dayLabel } from './shared';
import { acceptFriendRequest, declineFriendRequest, cancelFriendRequest, unblockUser } from '../../services/chat';

export type FriendsTab = 'friends' | 'requests' | 'blocked';

interface Props {
  initialTab?: FriendsTab;
  onClose: () => void;
  onOpenDm: (uid: string) => void;
}

/** Full screen panel: my friends, friend requests (accept / decline) and blocked players. */
export const FriendsPanel: React.FC<Props> = ({ initialTab = 'friends', onClose, onOpenDm }) => {
  const { firebaseUser, user } = useApp();
  const chat = useChat();
  const [tab, setTab] = useState<FriendsTab>(initialTab);
  const [busyId, setBusyId] = useState('');
  const [err, setErr] = useState('');
  const me = { uid: firebaseUser?.uid || '', name: user?.name || 'Player' };

  const uids = [...chat.friends.map((f) => f.uid), ...chat.requests.map((r) => r.from), ...chat.outbox.map((o) => o.to), ...chat.blocks.map((b) => b.uid)];
  const profiles = usePublicProfiles(uids);

  const act = async (id: string, fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setBusyId(id);
    setErr('');
    const r = await fn();
    setBusyId('');
    if (!r.ok) setErr(r.error || 'Something went wrong.');
  };

  const tabs: { key: FriendsTab; label: string; count: number; alert?: boolean }[] = [
    { key: 'friends', label: 'Friends', count: chat.friends.length, alert: chat.unreadDm > 0 },
    { key: 'requests', label: 'Requests', count: chat.requests.length, alert: chat.requests.length > 0 },
    { key: 'blocked', label: 'Blocked', count: chat.blocks.length },
  ];

  const Empty: React.FC<{ icon: React.ReactNode; title: string; text: string }> = ({ icon, title, text }) => (
    <div className="py-16 px-8 text-center text-slate-500">
      <div className="mx-auto w-14 h-14 rounded-full bg-[#0a1411] border border-emerald-950 flex items-center justify-center text-emerald-400/70 mb-3">{icon}</div>
      <p className="font-heading font-bold text-slate-300 text-base">{title}</p>
      <p className="text-xs mt-1 leading-relaxed">{text}</p>
    </div>
  );

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-[#060b09]">
      <header className="shrink-0 flex items-center gap-3 px-4 py-3 bg-[#07100d] border-b border-emerald-950/60">
        <button type="button" onClick={onClose} aria-label="Back" className="p-1 -ml-1 text-slate-300 active:scale-90">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="font-heading font-black text-lg tracking-wider text-slate-100 uppercase">Chat Friends</h2>
      </header>

      <div className="shrink-0 grid grid-cols-3 gap-1 p-2 bg-[#07100d] border-b border-emerald-950/60">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`relative py-2 rounded-xl text-xs font-bold transition-colors active:scale-95 ${tab === t.key ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50' : 'text-slate-400 border border-transparent'}`}
          >
            {t.label}{t.count > 0 ? ` (${t.count})` : ''}
            {t.alert && tab !== t.key && <span className="absolute top-1 right-3 w-2 h-2 rounded-full bg-red-500" />}
          </button>
        ))}
      </div>

      {err && <p className="shrink-0 mx-4 mt-3 text-xs px-3 py-2 rounded-xl bg-red-950/50 border border-red-500/40 text-red-300">{err}</p>}

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
        {tab === 'friends' &&
          (chat.friends.length === 0 ? (
            <Empty icon={<Users className="w-6 h-6" />} title="No friends yet" text="Tap a player's name in Live Chat and press Add friend. Once they accept you can chat privately here." />
          ) : (
            chat.friends.map((f) => {
              const inbox = chat.inbox[f.uid];
              const unread = chat.hasUnread(f.uid);
              return (
                <button key={f.uid} type="button" onClick={() => onOpenDm(f.uid)} className="w-full flex items-center gap-3 p-3 rounded-2xl bg-[#0a1411] border border-emerald-950/80 text-left active:scale-[0.98] transition-transform">
                  <ChatAvatar src={profiles[f.uid]?.avatarUrl} name={f.name} uid={f.uid} size={44} vip={profiles[f.uid]?.isVip} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading font-bold text-slate-100 truncate">{f.name}</span>
                      {inbox && <span className="text-[10px] text-slate-500 shrink-0">{dayLabel(inbox.lastAt) === 'Today' ? fmtTime(inbox.lastAt) : dayLabel(inbox.lastAt)}</span>}
                    </div>
                    <p className={`text-xs truncate ${unread ? 'text-slate-100 font-semibold' : 'text-slate-400'}`}>
                      {inbox ? `${inbox.lastFrom === me.uid ? 'You: ' : ''}${inbox.lastText}` : 'Say hi 👋'}
                    </p>
                  </div>
                  {unread ? <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" /> : <MessageCircle className="w-4 h-4 text-emerald-400/70 shrink-0" />}
                </button>
              );
            })
          ))}

        {tab === 'requests' && (
          <>
            {chat.requests.length === 0 && chat.outbox.length === 0 && (
              <Empty icon={<UserPlus className="w-6 h-6" />} title="No requests" text="New friend requests will show up here so you can accept or decline them." />
            )}
            {chat.requests.map((r) => (
              <div key={r.from} className="flex items-center gap-3 p-3 rounded-2xl bg-[#0a1411] border border-amber-500/40">
                <ChatAvatar src={profiles[r.from]?.avatarUrl} name={r.name} uid={r.from} size={44} vip={profiles[r.from]?.isVip} />
                <div className="min-w-0 flex-1">
                  <p className="font-heading font-bold text-slate-100 truncate">{r.name}</p>
                  <p className="text-[11px] text-slate-400">wants to be your friend</p>
                </div>
                <button type="button" disabled={busyId === r.from} onClick={() => act(r.from, () => acceptFriendRequest(me, { uid: r.from, name: r.name }))} aria-label="Accept" className="w-10 h-10 rounded-full bg-[#10e5a5] text-slate-950 flex items-center justify-center active:scale-90 disabled:opacity-50">
                  <Check className="w-5 h-5" />
                </button>
                <button type="button" disabled={busyId === r.from} onClick={() => act(r.from, () => declineFriendRequest(me, r.from))} aria-label="Decline" className="w-10 h-10 rounded-full bg-[#0f1c18] border border-slate-700 text-slate-300 flex items-center justify-center active:scale-90 disabled:opacity-50">
                  <X className="w-5 h-5" />
                </button>
              </div>
            ))}
            {chat.outbox.length > 0 && <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 pt-3 px-1">Sent by you</p>}
            {chat.outbox.map((o) => (
              <div key={o.to} className="flex items-center gap-3 p-3 rounded-2xl bg-[#0a1411] border border-emerald-950/80">
                <ChatAvatar src={profiles[o.to]?.avatarUrl} name={o.name} uid={o.to} size={40} vip={profiles[o.to]?.isVip} />
                <div className="min-w-0 flex-1">
                  <p className="font-heading font-bold text-slate-100 truncate">{o.name}</p>
                  <p className="text-[11px] text-slate-400">waiting for them to accept</p>
                </div>
                <button type="button" disabled={busyId === o.to} onClick={() => act(o.to, () => cancelFriendRequest(me, o.to))} className="px-3 py-1.5 rounded-xl bg-[#0f1c18] border border-slate-700 text-slate-300 text-[11px] font-bold active:scale-95 disabled:opacity-50">Cancel</button>
              </div>
            ))}
          </>
        )}

        {tab === 'blocked' &&
          (chat.blocks.length === 0 ? (
            <Empty icon={<ShieldOff className="w-6 h-6" />} title="Nobody blocked" text="Blocked players cannot message you and their live chat messages stay hidden." />
          ) : (
            chat.blocks.map((b) => (
              <div key={b.uid} className="flex items-center gap-3 p-3 rounded-2xl bg-[#0a1411] border border-emerald-950/80">
                <ChatAvatar src={profiles[b.uid]?.avatarUrl} name={b.name} uid={b.uid} size={40} />
                <p className="min-w-0 flex-1 font-heading font-bold text-slate-100 truncate">{b.name}</p>
                <button type="button" disabled={busyId === b.uid} onClick={() => act(b.uid, () => unblockUser(me, b.uid))} className="px-3 py-1.5 rounded-xl bg-red-950/40 border border-red-500/40 text-red-300 text-[11px] font-bold active:scale-95 disabled:opacity-50">Unblock</button>
              </div>
            ))
          ))}
      </div>
    </div>
  );
};
