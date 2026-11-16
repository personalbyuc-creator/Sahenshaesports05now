import React, { useState } from 'react';
import { Key, Gavel, Ban } from 'lucide-react';
import { useChallenge } from '../../context/ChallengeContext';
import { Card, Badge, Btn, Field, inputCls, Empty, Modal, useToast, askConfirm, askPrompt, SearchBox, matchesQuery } from './ui';
import { Coin } from '../../components/Coin';

export const AdminChallenges: React.FC = () => {
  const { challenges, adminSetRoomCredentials, adminResolveDispute, adminCancelChallenge, adminCommissionPercent, setAdminCommissionPercent } = useChallenge();
  const toast = useToast();
  const [roomFor, setRoomFor] = useState<string | null>(null);
  const [rid, setRid] = useState('');
  const [rpw, setRpw] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const hit = (c: any) => matchesQuery(q, c.id, c.title, c.category, c.challenger?.displayName, c.challenger?.freeFireUid, c.opponent?.displayName, c.opponent?.freeFireUid, c.status);

  const needRoom = challenges.filter(hit).filter((c) => c.status === 'ACCEPTED' || (c.status === 'ONGOING' && !c.roomId));
  const live = challenges.filter(hit).filter((c) => c.status === 'ONGOING' && c.roomId);
  const disputes = challenges.filter(hit).filter((c) => c.status === 'DISPUTED');
  const open = challenges.filter(hit).filter((c) => c.status === 'OPEN' || c.status === 'PENDING');

  const act = async (id: string, fn: () => Promise<{ success: boolean; message: string }>) => {
    setBusy(id);
    const r = await fn();
    setBusy(null);
    toast.show(r.message, !r.success);
  };

  return (
    <div className="space-y-4">
      <Card tone="warn" className="space-y-2">
        <div className="flex justify-between items-center">
          <div>
            <h4 className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">Challenge commission</h4>
            <p className="text-[10px] text-slate-400">Cut kept from the combined stake; winner gets the rest.</p>
          </div>
          <span className="text-lg font-black font-mono text-yellow-400">{adminCommissionPercent}%</span>
        </div>
        <input type="range" min="10" max="35" value={adminCommissionPercent} onChange={(e) => setAdminCommissionPercent(parseInt(e.target.value))} className="w-full accent-[#10e5a5]" />
      </Card>

      <SearchBox value={q} onChange={setQ} placeholder="Search challenge, player name or UID…" />

      <p className="text-[10px] text-slate-500">Payouts and refunds for finished challenges run automatically while this panel is open, exactly once per challenge.</p>

      <section className="space-y-2">
        <h4 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Need room ({needRoom.length})</h4>
        {needRoom.length === 0 ? <Empty text="No challenge is waiting for a room." /> : needRoom.map((c) => (
          <Card key={c.id} className="space-y-2">
            <div className="flex justify-between"><div><span className="text-[10px] font-mono text-cyan-400">{c.id} • {c.category}</span><h5 className="font-bold text-sm text-slate-100">{c.title}</h5>
              <p className="text-[11px] text-slate-400">{c.challenger.displayName} ({c.challenger.freeFireUid}) vs {c.opponent?.displayName} ({c.opponent?.freeFireUid})</p></div><Badge color="cyan">{c.status}</Badge></div>
            <Btn small full onClick={() => { setRoomFor(c.id); setRid(''); setRpw(''); }}><Key className="w-3.5 h-3.5" /> Set room ID & password</Btn>
          </Card>
        ))}
      </section>

      <section className="space-y-2">
        <h4 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Disputes ({disputes.length})</h4>
        {disputes.length === 0 ? <Empty text="No disputes." /> : disputes.map((c) => (
          <Card key={c.id} tone="warn" className="space-y-2">
            <div className="flex justify-between"><div><span className="text-[10px] font-mono text-amber-400">{c.id}</span><h5 className="font-bold text-sm text-slate-100">{c.title}</h5><p className="text-[11px] text-slate-400">Prize <Coin />{c.prizePool} • stake <Coin />{c.entryFee} each</p></div><Badge color="amber">Disputed</Badge></div>
            {[['Challenger', c.challenger.displayName, c.challengerResult], ['Opponent', c.opponent?.displayName, c.opponentResult]].map(([l, n, r]: any) => r && (
              <div key={l} className="bg-[#050c0a] border border-slate-800 rounded-xl p-2 text-[11px]"><b className="text-emerald-400">{l} ({n})</b>: claims <b>{r.claimedWinner}</b> • {r.scoreChallenger}-{r.scoreOpponent}{r.proofNote && <i className="text-slate-400 block">“{r.proofNote}”</i>}{r.screenshotUrl && <a className="text-cyan-400 underline block truncate" href={r.screenshotUrl} target="_blank" rel="noreferrer">proof</a>}</div>
            ))}
            <div className="grid grid-cols-2 gap-2">
              <Btn small disabled={busy === c.id} onClick={() => act(c.id, () => adminResolveDispute(c.id, 'challenger_won', 'Verified by Admin'))}>Award challenger</Btn>
              <Btn small tone="cyan" disabled={busy === c.id} onClick={() => act(c.id, () => adminResolveDispute(c.id, 'opponent_won', 'Verified by Admin'))}>Award opponent</Btn>
              <Btn small tone="ghost" className="col-span-2" disabled={busy === c.id} onClick={() => act(c.id, () => adminResolveDispute(c.id, 'refund_both', 'Refunded both players'))}><Gavel className="w-3.5 h-3.5" /> Refund both (<Coin />{c.entryFee} each, exact wallets)</Btn>
            </div>
          </Card>
        ))}
      </section>

      <section className="space-y-2">
        <h4 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Live / open ({live.length + open.length})</h4>
        {[...live, ...open].map((c) => (
          <Card key={c.id} className="space-y-1.5">
            <div className="flex justify-between items-start"><div className="min-w-0"><span className="text-[10px] font-mono text-slate-500">{c.id}</span><h5 className="font-bold text-sm text-slate-100 truncate">{c.title}</h5>
              {c.roomId && <p className="text-[11px] font-mono text-emerald-400">Room {c.roomId} / {c.roomPassword}</p>}</div><Badge color={c.status === 'ONGOING' ? 'green' : 'slate'}>{c.status}</Badge></div>
            <Btn small tone="danger" full disabled={busy === c.id} onClick={async () => { const r = await askPrompt('Cancel this challenge and refund stakes. Reason?', 'Cancelled by admin'); if (r !== null) act(c.id, () => adminCancelChallenge(c.id, r)); }}><Ban className="w-3.5 h-3.5" /> Cancel & refund</Btn>
          </Card>
        ))}
      </section>

      {roomFor && (
        <Modal title={`Room for ${roomFor}`} onClose={() => setRoomFor(null)}>
          <Field label="Room ID"><input className={`${inputCls} font-mono`} value={rid} onChange={(e) => setRid(e.target.value)} /></Field>
          <Field label="Password"><input className={`${inputCls} font-mono`} value={rpw} onChange={(e) => setRpw(e.target.value)} /></Field>
          <Btn full disabled={!rid || !rpw} onClick={async () => { const r = await adminSetRoomCredentials(roomFor, rid, rpw); toast.show(r.message, !r.success); if (r.success) setRoomFor(null); }}>Release to the 2 players</Btn>
        </Modal>
      )}
      {toast.node}
    </div>
  );
};
