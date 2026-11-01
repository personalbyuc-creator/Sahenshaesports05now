import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatTs } from '../../utils/format';
import {
  Actor, Challenge, CmDispute, CmFinal, CmResult, CmVerification, assignStaff, cancelChallenge, catLabel, claimChallenge,
  declareFinal, raiseDispute, rejectEvidence, resolveDispute, submitVerification, watchChallenges, watchDisputes, watchFinal,
  watchLogs, watchResults, watchVerification,
} from '../../services/challenge';
import { StatusPill } from './ChallengeModeView';

type Tab = 'all' | 'pending' | 'disputes' | 'history' | 'logs';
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
  const [tab, setTab] = useState<Tab>('pending');
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => { const u = [watchChallenges(setList), watchDisputes(setDisputes)]; return () => u.forEach((f) => f()); }, []);
  useEffect(() => (isAdmin ? watchLogs(setLogs) : undefined), [isAdmin]);

  if (!isAdmin && !isStaff) return <div className="p-6 text-sm text-slate-300">Not allowed.</div>;
  if (openId) return <AdminDetail id={openId} actor={actor} challenge={list.find((c) => c.id === openId)} dispute={disputes.find((d) => d.id === openId)} onBack={() => setOpenId(null)} />;

  const visible = role === 'admin' ? list : list.filter((c) => c.assignedStaff === actor.uid || (!c.assignedStaff && c.opponentUid));
  const pending = visible.filter((c) => ['result_submitted', 'under_review'].includes(c.status));
  const rows: Record<Tab, Challenge[]> = {
    all: visible,
    pending,
    disputes: visible.filter((c) => c.status === 'disputed'),
    history: visible.filter((c) => ['completed', 'cancelled'].includes(c.status)),
    logs: [],
  };
  const tabs: [Tab, string][] = isAdmin
    ? [['pending', `Pending (${pending.length})`], ['disputes', 'Disputes'], ['all', 'All'], ['history', 'History'], ['logs', 'Logs']]
    : [['pending', `To Verify (${pending.length})`], ['all', 'Assigned'], ['disputes', 'Disputes'], ['history', 'History']];

  return (
    <div className="flex-1 flex flex-col px-4 pt-3 pb-28 space-y-3 select-none">
      <div className="flex items-center gap-2">
        <button onClick={() => navigateTo('profile')} aria-label="Back" className="p-2 -ml-2 text-slate-200"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="font-heading font-black text-lg text-slate-100">Challenge {isAdmin ? 'Admin' : 'Staff'} Panel</h1>
      </div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {tabs.map(([id, label]) => <button key={id} onClick={() => setTab(id)} className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border ${tab === id ? 'bg-emerald-400 text-slate-950 border-emerald-400' : 'text-slate-300 border-slate-700'}`}>{label}</button>)}
      </div>

      {tab === 'logs' ? (
        <div className="space-y-1.5">
          {logs.length === 0 && <p className="text-center text-xs text-slate-400 py-10">No activity yet.</p>}
          {logs.map((l, i) => (
            <div key={i} className="bg-[#08120f] border border-slate-800 rounded-xl px-3 py-2 text-[11px] text-slate-300">
              <b className="text-cyan-300">{l.action}</b> • {l.name} ({l.role}) {l.detail ? `• ${l.detail}` : ''}<span className="block text-slate-500">{formatTs(l.createdAt)}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {rows[tab].length === 0 && <p className="text-center text-xs text-slate-400 py-10">Nothing here.</p>}
          {rows[tab].map((c) => (
            <button key={c.id} onClick={() => setOpenId(c.id)} className="w-full text-left bg-[#08120f] border border-slate-800/80 rounded-2xl p-3.5 active:scale-[0.99]">
              <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-bold text-cyan-300">{catLabel(c.category)} • {c.challengeId}</span><StatusPill s={c.status} /></div>
              <span className="block text-sm font-bold text-slate-100 mt-1 truncate">{c.title}</span>
              <span className="block text-[11px] text-slate-400">{c.creatorName} vs {c.opponentName || '—'} • {formatTs(c.updatedAt)}</span>
            </button>
          ))}
        </div>
      )}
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
        <a href={r.proofUrl} target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline inline-flex items-center gap-1 break-all"><ExternalLink className="w-3 h-3 shrink-0" />View evidence</a>
        {r.rejected && <p className="text-red-400">Rejected: {r.rejected}</p>}
      </>
    )}
  </div>
);

const AdminDetail: React.FC<{ id: string; actor: Actor; challenge?: Challenge; dispute?: CmDispute; onBack: () => void }> = ({ id, actor, challenge: c, dispute, onBack }) => {
  const { showToast } = useApp();
  const [results, setResults] = useState<Record<string, CmResult>>({});
  const [ver, setVer] = useState<CmVerification | null>(null);
  const [fin, setFin] = useState<CmFinal | null>(null);
  const [winner, setWinner] = useState('');
  const [note, setNote] = useState('');
  const [staffUid, setStaffUid] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { const u = [watchResults(id, setResults), watchVerification(id, setVer), watchFinal(id, setFin)]; return () => u.forEach((f) => f()); }, [id]);

  const run = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true);
    try { await fn(); showToast('Done', ok); setNote(''); } catch (e: any) { showToast('Not allowed', e?.message || 'Failed.'); }
    setBusy(false);
  };
  const suggestion = useMemo(() => {
    if (!c) return '';
    const a = results[c.creatorUid], b = c.opponentUid ? results[c.opponentUid] : undefined;
    if (a && b) return (a.outcome === 'win') !== (b.outcome === 'win') ? 'Both results agree.' : 'Results CONFLICT – check evidence carefully.';
    return 'Waiting for the second result.';
  }, [results, c]);

  if (!c) return <div className="p-6 text-sm text-slate-300">Challenge not found. <button onClick={onBack} className="text-cyan-300 underline">Back</button></div>;
  const closed = ['completed', 'cancelled'].includes(c.status);
  const players = [{ uid: c.creatorUid, name: c.creatorName }, ...(c.opponentUid ? [{ uid: c.opponentUid, name: c.opponentName || 'Player' }] : [])];

  return (
    <div className="flex-1 flex flex-col px-4 pt-3 pb-28 space-y-3 select-none">
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label="Back" className="p-2 -ml-2 text-slate-200"><ArrowLeft className="w-5 h-5" /></button>
        <div className="min-w-0 flex-1"><span className="text-[10px] font-bold text-cyan-300 block">{catLabel(c.category)} • {c.challengeId}</span><h2 className="font-heading font-black text-base text-slate-100 truncate">{c.title}</h2></div>
        <StatusPill s={c.status} />
      </div>
      <p className="text-[11px] text-slate-400">Created {formatTs(c.createdAt)} • {c.assignedStaffName ? `Reviewer: ${c.assignedStaffName}` : 'No reviewer assigned'}</p>

      {players.map((p) => <Proof key={p.uid} name={p.name} r={results[p.uid]} />)}
      <p className="text-[11px] text-yellow-300">{suggestion}</p>

      {dispute && (
        <div className="bg-red-500/10 border border-red-500/40 rounded-xl p-3 text-xs text-slate-200 space-y-1">
          <b className="text-red-300">Dispute ({dispute.status}) by {dispute.raisedByName}{dispute.source === 'staff' ? ' (staff)' : ''}</b>
          <p>{dispute.reason}</p>
          {dispute.proofUrl && <a href={dispute.proofUrl} target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline break-all">Proof link</a>}
          {dispute.resolution && <p className="text-emerald-300">Resolved: {dispute.resolution}</p>}
        </div>
      )}
      {ver && <div className="bg-purple-500/10 border border-purple-500/40 rounded-xl p-3 text-xs text-slate-200">Staff <b>{ver.staffName}</b> verified winner: <b>{players.find((p) => p.uid === ver.winnerUid)?.name}</b>{ver.note ? ` — ${ver.note}` : ''}</div>}
      {fin && <div className="bg-emerald-500/10 border border-emerald-400/50 rounded-xl p-3 text-xs text-emerald-200">Final: <b>{fin.winnerName}</b> won (declared by {fin.byRole}).</div>}

      {!closed && !fin && (
        <div className="bg-[#08120f] border border-slate-800 rounded-2xl p-3.5 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {players.map((p) => <button key={p.uid} onClick={() => setWinner(p.uid)} className={`py-2 rounded-xl text-xs font-bold border ${winner === p.uid ? 'bg-cyan-400 text-slate-950 border-cyan-400' : 'text-slate-300 border-slate-700'}`}>{p.name} wins</button>)}
          </div>
          <input className={inputCls} placeholder="Note / reason" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex gap-2">
            {actor.role !== 'player' && !ver && <button disabled={busy || !winner} onClick={() => run(() => submitVerification(actor, c, winner, note), actor.role === 'staff' ? 'Verification sent to admin.' : 'Verified.')} className={`${btn} bg-purple-400 text-slate-950`}>{actor.role === 'staff' ? 'Submit to Admin' : 'Verify'}</button>}
            {actor.role === 'admin' && <button disabled={busy || !winner} onClick={() => run(() => declareFinal(actor, c, winner, note), 'Final result declared.')} className={`${btn} bg-[#10e5a5] text-slate-950`}>Declare Final</button>}
          </div>
          <div className="flex gap-2">
            {players.map((p) => results[p.uid] && !results[p.uid].rejected && <button key={p.uid} disabled={busy} onClick={() => run(() => rejectEvidence(actor, c, p.uid, note), 'Evidence rejected.')} className={`${btn} border border-orange-500/60 text-orange-300`}>Reject {p.name}</button>)}
          </div>
          <div className="flex gap-2">
            {actor.role === 'staff' && !dispute && <button disabled={busy || !note.trim()} onClick={() => run(() => raiseDispute(actor, c, note, '', 'staff'), 'Dispute reported to admin.')} className={`${btn} border border-red-500/50 text-red-400`}>Report Dispute</button>}
            {actor.role === 'admin' && dispute?.status === 'open' && <button disabled={busy || !note.trim()} onClick={() => run(() => resolveDispute(actor, c, note), 'Dispute resolved.')} className={`${btn} bg-yellow-400 text-slate-950`}>Resolve Dispute</button>}
            {actor.role === 'admin' && <button disabled={busy} onClick={() => run(() => cancelChallenge(actor, c, note), 'Challenge cancelled.')} className={`${btn} border border-red-500/50 text-red-400`}>Cancel</button>}
          </div>
        </div>
      )}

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
