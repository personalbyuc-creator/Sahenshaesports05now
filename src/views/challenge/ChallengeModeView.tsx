import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Plus, Swords, Send, Lock, Flag, Trophy, X, Copy } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatTs } from '../../utils/format';
import {
  Actor, Challenge, CmCategory, CmFinal, CmMessage, CmResult, CM_CATEGORIES, STATUS_COLOR, STATUS_LABEL, catLabel,
  cancelChallenge, createChallenge, joinChallenge, markReady, raiseDispute, saveRoom, sendMessage, startMatch,
  submitResult, watchChallenge, watchChallenges, watchChat, watchFinal, watchResults, watchRoom,
} from '../../services/challenge';

type Tab = 'available' | 'mine' | 'accepted' | 'history';
const inputCls = 'w-full bg-[#050c0a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400';
const btnCls = 'w-full bg-[#10e5a5] disabled:opacity-50 text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase active:scale-95 transition-all';

export const StatusPill: React.FC<{ s: Challenge['status'] }> = ({ s }) => (
  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border bg-black/30 ${STATUS_COLOR[s]}`}>{STATUS_LABEL[s]}</span>
);

export const ChallengeModeView: React.FC = () => {
  const { firebaseUser, user, navigateTo, showToast } = useApp();
  const uid = firebaseUser?.uid || '';
  const actor: Actor = { uid, name: user?.name || 'Player', role: 'player' };

  const [list, setList] = useState<Challenge[]>([]);
  const [tab, setTab] = useState<Tab>('available');
  const [cat, setCat] = useState<CmCategory | 'ALL'>('ALL');
  const [openId, setOpenId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => watchChallenges(setList), []);

  const mine = useMemo(() => list.filter((c) => c.creatorUid === uid || c.opponentUid === uid), [list, uid]);
  const shown = useMemo(() => {
    let l: Challenge[] = [];
    if (tab === 'available') l = list.filter((c) => c.status === 'open' && c.creatorUid !== uid);
    if (tab === 'mine') l = mine.filter((c) => c.creatorUid === uid && !['completed', 'cancelled'].includes(c.status));
    if (tab === 'accepted') l = mine.filter((c) => c.opponentUid === uid && !['completed', 'cancelled'].includes(c.status));
    if (tab === 'history') l = mine.filter((c) => ['completed', 'cancelled'].includes(c.status));
    return cat === 'ALL' ? l : l.filter((c) => c.category === cat);
  }, [list, mine, tab, cat, uid]);

  const [form, setForm] = useState({ category: 'CS' as CmCategory, title: '', rules: '', ign: '' });
  const doCreate = async () => {
    if (!uid) return;
    if (form.ign.trim().length < 2) return showToast('In-game name', 'Enter your in-game name.');
    setBusy(true);
    try {
      const id = await createChallenge(actor, form);
      setShowCreate(false); setForm({ category: 'CS', title: '', rules: '', ign: form.ign });
      setOpenId(id);
    } catch (e: any) { showToast('Could not create', e?.message || 'Please try again.'); }
    setBusy(false);
  };

  if (openId) return <ChallengeDetail id={openId} actor={actor} onBack={() => setOpenId(null)} />;

  return (
    <div className="flex-1 flex flex-col px-4 pt-3 pb-28 space-y-3 select-none">
      <div className="flex items-center justify-between">
        <button onClick={() => navigateTo('home')} aria-label="Back" className="p-2 -ml-2 text-slate-200"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="font-heading font-black text-lg text-slate-100 flex items-center gap-2"><Swords className="w-5 h-5 text-orange-400" />Challenge Mode</h1>
        <button onClick={() => setShowCreate(true)} className="flex items-center gap-1 bg-[#10e5a5] text-slate-950 font-bold text-xs px-3 py-2 rounded-xl active:scale-95"><Plus className="w-4 h-4" />Create</button>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {([['ALL', 'All'], ...CM_CATEGORIES.map((c) => [c.id, c.label])] as [string, string][]).map(([id, label]) => (
          <button key={id} onClick={() => setCat(id as any)} className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border ${cat === id ? 'bg-cyan-400 text-slate-950 border-cyan-400' : 'text-slate-300 border-slate-700'}`}>{label}</button>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-1.5 bg-[#08120f] border border-slate-800 rounded-2xl p-1">
        {([['available', 'Available'], ['mine', 'My'], ['accepted', 'Accepted'], ['history', 'History']] as [Tab, string][]).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`py-2 rounded-xl text-[11px] font-bold ${tab === id ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400'}`}>{label}</button>
        ))}
      </div>

      <div className="space-y-2">
        {shown.length === 0 && <p className="text-center text-xs text-slate-400 py-10">Nothing here yet.</p>}
        {shown.map((c) => (
          <button key={c.id} onClick={() => setOpenId(c.id)} className="w-full text-left bg-[#08120f] border border-slate-800/80 rounded-2xl p-3.5 active:scale-[0.99]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-cyan-300">{catLabel(c.category)} • {c.challengeId}</span>
              <StatusPill s={c.status} />
            </div>
            <span className="block text-sm font-bold text-slate-100 mt-1 truncate">{c.title}</span>
            <span className="block text-[11px] text-slate-400 mt-0.5">{c.creatorName} ({c.creatorIgn}){c.opponentName ? ` vs ${c.opponentName} (${c.opponentIgn})` : ''} • {formatTs(c.createdAt)}</span>
          </button>
        ))}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-cyan-500 rounded-3xl p-5 space-y-3">
            <div className="flex justify-between items-center border-b border-slate-800 pb-2">
              <h3 className="font-heading font-bold text-lg text-slate-100">Create Challenge</h3>
              <button onClick={() => setShowCreate(false)} className="text-slate-400 p-1"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {CM_CATEGORIES.map((c) => (
                <button key={c.id} onClick={() => setForm({ ...form, category: c.id })} className={`py-2 rounded-xl text-[11px] font-bold border ${form.category === c.id ? 'bg-cyan-400 text-slate-950 border-cyan-400' : 'text-slate-300 border-slate-700'}`}>{c.label}</button>
              ))}
            </div>
            <input className={inputCls} placeholder="Title (optional)" maxLength={60} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <input className={inputCls} placeholder="Your in-game name" maxLength={30} value={form.ign} onChange={(e) => setForm({ ...form, ign: e.target.value })} />
            <textarea className={inputCls} rows={3} maxLength={400} placeholder="Rules (rounds, weapons, map…)" value={form.rules} onChange={(e) => setForm({ ...form, rules: e.target.value })} />
            <button disabled={busy} onClick={doCreate} className={btnCls}>{busy ? 'Creating…' : 'Create Challenge'}</button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ detail ------------------------------------------------------------------ */
const ChallengeDetail: React.FC<{ id: string; actor: Actor; onBack: () => void }> = ({ id, actor, onBack }) => {
  const { showToast } = useApp();
  const [c, setC] = useState<Challenge | null | undefined>(undefined);
  const [msgs, setMsgs] = useState<CmMessage[]>([]);
  const [room, setRoom] = useState<{ roomId: string; password: string } | null>(null);
  const [results, setResults] = useState<Record<string, CmResult>>({});
  const [fin, setFin] = useState<CmFinal | null>(null);
  const [text, setText] = useState('');
  const [ign, setIgn] = useState('');
  const [roomForm, setRoomForm] = useState({ roomId: '', password: '' });
  const [res, setRes] = useState({ outcome: 'win' as 'win' | 'loss', kills: '', proofUrl: '', note: '' });
  const [rep, setRep] = useState({ open: false, reason: '', proofUrl: '' });
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const isPlayer = !!c && (c.creatorUid === actor.uid || c.opponentUid === actor.uid);

  useEffect(() => watchChallenge(id, setC), [id]);
  useEffect(() => {
    if (!isPlayer) { setMsgs([]); setRoom(null); setResults({}); return; }
    const u = [watchChat(id, setMsgs), watchRoom(id, setRoom), watchResults(id, setResults), watchFinal(id, setFin)];
    return () => u.forEach((f) => f());
  }, [id, isPlayer]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);

  const run = async (fn: () => Promise<any>, ok?: string) => {
    setBusy(true);
    try { await fn(); if (ok) showToast('Done', ok); } catch (e: any) { showToast('Not allowed', e?.message || 'Something went wrong.'); }
    setBusy(false);
  };

  if (c === undefined) return <div className="flex-1 flex items-center justify-center text-xs text-slate-400">Loading…</div>;
  if (c === null) return <div className="p-6 text-center text-sm text-slate-300">Challenge not found. <button onClick={onBack} className="text-cyan-300 underline">Back</button></div>;

  const iAmCreator = c.creatorUid === actor.uid;
  const other = iAmCreator ? c.opponentName : c.creatorName;
  const myResult = results[actor.uid];
  const canSubmit = isPlayer && ['ready', 'live', 'waiting', 'result_submitted', 'under_review'].includes(c.status) && (!myResult || !!myResult.rejected);
  const imReady = !!c.readyBy?.[actor.uid];

  return (
    <div className="flex-1 flex flex-col px-4 pt-3 pb-28 space-y-3 select-none">
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label="Back" className="p-2 -ml-2 text-slate-200"><ArrowLeft className="w-5 h-5" /></button>
        <div className="min-w-0 flex-1">
          <span className="text-[10px] font-bold text-cyan-300 block">{catLabel(c.category)} • {c.challengeId}</span>
          <h2 className="font-heading font-black text-base text-slate-100 truncate">{c.title}</h2>
        </div>
        <StatusPill s={c.status} />
      </div>

      <div className="bg-[#08120f] border border-slate-800 rounded-2xl p-3.5 text-xs text-slate-300 space-y-1">
        <p><b className="text-slate-100">{c.creatorName}</b> ({c.creatorIgn}) {c.opponentName ? <>vs <b className="text-slate-100">{c.opponentName}</b> ({c.opponentIgn})</> : '— waiting for opponent'}</p>
        {c.rules && <p className="text-slate-400 whitespace-pre-wrap">{c.rules}</p>}
        {c.assignedStaffName && <p className="text-[10px] text-slate-500">Reviewer: {c.assignedStaffName}</p>}
      </div>

      {/* Join / cancel */}
      {c.status === 'open' && !isPlayer && (
        <div className="bg-[#08120f] border border-cyan-500/40 rounded-2xl p-3.5 space-y-2">
          <input className={inputCls} placeholder="Your in-game name" maxLength={30} value={ign} onChange={(e) => setIgn(e.target.value)} />
          <button disabled={busy || ign.trim().length < 2} onClick={() => run(() => joinChallenge(actor, c.id, ign), 'You joined. Chat is open.')} className={btnCls}>Join Challenge</button>
        </div>
      )}
      {c.status === 'open' && iAmCreator && (
        <button disabled={busy} onClick={() => run(() => cancelChallenge(actor, c))} className="w-full border border-red-500/50 text-red-400 font-bold py-2.5 rounded-xl text-xs uppercase">Cancel Challenge</button>
      )}

      {isPlayer && c.opponentUid && (
        <>
          {/* Room details – players only */}
          <div className="bg-[#08120f] border border-yellow-500/40 rounded-2xl p-3.5 space-y-2">
            <span className="text-[11px] font-bold text-yellow-300 flex items-center gap-1"><Lock className="w-3 h-3" />Room details (private)</span>
            {room ? (
              <div className="text-xs text-slate-200 flex items-center justify-between gap-2">
                <span>ID: <b className="font-mono">{room.roomId}</b> • Pass: <b className="font-mono">{room.password || '—'}</b></span>
                <button onClick={() => navigator.clipboard?.writeText(`${room.roomId} ${room.password}`).catch(() => {})} aria-label="Copy"><Copy className="w-4 h-4 text-slate-400" /></button>
              </div>
            ) : <p className="text-[11px] text-slate-400">Not shared yet.</p>}
            {['accepted', 'waiting', 'ready'].includes(c.status) && (
              <div className="flex gap-2">
                <input className={inputCls} placeholder="Room ID" value={roomForm.roomId} onChange={(e) => setRoomForm({ ...roomForm, roomId: e.target.value })} />
                <input className={inputCls} placeholder="Password" value={roomForm.password} onChange={(e) => setRoomForm({ ...roomForm, password: e.target.value })} />
                <button disabled={busy} onClick={() => run(() => saveRoom(actor, c, roomForm.roomId, roomForm.password), 'Room details shared with your opponent.')} className="shrink-0 bg-yellow-400 text-slate-950 font-bold px-3 rounded-xl text-xs">Save</button>
              </div>
            )}
          </div>

          {['waiting', 'ready'].includes(c.status) && (
            <div className="flex gap-2">
              <button disabled={busy || imReady} onClick={() => run(() => markReady(actor, c))} className={btnCls}>{imReady ? 'You are Ready' : "I'm Ready"}</button>
              {c.status === 'ready' && <button disabled={busy} onClick={() => run(() => startMatch(actor, c))} className="w-full bg-red-500 text-white font-bold py-2.5 rounded-xl text-xs uppercase">Start Match (Live)</button>}
            </div>
          )}

          {/* Private chat */}
          <div className="bg-[#08120f] border border-slate-800 rounded-2xl p-3 space-y-2">
            <span className="text-[11px] font-bold text-slate-300">Private chat with {other}</span>
            <div className="h-48 overflow-y-auto space-y-1.5 pr-1">
              {msgs.length === 0 && <p className="text-[11px] text-slate-500 text-center pt-8">Say hi and share match details.</p>}
              {msgs.map((m) => (
                <div key={m.id} className={`flex ${m.uid === actor.uid ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] px-3 py-1.5 rounded-2xl text-xs ${m.uid === actor.uid ? 'bg-emerald-500/20 text-emerald-100' : 'bg-slate-800 text-slate-100'}`}>{m.text}</div>
                </div>
              ))}
              <div ref={endRef} />
            </div>
            {!['completed', 'cancelled'].includes(c.status) && (
              <div className="flex gap-2">
                <input className={inputCls} placeholder="Message…" maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { const t = text; setText(''); run(() => sendMessage(actor, c, t)); } }} />
                <button disabled={!text.trim()} onClick={() => { const t = text; setText(''); run(() => sendMessage(actor, c, t)); }} className="shrink-0 bg-cyan-400 text-slate-950 px-3 rounded-xl" aria-label="Send"><Send className="w-4 h-4" /></button>
              </div>
            )}
          </div>

          {/* Result */}
          {fin ? (
            <div className="bg-emerald-500/10 border border-emerald-400/60 rounded-2xl p-3.5 text-sm text-emerald-200 flex items-center gap-2"><Trophy className="w-5 h-5" />Final result: <b>{fin.winnerName}</b> won{fin.note ? ` — ${fin.note}` : ''}</div>
          ) : (
            <>
              {myResult && !myResult.rejected && (
                <div className="bg-[#08120f] border border-orange-500/40 rounded-2xl p-3.5 text-xs text-slate-300">
                  Your result: <b className="text-slate-100">{myResult.outcome === 'win' ? 'I won' : 'I lost'}</b> — Pending verification.
                </div>
              )}
              {myResult?.rejected && <div className="bg-red-500/10 border border-red-500/50 rounded-2xl p-3 text-xs text-red-300">Your proof was rejected: {myResult.rejected}. Submit again.</div>}
              {canSubmit && (
                <div className="bg-[#08120f] border border-slate-800 rounded-2xl p-3.5 space-y-2">
                  <span className="text-[11px] font-bold text-slate-200">Submit match result</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['win', 'loss'] as const).map((o) => (
                      <button key={o} onClick={() => setRes({ ...res, outcome: o })} className={`py-2 rounded-xl text-xs font-bold border ${res.outcome === o ? 'bg-cyan-400 text-slate-950 border-cyan-400' : 'text-slate-300 border-slate-700'}`}>{o === 'win' ? 'I won' : 'I lost'}</button>
                    ))}
                  </div>
                  <input className={inputCls} inputMode="numeric" placeholder="My kills (optional)" value={res.kills} onChange={(e) => setRes({ ...res, kills: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
                  <input className={inputCls} placeholder="Screenshot / recording link (https://…)" value={res.proofUrl} onChange={(e) => setRes({ ...res, proofUrl: e.target.value })} />
                  <input className={inputCls} placeholder="Note (optional)" maxLength={300} value={res.note} onChange={(e) => setRes({ ...res, note: e.target.value })} />
                  <button disabled={busy} onClick={() => run(() => submitResult(actor, c, { outcome: res.outcome, kills: res.kills ? Number(res.kills) : undefined, proofUrl: res.proofUrl, note: res.note }), 'Result submitted. Pending verification.')} className={btnCls}>Submit Result</button>
                </div>
              )}
              {!['completed', 'cancelled', 'disputed'].includes(c.status) && (
                <button onClick={() => setRep({ ...rep, open: true })} className="w-full border border-red-500/40 text-red-400 font-bold py-2.5 rounded-xl text-xs uppercase flex items-center justify-center gap-2"><Flag className="w-4 h-4" />Report / Dispute</button>
              )}
            </>
          )}
        </>
      )}

      {rep.open && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-red-500/60 rounded-3xl p-5 space-y-3">
            <div className="flex justify-between items-center"><h3 className="font-heading font-bold text-lg text-slate-100">Report Match</h3><button onClick={() => setRep({ ...rep, open: false })} className="text-slate-400 p-1"><X className="w-4 h-4" /></button></div>
            <textarea className={inputCls} rows={3} maxLength={400} placeholder="What went wrong?" value={rep.reason} onChange={(e) => setRep({ ...rep, reason: e.target.value })} />
            <input className={inputCls} placeholder="Proof link (optional, https://…)" value={rep.proofUrl} onChange={(e) => setRep({ ...rep, proofUrl: e.target.value })} />
            <button disabled={busy} onClick={() => run(async () => { await raiseDispute(actor, c, rep.reason, rep.proofUrl); setRep({ open: false, reason: '', proofUrl: '' }); }, 'Report sent to admin.')} className={btnCls}>Send Report</button>
          </div>
        </div>
      )}
    </div>
  );
};
