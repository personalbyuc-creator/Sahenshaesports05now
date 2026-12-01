import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ref, onValue, query, orderByChild, limitToLast } from 'firebase/database';
import { ArrowLeft, Users, Crown, ShieldCheck, ChevronDown, Info, UserPlus, Reply, Copy, Trash2 } from 'lucide-react';
import { db } from '../config/firebase';
import { useApp } from '../context/AppContext';
import { useChat } from '../context/ChatContext';
import { usePublicProfiles } from '../hooks/usePublicProfiles';
import { ChatAvatar, Composer, fmtTime, dayKey, dayLabel, nameColor, SwipeRow, ReplyQuote, MessageSheet, copyText, jumpToMessage } from '../components/chat/shared';
import { UserSheet, SheetTarget } from '../components/chat/UserSheet';
import { FriendsPanel, FriendsTab } from '../components/chat/FriendsPanel';
import { DmThread } from '../components/chat/DmThread';
import { sendLiveMessage, deleteLiveMessage, makeReply, joinPresence, LIVE_COOLDOWN_MS, LIVE_VISIBLE, MAX_LIVE_LEN, type ReplyRef } from '../services/chat';

interface LiveMsg { id: string; uid: string; name: string; text: string; createdAt: number; admin?: boolean; reply?: ReplyRef }

/** Public live chat: everyone can write (one message every 5 seconds, text only). Tap a player for friend request / block. */
export const LiveChatView: React.FC = () => {
  const { goBack, firebaseUser, user, isAdmin } = useApp();
  const chat = useChat();
  const meUid = firebaseUser?.uid || '';
  const me = { uid: meUid, name: user?.name || 'Player' };

  const [msgs, setMsgs] = useState<LiveMsg[]>([]);
  const [online, setOnline] = useState(0);
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [friendsTab, setFriendsTab] = useState<FriendsTab | null>(null);
  const [dmWith, setDmWith] = useState<string | null>(null);
  const [newBelow, setNewBelow] = useState(0);
  const [replyTo, setReplyTo] = useState<ReplyRef | null>(null);
  const [actionMsg, setActionMsg] = useState<LiveMsg | null>(null);
  const [flashId, setFlashId] = useState('');
  const [notice, setNotice] = useState('');

  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const lastCount = useRef(0);

  // live messages (newest 60)
  useEffect(() => {
    const q = query(ref(db, 'liveChat/messages'), orderByChild('createdAt'), limitToLast(LIVE_VISIBLE));
    return onValue(q, (s) => {
      const v = (s.val() || {}) as Record<string, any>;
      setMsgs(
        Object.entries(v)
          .filter(([, m]) => m && typeof m.text === 'string' && typeof m.uid === 'string')
          .map(([id, m]) => ({ id, uid: m.uid, name: String(m.name || 'Player'), text: m.text, createdAt: Number(m.createdAt) || Date.now(), admin: m.admin === true, reply: m.reply && typeof m.reply.text === 'string' ? { id: String(m.reply.id || ''), name: String(m.reply.name || 'Player'), text: String(m.reply.text) } : undefined }))
          .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
      );
    }, () => {});
  }, []);

  // who is inside the chat
  useEffect(() => {
    if (!meUid) return;
    const leave = joinPresence(meUid);
    const unsub = onValue(ref(db, 'chatPresence'), (s) => setOnline(s.exists() ? Object.keys(s.val()).length : 0), () => {});
    return () => {
      unsub();
      leave();
    };
  }, [meUid]);

  // blocked players are hidden for me
  const visible = useMemo(() => msgs.filter((m) => !chat.isBlocked(m.uid)), [msgs, chat.blocks]); // eslint-disable-line react-hooks/exhaustive-deps
  const profiles = usePublicProfiles(visible.map((m) => m.uid).concat(chat.friends.map((f) => f.uid)));

  // keep the view at the bottom unless the person scrolled up to read
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const added = visible.length - lastCount.current;
    lastCount.current = visible.length;
    if (stick.current) {
      el.scrollTop = el.scrollHeight;
      setNewBelow(0);
    } else if (added > 0) {
      setNewBelow((n) => n + added);
    }
  }, [visible]);

  const jumpDown = () => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    stick.current = true;
    setNewBelow(0);
  };

  const startReply = (m: LiveMsg) => setReplyTo(makeReply(m.id, m.name, m.text));
  const showNotice = (t: string) => { setNotice(t); window.setTimeout(() => setNotice(''), 2200); };
  const removeMine = async (m: LiveMsg) => {
    const r = await deleteLiveMessage(m.id);
    if (!r.ok) showNotice(r.error || 'Could not delete this message.');
    else if (replyTo?.id === m.id) setReplyTo(null);
  };

  const openDm = (uid: string) => {
    setFriendsTab(null);
    setDmWith(uid);
  };

  return (
    <div className="relative flex flex-col h-[100dvh] bg-[#060b09] overflow-hidden select-none">
      {/* ---------- header ---------- */}
      <header className="shrink-0 flex items-center justify-between gap-2 px-3 py-2.5 bg-[#07100d] border-b border-emerald-950/60 z-10">
        <div className="flex items-center gap-2.5 min-w-0">
          <button type="button" onClick={goBack} aria-label="Back" className="p-1 text-slate-300 active:scale-90">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="leading-tight min-w-0">
            <h1 className="font-heading font-black text-lg tracking-wider text-slate-100 uppercase">Live Chat</h1>
            <p className="flex items-center gap-1.5 text-[11px] text-emerald-300">
              <span className="relative flex w-2 h-2"><span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-70" /><span className="relative w-2 h-2 rounded-full bg-emerald-400" /></span>
              {online > 0 ? `${online} online` : 'Live'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setFriendsTab(chat.requests.length > 0 ? 'requests' : 'friends')}
          aria-label="Chat Friends"
          className="relative flex items-center gap-1.5 pl-3 pr-3.5 py-2 rounded-full bg-emerald-500/15 border border-emerald-500/50 text-emerald-300 font-heading font-bold text-xs tracking-wide active:scale-95 transition-transform"
        >
          <Users className="w-4 h-4" />
          Chat Friends
          {chat.badge > 0 && <span className="absolute -top-1.5 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center border-2 border-[#07100d]">{chat.badge}</span>}
        </button>
      </header>

      {/* ---------- top section: friends + requests ---------- */}
      <section className="shrink-0 bg-[#07100d] border-b border-emerald-950/60">
        <div className="flex items-center gap-3 px-3 py-2 overflow-x-auto no-scrollbar min-h-[64px]">
          {chat.requests.length > 0 && (
            <button type="button" onClick={() => setFriendsTab('requests')} className="shrink-0 flex flex-col items-center gap-1 active:scale-95">
              <span className="relative w-10 h-10 rounded-full bg-amber-500/20 border-2 border-amber-400 text-amber-300 flex items-center justify-center">
                <UserPlus className="w-4 h-4" />
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">{chat.requests.length}</span>
              </span>
              <span className="text-[10px] font-bold text-amber-300">Requests</span>
            </button>
          )}
          {chat.friends.map((f) => (
            <button key={f.uid} type="button" onClick={() => openDm(f.uid)} className="shrink-0 flex flex-col items-center gap-1 w-12 active:scale-95">
              <ChatAvatar src={profiles[f.uid]?.avatarUrl} name={f.name} uid={f.uid} size={40} vip={profiles[f.uid]?.isVip} dot={chat.hasUnread(f.uid)} />
              <span className="text-[10px] text-slate-300 truncate w-full text-center">{f.name}</span>
            </button>
          ))}
          {chat.friends.length === 0 && chat.requests.length === 0 && (
            <p className="text-[11px] text-slate-400 leading-snug flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-emerald-400 shrink-0" />
              Tap any player's name or photo in the chat to add them as a friend.
            </p>
          )}
        </div>
        <p className="flex items-center justify-center gap-1.5 px-3 pb-1.5 text-[10px] text-slate-500">
          <Info className="w-3 h-3" /> 1 message every 5 seconds • text only • no links
        </p>
      </section>

      {/* ---------- messages ---------- */}
      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          if (stick.current) setNewBelow(0);
        }}
        className="flex-1 overflow-y-auto px-3 py-3 relative"
      >
        {visible.length === 0 && (
          <div className="py-20 text-center text-slate-500">
            <p className="font-heading font-bold text-slate-300 text-base">No messages yet</p>
            <p className="text-xs mt-1">Be the first to say hi 👋</p>
          </div>
        )}
        {visible.map((m, i) => {
          const prev = visible[i - 1];
          const mine = m.uid === meUid;
          const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
          const grouped = !!prev && !newDay && prev.uid === m.uid && m.createdAt - prev.createdAt < 3 * 60 * 1000;
          const p = profiles[m.uid];
          const open = () => !mine && setSheet({ uid: m.uid, name: m.name, msgId: m.id, isAdminMsg: m.admin });
          return (
            <React.Fragment key={m.id}>
              {newDay && <div className="text-center py-2"><span className="text-[10px] font-bold text-slate-500 bg-[#0a1411] border border-emerald-950 rounded-full px-3 py-1">{dayLabel(m.createdAt)}</span></div>}
              <SwipeRow onReply={() => startReply(m)} className={grouped ? 'mt-0.5' : 'mt-3'}>
              <div className={`flex gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
                {!mine && (grouped ? <div className="w-9 shrink-0" /> : <ChatAvatar src={p?.avatarUrl} name={m.name} uid={m.uid} size={36} vip={p?.isVip} onClick={open} />)}
                <div className={`max-w-[78%] min-w-0 flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                  {!grouped && !mine && (
                    <button type="button" onClick={open} className="flex items-center gap-1 mb-0.5 ml-1 max-w-full active:opacity-70">
                      <span className="font-heading font-bold text-[13px] truncate" style={{ color: m.admin ? '#fcd34d' : nameColor(m.uid) }}>{m.name}</span>
                      {m.admin && <span className="flex items-center gap-0.5 text-[9px] font-black px-1.5 py-px rounded bg-amber-400 text-slate-900"><ShieldCheck className="w-2.5 h-2.5" />ADMIN</span>}
                      {p?.isVip && !m.admin && <Crown className="w-3 h-3 text-yellow-400 shrink-0" />}
                    </button>
                  )}
                  <div className="flex items-end gap-1.5">
                    <div
                      id={`lc-${m.id}`}
                      onClick={() => { if (!window.getSelection()?.toString()) setActionMsg(m); }}
                      className={`px-3.5 py-2 rounded-2xl text-sm leading-snug break-words select-text cursor-pointer transition-shadow ${flashId === m.id ? 'ring-2 ring-amber-300' : ''} ${
                        mine ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-[#03110c] rounded-br-md' : 'bg-[#0d1b17] border border-emerald-950/80 text-slate-100 rounded-bl-md'
                      } ${m.admin && !mine ? 'border-amber-400/60' : ''}`}
                    >
                      {m.reply && <ReplyQuote reply={m.reply} mine={mine} onJump={(id) => jumpToMessage(`lc-${id}`, (on) => setFlashId(on ? id : ''))} />}
                      <span className="whitespace-pre-wrap">{m.text}</span>
                      <span className={`block text-[9px] mt-0.5 text-right ${mine ? 'text-emerald-950/70' : 'text-slate-500'}`}>{fmtTime(m.createdAt)}</span>
                    </div>
                  </div>
                </div>
              </div>
              </SwipeRow>
            </React.Fragment>
          );
        })}
      </div>

      {newBelow > 0 && (
        <button type="button" onClick={jumpDown} className="absolute left-1/2 -translate-x-1/2 bottom-24 z-20 flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#10e5a5] text-slate-950 text-xs font-bold shadow-lg active:scale-95">
          <ChevronDown className="w-4 h-4" /> {newBelow} new
        </button>
      )}

      {/* ---------- composer ---------- */}
      <Composer
        storeKey="live"
        placeholder="Say something nice…"
        maxLen={MAX_LIVE_LEN}
        cooldownMs={LIVE_COOLDOWN_MS}
        blockedText={chat.muted ? 'You are muted in live chat by the admin. You can still read messages.' : undefined}
        onSend={(t) => sendLiveMessage(me, t, isAdmin, replyTo)}
        onSent={() => { stick.current = true; setReplyTo(null); }}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
      />

      {notice && <div className={`absolute left-1/2 -translate-x-1/2 bottom-28 z-[60] px-4 py-2 rounded-full ${notice === 'Copied' ? 'bg-emerald-600' : 'bg-red-600'} text-white text-xs font-bold shadow-lg`}>{notice}</div>}

      {actionMsg && (
        <MessageSheet
          preview={`${actionMsg.name}: ${actionMsg.text}`}
          onClose={() => setActionMsg(null)}
          actions={[
            { key: 'reply', label: 'Reply', icon: <Reply className="w-5 h-5 text-emerald-300" />, onClick: () => startReply(actionMsg) },
            { key: 'copy', label: 'Copy', icon: <Copy className="w-5 h-5 text-slate-300" />, onClick: () => { void copyText(actionMsg.text); showNotice('Copied'); } },
            ...(actionMsg.uid === meUid || isAdmin
              ? [{ key: 'del', label: 'Delete message', icon: <Trash2 className="w-5 h-5" />, danger: true, confirm: true, onClick: () => { void removeMine(actionMsg); } }]
              : []),
          ]}
        />
      )}

      {/* ---------- overlays ---------- */}
      {friendsTab && <FriendsPanel initialTab={friendsTab} onClose={() => setFriendsTab(null)} onOpenDm={openDm} />}
      {dmWith && <DmThread friendUid={dmWith} onBack={() => setDmWith(null)} />}
      {sheet && <UserSheet target={sheet} onClose={() => setSheet(null)} onOpenDm={openDm} />}
    </div>
  );
};
