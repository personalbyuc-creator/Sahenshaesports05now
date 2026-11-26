import React, { useEffect, useState } from 'react';
import { ref, get } from 'firebase/database';
import { X, UserPlus, UserCheck, Clock, MessageCircle, Ban, ShieldOff, Trash2, VolumeX, Volume2, Crown } from 'lucide-react';
import { db } from '../../config/firebase';
import { useApp } from '../../context/AppContext';
import { useChat } from '../../context/ChatContext';
import { usePublicProfiles } from '../../hooks/usePublicProfiles';
import { ChatAvatar } from './shared';
import {
  sendFriendRequest, cancelFriendRequest, acceptFriendRequest, declineFriendRequest, removeFriend,
  blockUser, unblockUser, deleteLiveMessage, setMuted, ChatResult,
} from '../../services/chat';

export interface SheetTarget {
  uid: string;
  name: string;
  /** set when opened from a live chat message (lets the admin delete it) */
  msgId?: string;
  isAdminMsg?: boolean;
}

interface Props {
  target: SheetTarget;
  onClose: () => void;
  onOpenDm: (uid: string) => void;
}

/** Bottom sheet that opens when a player is tapped: add friend, message, block (and moderation for the admin). */
export const UserSheet: React.FC<Props> = ({ target, onClose, onOpenDm }) => {
  const { firebaseUser, user, isAdmin } = useApp();
  const chat = useChat();
  const me = { uid: firebaseUser?.uid || '', name: user?.name || 'Player' };
  const other = { uid: target.uid, name: target.name };
  const prof = usePublicProfiles([target.uid])[target.uid];
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [mutedUser, setMutedUser] = useState(false);

  const isSelf = me.uid === target.uid;
  const friend = chat.isFriend(target.uid);
  const blocked = chat.isBlocked(target.uid);
  const incoming = chat.hasIncoming(target.uid);
  const sent = chat.hasSent(target.uid);

  useEffect(() => {
    if (!isAdmin || isSelf) return;
    get(ref(db, `chatMuted/${target.uid}`)).then((s) => setMutedUser(s.exists())).catch(() => {});
  }, [isAdmin, isSelf, target.uid]);

  const run = async (fn: () => Promise<ChatResult>, okText?: string, closeAfter = false) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const r = await fn();
    setBusy(false);
    if (!r.ok) return setMsg({ text: r.error || 'Something went wrong.', error: true });
    if (okText) setMsg({ text: okText });
    if (closeAfter) onClose();
  };

  const Btn: React.FC<{ onClick: () => void; icon: React.ReactNode; label: string; tone?: 'primary' | 'danger' | 'plain' }> = ({ onClick, icon, label, tone = 'plain' }) => (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold active:scale-[0.98] transition-transform disabled:opacity-60 border ${
        tone === 'primary' ? 'bg-[#10e5a5] text-slate-950 border-transparent' : tone === 'danger' ? 'bg-red-950/40 text-red-300 border-red-500/40' : 'bg-[#0a1411] text-slate-100 border-emerald-950/80'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <div className="absolute inset-0 z-50 flex items-end bg-black/70 backdrop-blur-[2px]" onClick={onClose}>
      <div className="w-full rounded-t-3xl bg-[#07100d] border-t border-emerald-500/30 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto w-10 h-1 rounded-full bg-slate-700" />
        <div className="flex items-center gap-3">
          <ChatAvatar src={prof?.avatarUrl} name={target.name} uid={target.uid} size={56} vip={prof?.isVip} />
          <div className="min-w-0 flex-1">
            <p className="font-heading font-black text-lg text-slate-100 truncate flex items-center gap-1.5">
              {target.name}
              {prof?.isVip && <Crown className="w-4 h-4 text-yellow-400 shrink-0" />}
            </p>
            <p className="text-[11px] text-slate-400">
              {isSelf ? 'This is you' : friend ? 'Your friend' : blocked ? 'Blocked' : incoming ? 'Wants to be your friend' : sent ? 'Request sent' : 'Live chat player'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 text-slate-400 active:scale-90">
            <X className="w-5 h-5" />
          </button>
        </div>

        {msg && (
          <p className={`text-xs px-3 py-2 rounded-xl border ${msg.error ? 'bg-red-950/50 border-red-500/40 text-red-300' : 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'}`}>{msg.text}</p>
        )}

        {!isSelf && !confirmBlock && (
          <div className="space-y-2">
            {friend && <Btn tone="primary" icon={<MessageCircle className="w-5 h-5" />} label="Message" onClick={() => { onClose(); onOpenDm(target.uid); }} />}
            {!friend && !blocked && incoming && (
              <>
                <Btn tone="primary" icon={<UserCheck className="w-5 h-5" />} label="Accept friend request" onClick={() => run(() => acceptFriendRequest(me, { uid: target.uid, name: target.name }), 'You are friends now.')} />
                <Btn icon={<X className="w-5 h-5" />} label="Decline request" onClick={() => run(() => declineFriendRequest(me, target.uid), undefined, true)} />
              </>
            )}
            {!friend && !blocked && !incoming && !sent && <Btn tone="primary" icon={<UserPlus className="w-5 h-5" />} label="Add friend" onClick={() => run(() => sendFriendRequest(me, other), 'Friend request sent.')} />}
            {!friend && !blocked && !incoming && sent && <Btn icon={<Clock className="w-5 h-5" />} label="Request sent – tap to cancel" onClick={() => run(() => cancelFriendRequest(me, target.uid), 'Request cancelled.')} />}
            {friend && <Btn icon={<UserCheck className="w-5 h-5" />} label="Remove friend" onClick={() => run(() => removeFriend(me, target.uid), 'Friend removed.')} />}
            {blocked ? (
              <Btn icon={<ShieldOff className="w-5 h-5" />} label="Unblock" onClick={() => run(() => unblockUser(me, target.uid), 'Unblocked.')} />
            ) : (
              <Btn tone="danger" icon={<Ban className="w-5 h-5" />} label="Block" onClick={() => setConfirmBlock(true)} />
            )}
            {isAdmin && (
              <div className="pt-2 mt-1 border-t border-emerald-950/70 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Admin</p>
                {target.msgId && <Btn tone="danger" icon={<Trash2 className="w-5 h-5" />} label="Delete this message" onClick={() => run(() => deleteLiveMessage(target.msgId as string), undefined, true)} />}
                <Btn
                  icon={mutedUser ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                  label={mutedUser ? 'Unmute in live chat' : 'Mute in live chat'}
                  onClick={() => run(async () => { const r = await setMuted(target.uid, !mutedUser); if (r.ok) setMutedUser(!mutedUser); return r; }, mutedUser ? 'Unmuted.' : 'Muted. They can read but not write.')}
                />
              </div>
            )}
          </div>
        )}

        {!isSelf && confirmBlock && (
          <div className="space-y-3">
            <p className="text-sm text-slate-300 leading-relaxed">
              Block <b className="text-slate-100">{target.name}</b>? Their live chat messages will be hidden for you and they cannot send you friend requests or personal messages. They will not be told.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirmBlock(false)} className="py-3 rounded-2xl bg-[#0a1411] border border-emerald-950/80 text-slate-200 text-sm font-bold active:scale-95">Cancel</button>
              <button type="button" disabled={busy} onClick={() => run(() => blockUser(me, other), undefined, true)} className="py-3 rounded-2xl bg-red-600 text-white text-sm font-bold active:scale-95 disabled:opacity-60">{busy ? 'Blocking…' : 'Block'}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
