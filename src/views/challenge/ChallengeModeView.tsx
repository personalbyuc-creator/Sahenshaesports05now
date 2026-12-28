import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Plus, Swords, Send, Lock, Flag, Trophy, X, Copy, Wallet, Flame, Users, Clock } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SHOW_MONEY } from '../../config/features';
import { ImageInput } from '../../components/ImageInput';
import { formatTs } from '../../utils/format';
import {
  Actor, Challenge, CmCategory, CmConfig, CmFinal, CmMessage, CmResult, CM_CATEGORIES, CM_MAPS, DEFAULT_CM_CONFIG, IMGBB_HELP,
  Presence, STATUS_COLOR, STATUS_LABEL, buildLeaderboard, cancelChallenge, catLabel, clearPresence, createChallenge,
  effStatus, isActive, joinChallenge, prizeFor, raiseDispute, saveRoom, sendMessage, setPresence, startMatch, submitResult,
  watchChallenge, watchChallenges, watchChat, watchConfig, watchFinal, watchPresence, watchResults, watchRoom,
} from '../../services/challenge';
import { Coin } from '../../components/Coin';

type Tab = 'lobby' | 'active' | 'history' | 'board';
const inputCls = 'w-full bg-[#050c0a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400';
const btnCls = 'w-full bg-[#10e5a5] disabled:opacity-50 text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase active:scale-95 transition-all';
const chip = (on: boolean) => `shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border ${on ? 'bg-cyan-400 text-slate-950 border-cyan-400' : 'text-slate-300 border-slate-700'}`;

export const StatusPill: React.FC<{ s: Challenge['status'] }> = ({ s }) => (
  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border bg-black/30 ${STATUS_COLOR[s]}`}>{STATUS_LABEL[s]}</span>
);
const useTick = (ms = 1000) => { const [t, setT] = useState(Date.now()); useEffect(() => { const i = setInterval(() => setT(Date.now()), ms); return () => clearInterval(i); }, [ms]); return t; };
const when = (c: Challenge) => (c.scheduledAt && !(c.status === 'open' && c.scheduledAt < Date.now()) ? formatTs(c.scheduledAt) : 'As soon as accepted');

const useWallet = () => { const a: any = useApp(); return Math.max(0, Math.floor(((a.depositBalance || 0) + (a.winningsBalance || 0)) * 100) / 100); };

export const ChallengeModeView: React.FC = () => {
  const { firebaseUser, user, navigateTo, showToast } = useApp();
  const uid = firebaseUser?.uid || '';
  const actor: Actor = { uid, name: user?.name || 'Player', role: 'player' };
  const spendable = useWallet();

  const [list, setList] = useState<Challenge[]>([]);
  const [cfg, setCfg] = useState<CmConfig>(DEFAULT_CM_CONFIG);
  const [online, setOnline] = useState<Presence[]>([]);
  const [tab, setTab] = useState<Tab>('lobby');
  const [cat, setCat] = useState<CmCategory | 'ALL'>('ALL');
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'all'>('weekly');
  const [openId, setOpenId] = useState<string | null>(null);
  const [create, setCreate] = useState<{ open: boolean; target?: Presence }>({ open: false });
  const [myIgn, setMyIgn] = useState('');

  // "Ego Battle Challenge" from a leaderboard player card
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('cm_target');
      if (!raw) return;
      sessionStorage.removeItem('cm_target');
      const t = JSON.parse(raw);
      if (t?.uid && t.uid !== uid) setCreate({ open: true, target: { uid: String(t.uid), name: String(t.name || 'Player'), ign: '', at: Date.now() } });
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { const u = [watchChallenges(setList), watchConfig(setCfg), watchPresence(setOnline)]; return () => u.forEach((f) => f()); }, []);
  useEffect(() => {
    if (!uid) return;
    const beat = () => setPresence(actor, myIgn);
    beat();
    const iv = setInterval(beat, 60_000);
    return () => { clearInterval(iv); clearPresence(uid); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, myIgn]);

  const mine = useMemo(() => list.filter((c) => c.creatorUid === uid || c.opponentUid === uid), [list, uid]);
  const shown = useMemo(() => {
    let l: Challenge[] = [];
    if (tab === 'lobby') l = list.filter((c) => c.status === 'open' && c.creatorUid !== uid && (!c.targetUid || c.targetUid === uid));
    if (tab === 'active') l = mine.filter(isActive);
    if (tab === 'history') l = mine.filter((c) => !isActive(c));
    return cat === 'ALL' ? l : l.filter((c) => c.category === cat);
  }, [list, mine, tab, cat, uid]);
  const board = useMemo(() => buildLeaderboard(list, period), [list, period]);

  if (openId) return <ChallengeDetail id={openId} actor={actor} cfg={cfg} mine={mine} spendable={spendable} onBack={() => setOpenId(null)} />;

  const tabs: [Tab, string][] = [['lobby', 'Lobby'], ['active', `Active (${mine.filter(isActive).length})`], ['history', 'History'], ['board', 'Ranking']];
  return (
    <div className="flex-1 flex flex-col px-4 pt-3 pb-28 space-y-3 select-none">
      <div className="flex items-center justify-between">
        <button onClick={() => navigateTo('home')} aria-label="Back" className="p-2 -ml-2 text-slate-200"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="font-heading font-black text-lg text-slate-100 flex items-center gap-2"><Swords className="w-5 h-5 text-orange-400" />Challenge Mode</h1>
        <button onClick={() => setCreate({ open: true })} className="flex items-center gap-1 bg-[#10e5a5] text-slate-950 font-bold text-xs px-3 py-2 rounded-xl active:scale-95"><Plus className="w-4 h-4" />Create</button>
      </div>
      <div className="flex items-center justify-between bg-[#08120f] border border-slate-800 rounded-2xl px-3.5 py-2">
        <span className="text-[11px] text-slate-400 flex items-center gap-1.5"><Wallet className="w-3.5 h-3.5" />Spendable</span>
        <span className="text-sm font-black text-emerald-300"><Coin />{spendable}</span>
        {SHOW_MONEY && <button onClick={() => navigateTo('wallet')} className="text-[10px] font-bold text-cyan-300 uppercase">Add Coins</button>}
      </div>

      <div className="grid grid-cols-4 gap-1.5 bg-[#08120f] border border-slate-800 rounded-2xl p-1">
        {tabs.map(([id, label]) => <button key={id} onClick={() => setTab(id)} className={`py-2 rounded-xl text-[11px] font-bold ${tab === id ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400'}`}>{label}</button>)}
      </div>

      {tab !== 'board' && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {([['ALL', 'All'], ...CM_CATEGORIES.map((c) => [c.id, c.label])] as [string, string][]).map(([id, label]) => <button key={id} onClick={() => setCat(id as any)} className={chip(cat === id)}>{label}</button>)}
        </div>
      )}

      {tab === 'lobby' && (
        <div className="bg-[#08120f] border border-slate-800 rounded-2xl p-3 space-y-2">
          <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-emerald-300" />Online players ({online.filter((p) => p.uid !== uid).length})</span>
          {online.filter((p) => p.uid !== uid).length === 0 && <p className="text-[11px] text-slate-500">No one else is online right now. Create an open challenge below.</p>}
          {online.filter((p) => p.uid !== uid).slice(0, 20).map((p) => (
            <div key={p.uid} className="flex items-center justify-between">
              <span className="text-xs text-slate-200 truncate"><span className="inline-block w-2 h-2 rounded-full bg-emerald-400 mr-2" />{p.name}{p.ign ? ` (${p.ign})` : ''}</span>
              <button onClick={() => setCreate({ open: true, target: p })} className="bg-orange-500 text-white text-[10px] font-bold uppercase px-3 py-1.5 rounded-lg active:scale-95">Challenge</button>
            </div>
          ))}
        </div>
      )}

      {tab === 'board' ? (
        <div className="space-y-2">
          <div className="flex gap-2">{(['daily', 'weekly', 'all'] as const).map((p) => <button key={p} onClick={() => setPeriod(p)} className={chip(period === p)}>{p === 'all' ? 'All-Time' : p === 'daily' ? 'Daily' : 'Weekly'}</button>)}</div>
          {board.length === 0 && <p className="text-center text-xs text-slate-400 py-10">No completed matches yet.</p>}
          {board.map((r, i) => (
            <div key={r.uid} className={`flex items-center gap-3 bg-[#08120f] border rounded-xl px-3 py-2.5 ${r.uid === uid ? 'border-emerald-400/60' : 'border-slate-800'}`}>
              <span className="w-6 text-center text-sm font-black text-yellow-300">{i + 1}</span>
              <div className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-100 truncate">{r.name}</span><span className="text-[10px] text-slate-400">{r.wins} wins • {r.played} played • {r.winRate}% win rate</span></div>
              {r.streak >= 2 && <span className="text-xs font-bold text-orange-400 flex items-center gap-0.5"><Flame className="w-4 h-4" />{r.streak}</span>}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {shown.length === 0 && <p className="text-center text-xs text-slate-400 py-10">Nothing here yet.</p>}
          {shown.map((c) => (
            <button key={c.id} onClick={() => setOpenId(c.id)} className="w-full text-left bg-[#08120f] border border-slate-800/80 rounded-2xl p-3.5 active:scale-[0.99]">
              <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-bold text-cyan-300">{catLabel(c.category)} {c.gameMode} • {c.challengeId}</span><StatusPill s={effStatus(c)} /></div>
              <div className="flex items-center justify-between mt-1"><span className="text-sm font-bold text-slate-100 truncate">{c.creatorName} {c.opponentName ? `vs ${c.opponentName}` : ''}</span><span className="text-sm font-black text-yellow-300">{c.entryFee > 0 ? <><Coin />{c.entryFee}</> : 'FREE'}</span></div>
              <span className="block text-[11px] text-slate-400 mt-0.5">{c.map} • {when(c)}{c.targetUid === uid ? ' • sent to you' : ''}{c.winnerUid ? (c.winnerUid === uid ? ' • You won 🏆' : ' • You lost') : ''}</span>
            </button>
          ))}
        </div>
      )}

      {create.open && <CreateModal actor={actor} cfg={cfg} mine={mine} spendable={spendable} target={create.target} ign={myIgn} onIgn={setMyIgn}
        onClose={() => setCreate({ open: false })} onCreated={(id) => { setCreate({ open: false }); setOpenId(id); showToast('Challenge created', 'Entry fee locked in escrow.'); }} />}
    </div>
  );
};

/* ------------------------------------------------------------------ create ------------------------------------------------------------------ */
const Toggle: React.FC<{ label: string; value: string; opts: [string, string]; onChange: (v: any) => void }> = ({ label, value, opts, onChange }) => (
  <div className="flex items-center justify-between"><span className="text-xs text-slate-300">{label}</span>
    <div className="flex gap-1">{opts.map((o) => <button key={o} onClick={() => onChange(o)} className={`px-3 py-1 rounded-lg text-[11px] font-bold border ${value === o ? 'bg-cyan-400 text-slate-950 border-cyan-400' : 'text-slate-400 border-slate-700'}`}>{o}</button>)}</div></div>
);

const CreateModal: React.FC<{ actor: Actor; cfg: CmConfig; mine: Challenge[]; spendable: number; target?: Presence; ign: string; onIgn: (s: string) => void; onClose: () => void; onCreated: (id: string) => void }> = ({ actor, cfg, mine, spendable, target, ign, onIgn, onClose, onCreated }) => {
  const { navigateTo, showToast } = useApp();
  const [f, setF] = useState({ category: 'CS' as CmCategory, gameMode: '1v1', map: CM_MAPS[0], limitedAmmo: 'NO' as 'YES' | 'NO', gunAttributes: 'ON' as 'ON' | 'OFF', characterSkills: 'YES' as 'YES' | 'NO', customRules: '', fee: '', when: 'now' as 'now' | 'later', at: '' });
  const [busy, setBusy] = useState(false);
  const fee = Math.floor(Number(f.fee) || 0);
  const prize = prizeFor(fee, cfg.commission);
  const low = fee > 0 && spendable < fee;
  const modes = CM_CATEGORIES.find((c) => c.id === f.category)!.modes;
  const minLocal = new Date(Date.now() + 3 * 60 * 1000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  const submit = async () => {
    setBusy(true);
    try {
      const scheduledAt = f.when === 'later' ? new Date(f.at).getTime() : 0;
      if (f.when === 'later' && !Number.isFinite(scheduledAt)) throw new Error('Pick the match time.');
      const id = await createChallenge(actor, { category: f.category, gameMode: f.gameMode, map: f.map, limitedAmmo: f.limitedAmmo, gunAttributes: f.gunAttributes, characterSkills: f.characterSkills, customRules: f.customRules, entryFee: fee, scheduledAt, ign, target }, cfg, mine);
      onCreated(id);
    } catch (e: any) { showToast('Could not create', e?.message || 'Please try again.'); }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center p-3">
      <div className="w-full max-w-sm max-h-[92vh] overflow-y-auto bg-[#091512] border border-cyan-500 rounded-3xl p-5 space-y-3">
        <div className="flex justify-between items-center border-b border-slate-800 pb-2">
          <h3 className="font-heading font-bold text-lg text-slate-100">{target ? `Challenge ${target.name}` : 'Create Challenge'}</h3>
          <button onClick={onClose} className="text-slate-400 p-1" aria-label="Close"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">{CM_CATEGORIES.map((c) => <button key={c.id} onClick={() => setF({ ...f, category: c.id, gameMode: c.modes[0] })} className={chip(f.category === c.id)}>{c.label}</button>)}</div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">{modes.map((m) => <button key={m} onClick={() => setF({ ...f, gameMode: m })} className={chip(f.gameMode === m)}>{m}</button>)}</div>
        <div><span className="text-[11px] text-slate-400">Map</span><div className="flex gap-2 mt-1 overflow-x-auto no-scrollbar">{CM_MAPS.map((m) => <button key={m} onClick={() => setF({ ...f, map: m })} className={chip(f.map === m)}>{m}</button>)}</div></div>
        <div className="space-y-2 bg-[#050c0a] border border-slate-800 rounded-xl p-3">
          <Toggle label="Limited Ammo" value={f.limitedAmmo} opts={['YES', 'NO']} onChange={(v) => setF({ ...f, limitedAmmo: v })} />
          <Toggle label="Gun Attributes" value={f.gunAttributes} opts={['ON', 'OFF']} onChange={(v) => setF({ ...f, gunAttributes: v })} />
          <Toggle label="Character Skills" value={f.characterSkills} opts={['YES', 'NO']} onChange={(v) => setF({ ...f, characterSkills: v })} />
        </div>
        <textarea className={inputCls} rows={2} maxLength={300} placeholder="Custom rules (e.g. No Roof Climbing)" value={f.customRules} onChange={(e) => setF({ ...f, customRules: e.target.value })} />
        <div>
          <span className="text-[11px] text-slate-400">Match time</span>
          <div className="flex gap-2 mt-1"><button onClick={() => setF({ ...f, when: 'now' })} className={chip(f.when === 'now')}>Now</button><button onClick={() => setF({ ...f, when: 'later' })} className={chip(f.when === 'later')}>Pick time</button></div>
          {f.when === 'later' && <input type="datetime-local" min={minLocal} className={`${inputCls} mt-2`} value={f.at} onChange={(e) => setF({ ...f, at: e.target.value })} />}
        </div>
        <input className={inputCls} placeholder="Your in-game name" maxLength={30} value={ign} onChange={(e) => onIgn(e.target.value)} />
        <div>
          <input className={inputCls} inputMode="numeric" placeholder={`Entry fee (Coins) (${cfg.minFee} – ${cfg.maxFee})`} value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value.replace(/\D/g, '').slice(0, 6) })} />
          <div className="flex gap-2 mt-2">{[0, 10, 20, 50, 100].filter((a) => a >= cfg.minFee && a <= cfg.maxFee).map((a) => <button key={a} type="button" onClick={() => setF({ ...f, fee: String(a) })} className={chip(f.fee === String(a))}>{a === 0 ? 'Free' : a}</button>)}</div>
          {f.fee !== '' && fee === 0 && <p className="text-[11px] text-emerald-300 mt-1.5">Free challenge – no coins are locked and there is no prize pot.</p>}
          {fee > 0 && <p className="text-[11px] text-slate-400 mt-1.5">Pot <Coin />{prize.pot} • Platform {cfg.commission}% (<Coin />{prize.admin}) • <b className="text-emerald-300">Winner gets <Coin />{prize.winner}</b></p>}
          <p className="text-[10px] text-slate-500 mt-1">{fee === 0 && f.fee !== '' ? 'Nothing is taken from your wallet for a free challenge.' : 'Your fee is locked from your wallet now and refunded 100% if the match is cancelled.'}</p>
        </div>
        {low && SHOW_MONEY && <button onClick={() => navigateTo('wallet')} className="w-full border border-yellow-500/60 text-yellow-300 font-bold py-2 rounded-xl text-xs uppercase">Balance <Coin />{spendable} is low – Add Coins</button>}
        <button disabled={busy || f.fee === '' || fee < cfg.minFee || fee > cfg.maxFee || low} onClick={submit} className={btnCls}>{busy ? 'Creating…' : `Send Challenge${f.fee === '' ? '' : fee ? ` • ${fee} Coins` : ' • FREE'}`}</button>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ detail ------------------------------------------------------------------ */
const ChallengeDetail: React.FC<{ id: string; actor: Actor; cfg: CmConfig; mine: Challenge[]; spendable: number; onBack: () => void }> = ({ id, actor, cfg, mine, spendable, onBack }) => {
  const { showToast, navigateTo } = useApp();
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
  const t = useTick();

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
  const copy = (v: string) => { navigator.clipboard?.writeText(v).then(() => showToast('Copied', v)).catch(() => {}); };

  if (c === undefined) return <div className="flex-1 flex items-center justify-center text-xs text-slate-400">Loading…</div>;
  if (c === null) return <div className="p-6 text-center text-sm text-slate-300">Challenge not found. <button onClick={onBack} className="text-cyan-300 underline">Back</button></div>;

  const iAmCreator = c.creatorUid === actor.uid;
  const other = iAmCreator ? c.opponentName : c.creatorName;
  const myResult = results[actor.uid];
  const st = effStatus(c, t);
  const closed = ['completed', 'cancelled'].includes(c.status);
  const prize = prizeFor(c.entryFee, c.commissionPct);
  const canSubmit = isPlayer && ['ready', 'live', 'result_submitted', 'under_review'].includes(c.status) && (!myResult || !!myResult.rejected);
  const windowOpen = !!c.scheduledAt && t >= c.scheduledAt && ['accepted', 'waiting', 'ready'].includes(c.status);
  const low = c.entryFee > 0 && spendable < c.entryFee;

  return (
    <div className="flex-1 flex flex-col px-4 pt-3 pb-28 space-y-3 select-none">
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label="Back" className="p-2 -ml-2 text-slate-200"><ArrowLeft className="w-5 h-5" /></button>
        <div className="min-w-0 flex-1"><span className="text-[10px] font-bold text-cyan-300 block">{catLabel(c.category)} {c.gameMode} • {c.challengeId}</span><h2 className="font-heading font-black text-base text-slate-100 truncate">{c.title}</h2></div>
        <StatusPill s={st} />
      </div>

      <div className="bg-[#08120f] border border-slate-800 rounded-2xl p-3.5 text-xs text-slate-300 space-y-1.5">
        <p><b className="text-slate-100">{c.creatorName}</b> ({c.creatorIgn}) {c.opponentName ? <>vs <b className="text-slate-100">{c.opponentName}</b> ({c.opponentIgn})</> : '— waiting for opponent'}</p>
        <p>Map <b className="text-slate-100">{c.map}</b> • Ammo limit <b className="text-slate-100">{c.limitedAmmo}</b> • Gun attr. <b className="text-slate-100">{c.gunAttributes}</b> • Skills <b className="text-slate-100">{c.characterSkills}</b></p>
        {c.customRules && <p className="text-slate-400">Rules: {c.customRules}</p>}
        <p className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-slate-500" />{when(c)}</p>
        <p>Entry <b className="text-yellow-300">{c.entryFee > 0 ? <><Coin />{c.entryFee}</> : 'FREE'}</b> each • Winner gets <b className="text-emerald-300"><Coin />{c.payout ?? prize.winner}</b> ({c.commissionPct}% platform)</p>
        {c.status === 'completed' && c.winnerUid && <p className="text-emerald-300 font-bold">{c.winnerUid === actor.uid ? 'You won this match 🏆' : `${c.winnerUid === c.creatorUid ? c.creatorName : c.opponentName} won`}</p>}
        {c.status === 'cancelled' && <p className="text-slate-400">Cancelled{c.cancelReason ? ` – ${c.cancelReason}` : ''}. {c.refunded ? 'Entry fees refunded 100%.' : 'Refund is being processed.'}</p>}
        {c.status === 'disputed' && <p className="text-red-300">Stake is frozen until staff decide from the scoreboards.</p>}
      </div>

      {c.status === 'open' && !isPlayer && (
        <div className="bg-[#08120f] border border-cyan-500/40 rounded-2xl p-3.5 space-y-2">
          <input className={inputCls} placeholder="Your in-game name" maxLength={30} value={ign} onChange={(e) => setIgn(e.target.value)} />
          {low && SHOW_MONEY ? <button onClick={() => navigateTo('wallet')} className="w-full border border-yellow-500/60 text-yellow-300 font-bold py-2.5 rounded-xl text-xs uppercase">Add Coins to Accept (need <Coin />{c.entryFee}, have <Coin />{spendable})</button>
            : <button disabled={busy || ign.trim().length < 2} onClick={() => run(() => joinChallenge(actor, c, ign, cfg, mine), c.entryFee > 0 ? `Accepted. ${c.entryFee} Coins locked.` : 'Accepted. Free challenge.')} className={btnCls}>Accept • {c.entryFee > 0 ? <><Coin />{c.entryFee}</> : 'FREE'}</button>}
        </div>
      )}
      {c.status === 'open' && iAmCreator && <button disabled={busy} onClick={() => run(() => cancelChallenge(actor, c), 'Cancelled. Your fee is being refunded.')} className="w-full border border-red-500/50 text-red-400 font-bold py-2.5 rounded-xl text-xs uppercase">Cancel & Refund</button>}

      {isPlayer && c.opponentUid && (
        <>
          {/* Room window */}
          {!closed && (
            <div className="bg-[#08120f] border border-yellow-500/40 rounded-2xl p-3.5 space-y-2">
              <span className="text-[11px] font-bold text-yellow-300 flex items-center gap-1"><Lock className="w-3 h-3" />Room details (private)</span>
              {room ? (
                <div className="space-y-1.5">
                  {[['Room ID', room.roomId], ['Password', room.password || '—']].map(([k, v]) => (
                    <button key={k} onClick={() => copy(v)} className="w-full flex items-center justify-between bg-emerald-500/10 border border-emerald-400/50 rounded-xl px-3 py-2 text-left active:scale-[0.99]">
                      <span className="text-[11px] text-slate-300">{k}</span><span className="font-mono font-bold text-emerald-200 text-sm">{v}</span><span className="text-[10px] text-emerald-300 flex items-center gap-1"><Copy className="w-3.5 h-3.5" />Tap to copy</span>
                    </button>
                  ))}
                </div>
              ) : !c.scheduledAt || t < c.scheduledAt ? <p className="text-[11px] text-slate-400">Room window opens at {when(c)}. {iAmCreator ? 'You (challenger) create the room and enter the details here.' : 'The challenger will share the room here.'}</p>
                : <p className="text-[11px] text-yellow-200">{iAmCreator ? 'Create the custom room in Free Fire and enter the details below.' : 'Waiting for the challenger to share Room ID & Password.'} The match stays open until the room is shared or someone cancels it.</p>}
              {iAmCreator && windowOpen && (
                <div className="flex gap-2">
                  <input className={inputCls} placeholder="Room ID" value={roomForm.roomId} onChange={(e) => setRoomForm({ ...roomForm, roomId: e.target.value })} />
                  <input className={inputCls} placeholder="Password" value={roomForm.password} onChange={(e) => setRoomForm({ ...roomForm, password: e.target.value })} />
                  <button disabled={busy} onClick={() => run(() => saveRoom(actor, c, roomForm.roomId, roomForm.password), 'Room details sent to your opponent.')} className="shrink-0 bg-yellow-400 text-slate-950 font-bold px-3 rounded-xl text-xs">Send</button>
                </div>
              )}
              {c.status === 'ready' && <button disabled={busy} onClick={() => run(() => startMatch(actor, c))} className="w-full bg-red-500 text-white font-bold py-2.5 rounded-xl text-xs uppercase">We joined – Start Match</button>}
            </div>
          )}

          {/* Chat */}
          {!closed && (
            <div className="bg-[#08120f] border border-slate-800 rounded-2xl p-3 space-y-2">
              <span className="text-[11px] font-bold text-slate-300">Private chat with {other} <span className="text-slate-500 font-normal">(text only, closes when match ends)</span></span>
              <div className="h-44 overflow-y-auto space-y-1.5 pr-1">
                {msgs.length === 0 && <p className="text-[11px] text-slate-500 text-center pt-8">Say hi and discuss the match timing.</p>}
                {msgs.map((m) => (
                  <div key={m.id} className={`flex ${m.uid === actor.uid ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] px-3 py-1.5 rounded-2xl text-xs ${m.role && m.role !== 'player' ? 'bg-purple-500/20 text-purple-100' : m.uid === actor.uid ? 'bg-emerald-500/20 text-emerald-100' : 'bg-slate-800 text-slate-100'}`}>{m.role && m.role !== 'player' && <b className="block text-[10px] text-purple-300">{m.name}</b>}{m.text}</div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>
              <div className="flex gap-2">
                <input className={inputCls} placeholder="Message…" maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { const v = text; setText(''); run(() => sendMessage(actor, c, v)); } }} />
                <button disabled={!text.trim()} onClick={() => { const v = text; setText(''); run(() => sendMessage(actor, c, v)); }} className="shrink-0 bg-cyan-400 text-slate-950 px-3 rounded-xl" aria-label="Send"><Send className="w-4 h-4" /></button>
              </div>
            </div>
          )}

          {/* Result */}
          {fin && !fin.refund && <div className="bg-emerald-500/10 border border-emerald-400/60 rounded-2xl p-3.5 text-sm text-emerald-200 flex items-center gap-2"><Trophy className="w-5 h-5" />Final result: <b>{fin.winnerName}</b> won{fin.note ? ` — ${fin.note}` : ''}</div>}
          {!closed && !fin && (
            <>
              {myResult && !myResult.rejected && <div className="bg-[#08120f] border border-orange-500/40 rounded-2xl p-3.5 text-xs text-slate-300">Your result: <b className="text-slate-100">{myResult.outcome === 'win' ? 'I won' : 'I lost'}</b> — pending verification. If your opponent says the opposite, the prize is paid automatically.</div>}
              {myResult?.rejected && <div className="bg-red-500/10 border border-red-500/50 rounded-2xl p-3 text-xs text-red-300">Your proof was rejected: {myResult.rejected}. Submit again.</div>}
              {canSubmit && (
                <div className="bg-[#08120f] border border-slate-800 rounded-2xl p-3.5 space-y-2">
                  <span className="text-[11px] font-bold text-slate-200">Upload end-game scoreboard & result</span>
                  <p className="text-[10px] text-yellow-200/80">Be honest – a false “I won” claim can get your account banned.</p>
                  <div className="grid grid-cols-2 gap-2">{(['win', 'loss'] as const).map((o) => <button key={o} onClick={() => setRes({ ...res, outcome: o })} className={`py-2 rounded-xl text-xs font-bold border ${res.outcome === o ? 'bg-cyan-400 text-slate-950 border-cyan-400' : 'text-slate-300 border-slate-700'}`}>{o === 'win' ? 'I WON' : 'I LOST'}</button>)}</div>
                  <input className={inputCls} inputMode="numeric" placeholder="My kills (optional)" value={res.kills} onChange={(e) => setRes({ ...res, kills: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
                  <ImageInput kind="proof" className={inputCls} placeholder="Scoreboard image URL (https://…)" value={res.proofUrl} onChange={(v) => setRes({ ...res, proofUrl: v })} />
                  <p className="text-[10px] text-slate-500">{IMGBB_HELP}</p>
                  <input className={inputCls} placeholder="Note (optional)" maxLength={300} value={res.note} onChange={(e) => setRes({ ...res, note: e.target.value })} />
                  <button disabled={busy} onClick={() => run(() => submitResult(actor, c, { outcome: res.outcome, kills: res.kills ? Number(res.kills) : undefined, proofUrl: res.proofUrl, note: res.note }), 'Result submitted.')} className={btnCls}>Submit Result</button>
                </div>
              )}
              {!['disputed'].includes(c.status) && ['ready', 'live', 'result_submitted', 'under_review'].includes(c.status) && (
                <button onClick={() => setRep({ ...rep, open: true })} className="w-full border border-red-500/40 text-red-400 font-bold py-2.5 rounded-xl text-xs uppercase flex items-center justify-center gap-2"><Flag className="w-4 h-4" />Report / Dispute</button>
              )}
            </>
          )}
        </>
      )}

      {rep.open && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-red-500/60 rounded-3xl p-5 space-y-3">
            <div className="flex justify-between items-center"><h3 className="font-heading font-bold text-lg text-slate-100">Report Match</h3><button onClick={() => setRep({ ...rep, open: false })} className="text-slate-400 p-1" aria-label="Close"><X className="w-4 h-4" /></button></div>
            <textarea className={inputCls} rows={3} maxLength={400} placeholder="What went wrong? (settings changed, cheating, wrong result…)" value={rep.reason} onChange={(e) => setRep({ ...rep, reason: e.target.value })} />
            <ImageInput kind="proof" className={inputCls} placeholder="Proof image URL (optional, https://…)" value={rep.proofUrl} onChange={(v) => setRep({ ...rep, proofUrl: v })} />
            <p className="text-[10px] text-slate-500">{IMGBB_HELP}</p>
            <button disabled={busy} onClick={() => run(async () => { await raiseDispute(actor, c, rep.reason, rep.proofUrl); setRep({ open: false, reason: '', proofUrl: '' }); }, 'Report sent. Stake stays frozen until staff decide.')} className={btnCls}>Send Report</button>
          </div>
        </div>
      )}
    </div>
  );
};
