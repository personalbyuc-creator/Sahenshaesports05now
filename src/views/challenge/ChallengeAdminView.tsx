import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ExternalLink, Send } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatTs } from '../../utils/format';
import {
  Actor, Challenge, CmConfig, CmDispute, CmFinal, CmMessage, CmResult, CmVerification, DEFAULT_CM_CONFIG, assignStaff, cancelChallenge, catLabel,
  claimChallenge, declareFinal, effStatus, raiseDispute, rejectEvidence, resolveDispute, saveConfig, sendMessage, settleOnServer,
  submitVerification, watchChallenge, watchChallenges, watchChat, watchConfig, watchDisputes, watchFinal, watchLogs, watchResults, watchVerification,
} from '../../services/challenge';
import { StatusPill } from './ChallengeModeView';
import { ImageInput } from '../../components/ImageInput';
import { Coin } from '../../components/Coin';

type Tab = 'queue' | 'all' | 'history' | 'logs' | 'settings';
const inputCls = 'w-full bg-[#050c0a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400';
const btn = 'flex-1 disabled:opacity-50 font-bold py-2 rounded-xl text-[11px] uppercase active:scale-95';

/** One screen for both roles. Admin sees everything; staff sees assigned challenges + unassigned ones to claim. */
export const ChallengeAdminView: React.FC = () => {
  const { firebaseUser, user, isAdmin, isStaff, staffName, navigateTo } = useApp();
  const role = isAdmin ? 'admin' : 'staff';
  const actor: Actor = { uid: firebaseUser?.uid || '', name: isAdmin ? 'Admin' : staffName || user?.name || 'Staff', role };
  const [list, setList] = useState<Challenge[]>([]);
  const [disputes, setDisputes] = useState<CmDispute[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [cfg, setCfg] = useState<CmConfig>(DEFAULT_CM_CONFIG);
  const [tab, setTab] = useState<Tab>('queue');
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => { const u = [watchChallenges(setList), watchDisputes(setDisputes), watchConfig(setCfg)]; return () => u.forEach((f) => f()); }, []);
  useEffect(() => (isAdmin ? watchLogs(setLogs) : undefined), [isAdmin]);

  if (!isAdmin && !isStaff) return <div className="p-6 text-sm text-slate-300">Not allowed.</div>;
  if (openId) return <AdminDetail id={openId} actor={actor} dispute={disputes.find((d) => d.id === openId)} onBack={() => setOpenId(null)} />;

  const visible = role === 'admin' ? list : list.filter((c) => c.assignedStaff === actor.uid || (!c.assignedStaff && c.opponentUid));
  const queue = visible.filter((c) => ['disputed', 'result_submitted', 'under_review'].includes(c.status));
  const rows: Record<Tab, Challenge[]> = { queue, all: visible.filter((c) => !['completed', 'cancelled'].includes(c.status)), history: visible.filter((c) => ['completed', 'cancelled'].includes(c.status)), logs: [], settings: [] };
  const tabs: [Tab, string][] = isAdmin
    ? [['queue', `Action Queue (${queue.length})`], ['all', 'Active'], ['history', 'History'], ['logs', 'Logs'], ['settings', 'Settings']]
    : [['queue', `To Verify (${queue.length})`], ['all', 'Assigned'], ['history', 'History']];

  return (
    <div className="flex-1 flex flex-col px-4 pt-3 pb-28 space-y-3 select-none">
      <div className="flex items-center gap-2">
        <button onClick={() => navigateTo('profile')} aria-label="Back" className="p-2 -ml-2 text-slate-200"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="font-heading font-black text-lg text-slate-100">Challenge {isAdmin ? 'Admin' : 'Staff'} Panel</h1>
      </div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {tabs.map(([id, label]) => <button key={id} onClick={() => setTab(id)} className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border ${tab === id ? 'bg-emerald-400 text-slate-950 border-emerald-400' : 'text-slate-300 border-slate-700'}`}>{label}</button>)}
      </div>

      {tab === 'settings' ? <Settings actor={actor} cfg={cfg} /> : tab === 'logs' ? (
        <div className="space-y-1.5">
          {logs.length === 0 && <p className="text-center text-xs text-slate-400 py-10">No activity yet.</p>}
          {logs.map((l, i) => <div key={i} className="bg-[#08120f] border border-slate-800 rounded-xl px-3 py-2 text-[11px] text-slate-300"><b className="text-cyan-300">{l.action}</b> • {l.name} ({l.role}) {l.detail ? `• ${l.detail}` : ''}<span className="block text-slate-500">{formatTs(l.createdAt)}</span></div>)}
        </div>
      ) : (
        <div className="space-y-2">
          {rows[tab].length === 0 && <p className="text-center text-xs text-slate-400 py-10">Nothing here.</p>}
          {rows[tab].map((c) => (
            <button key={c.id} onClick={() => setOpenId(c.id)} className="w-full text-left bg-[#08120f] border border-slate-800/80 rounded-2xl p-3.5 active:scale-[0.99]">
              <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-bold text-cyan-300">{catLabel(c.category)} {c.gameMode} • {c.challengeId}</span><StatusPill s={effStatus(c)} /></div>
              <span className="block text-sm font-bold text-slate-100 mt-1 truncate">{c.creatorName} vs {c.opponentName || '—'} • <Coin />{c.entryFee}</span>
              <span className="block text-[11px] text-slate-400">{formatTs(c.updatedAt)}{c.adminRevenue != null ? ` • platform ${c.adminRevenue} Coins` : ''}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const Settings: React.FC<{ actor: Actor; cfg: CmConfig }> = ({ actor, cfg }) => {
  const { showToast } = useApp();
  const [f, setF] = useState({ minFee: String(cfg.minFee), maxFee: String(cfg.maxFee), maxDaily: String(cfg.maxDaily), maxSimultaneous: String(cfg.maxSimultaneous), commission: cfg.commission });
  const n = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
  useEffect(() => setF({ minFee: String(cfg.minFee), maxFee: String(cfg.maxFee), maxDaily: String(cfg.maxDaily), maxSimultaneous: String(cfg.maxSimultaneous), commission: cfg.commission }), [cfg]);
  const field = (k: 'minFee' | 'maxFee' | 'maxDaily' | 'maxSimultaneous', label: string) => (
    <label className="block"><span className="text-[11px] text-slate-400">{label}</span><input className={inputCls} inputMode="numeric" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value.replace(/\D/g, '') })} /></label>
  );
  return (
    <div className="bg-[#08120f] border border-slate-800 rounded-2xl p-3.5 space-y-3">
      <div className="grid grid-cols-2 gap-2">{field('minFee', 'MIN_CHALLENGE_FEE (Coins)')}{field('maxFee', 'MAX_CHALLENGE_FEE (Coins)')}{field('maxDaily', 'MAX_DAILY_CHALLENGES')}{field('maxSimultaneous', 'MAX_SIMULTANEOUS')}</div>
      <div>
        <span className="text-[11px] text-slate-400">COMMISSION_PERCENTAGE (applies to new challenges)</span>
        <div className="flex gap-2 mt-1">{[10, 15, 20].map((p) => <button key={p} onClick={() => setF({ ...f, commission: p })} className={`flex-1 py-2 rounded-xl text-xs font-bold border ${f.commission === p ? 'bg-yellow-400 text-slate-950 border-yellow-400' : 'text-slate-300 border-slate-700'}`}>{p}%</button>)}
          <input className={`${inputCls} !w-20`} inputMode="numeric" value={f.commission} onChange={(e) => setF({ ...f, commission: n(e.target.value) })} /></div>
      </div>
      <button onClick={() => saveConfig(actor, { minFee: n(f.minFee), maxFee: n(f.maxFee), maxDaily: n(f.maxDaily), maxSimultaneous: n(f.maxSimultaneous) }, f.commission).then(() => showToast('Saved', 'Challenge settings updated.')).catch((e) => showToast('Not saved', e?.message || 'Failed.'))} className="w-full bg-[#10e5a5] text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase">Save Settings</button>
    </div>
  );
};

const Proof: React.FC<{ r?: CmResult; name: string }> = ({ r, name }) => (
  <div className="bg-[#050c0a] border border-slate-800 rounded-xl p-3 text-xs text-slate-300 space-y-1">
    <b className="text-slate-100">{name}</b>
    {!r ? <p className="text-slate-500">No result submitted.</p> : (
      <>
        <p>Says: <b className={r.outcome === 'win' ? 'text-emerald-300' : 'text-red-300'}>{r.outcome === 'win' ? 'I won' : 'I lost'}</b>{r.kills != null ? ` • ${r.kills} kills` : ''}</p>
        {r.note && <p className="text-slate-400">{r.note}</p>}
        <a href={r.proofUrl} target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline inline-flex items-center gap-1 break-all"><ExternalLink className="w-3 h-3 shrink-0" />View scoreboard</a>
        {r.rejected && <p className="text-red-400">Rejected: {r.rejected}</p>}
      </>
    )}
  </div>
);

const AdminDetail: React.FC<{ id: string; actor: Actor; dispute?: CmDispute; onBack: () => void }> = ({ id, actor, dispute, onBack }) => {
  const { showToast } = useApp();
  const [c, setC] = useState<Challenge | null | undefined>(undefined);
  const [results, setResults] = useState<Record<string, CmResult>>({});
  const [ver, setVer] = useState<CmVerification | null>(null);
  const [fin, setFin] = useState<CmFinal | null>(null);
  const [msgs, setMsgs] = useState<CmMessage[]>([]);
  const [showChat, setShowChat] = useState(false);
  const [text, setText] = useState('');
  const [winner, setWinner] = useState('');
  const [note, setNote] = useState('');
  const [staffProof, setStaffProof] = useState('');
  const [staffUid, setStaffUid] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const u = [watchChallenge(id, setC), watchResults(id, setResults), watchVerification(id, setVer), watchFinal(id, setFin)]; return () => u.forEach((f) => f()); }, [id]);
  useEffect(() => (showChat ? watchChat(id, setMsgs) : undefined), [id, showChat]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);

  const run = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true);
    try { await fn(); showToast('Done', ok); setNote(''); } catch (e: any) { showToast('Not allowed', e?.message || 'Failed.'); }
    setBusy(false);
  };
  const hint = useMemo(() => {
    if (!c) return '';
    const a = results[c.creatorUid], b = c.opponentUid ? results[c.opponentUid] : undefined;
    if (a && b) return (a.outcome === 'win') !== (b.outcome === 'win') ? 'Both results agree – payout is automatic.' : 'Results CONFLICT – check both scoreboards carefully.';
    return 'Waiting for the second result.';
  }, [results, c]);

  if (c === undefined) return <div className="p-6 text-xs text-slate-400">Loading…</div>;
  if (c === null) return <div className="p-6 text-sm text-slate-300">Challenge not found. <button onClick={onBack} className="text-cyan-300 underline">Back</button></div>;
  const closed = ['completed', 'cancelled'].includes(c.status);
  const players = [{ uid: c.creatorUid, name: c.creatorName }, ...(c.opponentUid ? [{ uid: c.opponentUid, name: c.opponentName || 'Player' }] : [])];

  return (
    <div className="flex-1 flex flex-col px-4 pt-3 pb-28 space-y-3 select-none">
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label="Back" className="p-2 -ml-2 text-slate-200"><ArrowLeft className="w-5 h-5" /></button>
        <div className="min-w-0 flex-1"><span className="text-[10px] font-bold text-cyan-300 block">{catLabel(c.category)} {c.gameMode} • {c.challengeId}</span><h2 className="font-heading font-black text-base text-slate-100 truncate">{c.title}</h2></div>
        <StatusPill s={effStatus(c)} />
      </div>
      <div className="text-[11px] text-slate-400 space-y-0.5">
        <p>Pot <Coin />{c.entryFee * 2} • Platform {c.commissionPct}% • {c.map} • Ammo {c.limitedAmmo} / Guns {c.gunAttributes} / Skills {c.characterSkills}{c.customRules ? ` • ${c.customRules}` : ''}</p>
        <p>Created {formatTs(c.createdAt)} • {c.assignedStaffName ? `Reviewer: ${c.assignedStaffName}` : 'No reviewer assigned'}{c.status === 'completed' ? ` • Paid ${c.payout} Coins • Platform ${c.adminRevenue} Coins` : ''}{c.status === 'cancelled' ? ` • ${c.refunded ? 'Refunded' : 'Refund pending'}` : ''}</p>
      </div>

      {players.map((p) => <Proof key={p.uid} name={p.name} r={results[p.uid]} />)}
      <p className="text-[11px] text-yellow-300">{hint}</p>

      {dispute && (
        <div className="bg-red-500/10 border border-red-500/40 rounded-xl p-3 text-xs text-slate-200 space-y-1">
          <b className="text-red-300">Dispute ({dispute.status}) by {dispute.raisedByName}{dispute.source !== 'player' ? ` (${dispute.source})` : ''}</b>
          <p>{dispute.reason}</p>
          {dispute.proofUrl && <a href={dispute.proofUrl} target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline break-all">Proof link</a>}
          {dispute.resolution && <p className="text-emerald-300">Resolved: {dispute.resolution}</p>}
        </div>
      )}
      {ver && <div className="bg-purple-500/10 border border-purple-500/40 rounded-xl p-3 text-xs text-slate-200">Staff <b>{ver.staffName}</b> verified winner: <b>{players.find((p) => p.uid === ver.winnerUid)?.name}</b>{ver.note ? ` — ${ver.note}` : ''}</div>}
      {fin && <div className="bg-emerald-500/10 border border-emerald-400/50 rounded-xl p-3 text-xs text-emerald-200">Final: {fin.refund ? 'Refund both' : <><b>{fin.winnerName}</b> won</>} (by {fin.byRole}).</div>}

      {/* Moderator chat – live read, text only */}
      {c.opponentUid && !closed && (
        <div className="bg-[#08120f] border border-slate-800 rounded-2xl p-3 space-y-2">
          <button onClick={() => setShowChat((v) => !v)} className="w-full text-left text-[11px] font-bold text-slate-200">{showChat ? 'Hide' : 'View'} Chat (live)</button>
          {showChat && (
            <>
              <div className="h-44 overflow-y-auto space-y-1.5 pr-1">
                {msgs.length === 0 && <p className="text-[11px] text-slate-500 text-center pt-8">No messages.</p>}
                {msgs.map((m) => <div key={m.id} className="text-xs text-slate-200"><b className={m.role && m.role !== 'player' ? 'text-purple-300' : 'text-cyan-300'}>{m.name}: </b>{m.text}</div>)}
                <div ref={endRef} />
              </div>
              <div className="flex gap-2">
                <input className={inputCls} placeholder="Mediate (text only, no links)…" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
                <button disabled={!text.trim()} onClick={() => { const v = text; setText(''); run(() => sendMessage(actor, c, v), 'Sent.'); }} className="shrink-0 bg-purple-400 text-slate-950 px-3 rounded-xl" aria-label="Send"><Send className="w-4 h-4" /></button>
              </div>
            </>
          )}
        </div>
      )}

      {!closed && !fin && (
        <div className="bg-[#08120f] border border-slate-800 rounded-2xl p-3.5 space-y-2">
          <div className="grid grid-cols-2 gap-2">{players.map((p) => <button key={p.uid} onClick={() => setWinner(p.uid)} className={`py-2 rounded-xl text-xs font-bold border ${winner === p.uid ? 'bg-cyan-400 text-slate-950 border-cyan-400' : 'text-slate-300 border-slate-700'}`}>{p.name} wins</button>)}</div>
          <input className={inputCls} placeholder="Note / reason" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          {actor.role === 'staff' && <ImageInput kind="admin" className={inputCls} placeholder="Proof photo (optional) – link or Upload" value={staffProof} onChange={setStaffProof} />}
          <div className="flex gap-2">
            {!ver && c.opponentUid && <button disabled={busy || !winner} onClick={() => run(() => submitVerification(actor, c, winner, note), actor.role === 'staff' ? 'Verification sent to admin.' : 'Verified.')} className={`${btn} bg-purple-400 text-slate-950`}>{actor.role === 'staff' ? 'Send to Admin' : 'Verify'}</button>}
            <button disabled={busy || !winner} onClick={() => run(() => declareFinal(actor, c, { winnerUid: winner }, note), 'Winner declared – payout done.')} className={`${btn} bg-[#10e5a5] text-slate-950`}>Declare Winner & Pay</button>
          </div>
          <div className="flex gap-2">
            {players.map((p) => results[p.uid] && !results[p.uid].rejected && <button key={p.uid} disabled={busy} onClick={() => run(() => rejectEvidence(actor, c, p.uid, note), 'Evidence rejected.')} className={`${btn} border border-orange-500/60 text-orange-300`}>Reject {p.name}</button>)}
          </div>
          <div className="flex gap-2">
            {c.opponentUid && <button disabled={busy} onClick={() => run(() => declareFinal(actor, c, { refund: true }, note || 'Refunded by staff'), 'Both players refunded.')} className={`${btn} border border-yellow-500/60 text-yellow-300`}>Refund Both</button>}
            {actor.role === 'staff' && !dispute && c.opponentUid && <button disabled={busy || !note.trim()} onClick={() => run(() => raiseDispute(actor, c, note, staffProof, 'staff'), 'Dispute reported to admin.')} className={`${btn} border border-red-500/50 text-red-400`}>Report Dispute</button>}
            {dispute?.status === 'open' && <button disabled={busy || !note.trim()} onClick={() => run(() => resolveDispute(actor, c, note), 'Dispute marked resolved.')} className={`${btn} bg-yellow-400 text-slate-950`}>Resolve</button>}
            {actor.role === 'admin' && <button disabled={busy} onClick={() => run(() => cancelChallenge(actor, c, note || 'Cancelled by admin'), 'Cancelled and refunded.')} className={`${btn} border border-red-500/50 text-red-400`}>Cancel</button>}
          </div>
        </div>
      )}
      {fin && !closed && <button disabled={busy} onClick={() => run(async () => { const r = await settleOnServer(c.id); if (!r.ok) throw new Error(r.error || 'Server busy'); }, 'Payout retried.')} className={`${btn} bg-yellow-400 text-slate-950 flex-none w-full`}>Retry payout</button>}

      {actor.role === 'staff' && !c.assignedStaff && <button disabled={busy} onClick={() => run(() => claimChallenge(actor, c), 'Assigned to you.')} className={`${btn} bg-cyan-400 text-slate-950 flex-none w-full`}>Take this challenge</button>}
      {actor.role === 'admin' && !closed && (
        <div className="flex gap-2">
          <input className={inputCls} placeholder="Staff UID to assign" value={staffUid} onChange={(e) => setStaffUid(e.target.value)} />
          <button disabled={busy || !staffUid.trim()} onClick={() => run(() => assignStaff(actor, c, staffUid, 'Staff'), 'Staff assigned.')} className="shrink-0 bg-cyan-400 text-slate-950 font-bold px-3 rounded-xl text-xs">Assign</button>
        </div>
      )}
    </div>
  );
};
