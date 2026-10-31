import React, { useState } from 'react';
import { Gift, BellRing, Ticket, Trash2, Dices } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useDbValue } from '../../hooks/useDb';
import { PromoCode } from '../../types';
import { adminSaveDraw, adminDrawWinners, adminCancelDraw, adminSavePromo, adminDeletePromo } from '../../services/payments';
import { broadcastNotification } from '../../services/notify';
import { ref, set } from 'firebase/database';
import { db } from '../../config/firebase';
import { Card, Badge, Btn, Field, inputCls, Empty, useToast, askConfirm, askPrompt } from './ui';
import { NumInput } from '../../components/NumInput';

export const AdminLuckyDraw: React.FC = () => {
  const { luckyDraws } = useApp();
  const toast = useToast();
  const [f, setF] = useState({ title: '', pool: '5000', price: '20', winners: '5', tickets: '500', end: 'In 2 Days' });
  const [busy, setBusy] = useState<string | null>(null);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await adminSaveDraw({ title: f.title, prizePool: +f.pool, ticketPrice: +f.price, totalTickets: +f.tickets, soldTickets: 0, endTime: f.end, status: 'upcoming', winnersCount: +f.winners });
    r.ok ? (toast.show('Lucky draw launched.'), setF({ ...f, title: '' })) : toast.show(r.error || 'Error', true);
  };
  const draw = async (d: any) => {
    if (!await askConfirm(`Draw ${d.winnersCount} winner(s) for "${d.title}" and pay ₹${d.prizePerWinner} each?`)) return;
    setBusy(d.id);
    const r = await adminDrawWinners(d);
    setBusy(null);
    r.ok ? toast.show(`Winners: ${(r.winners || []).join(', ')}`) : toast.show(r.error || 'Error', true);
  };
  const cancel = async (d: any) => {
    if (!await askConfirm('Cancel this draw and refund every ticket?')) return;
    setBusy(d.id);
    const r = await adminCancelDraw(d);
    setBusy(null);
    r.ok ? toast.show(`${r.refunded} ticket(s) refunded.`) : toast.show(r.error || 'Error', true);
  };

  return (
    <div className="space-y-4">
      <form onSubmit={create} className="bg-[#091512] border border-emerald-500/40 p-4 rounded-2xl space-y-2.5">
        <h3 className="text-[11px] font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5"><Gift className="w-4 h-4 text-emerald-400" /> New lucky draw</h3>
        <Field label="Title"><input required className={inputCls} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Royal Pass + 5000 Diamonds" /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Prize pool ₹"><NumInput  className={inputCls} value={f.pool} onChange={(e) => setF({ ...f, pool: e.target.value })} /></Field>
          <Field label="Ticket ₹"><NumInput  className={inputCls} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
          <Field label="Winners"><NumInput  className={inputCls} value={f.winners} onChange={(e) => setF({ ...f, winners: e.target.value })} /></Field>
          <Field label="Total tickets"><NumInput  className={inputCls} value={f.tickets} onChange={(e) => setF({ ...f, tickets: e.target.value })} /></Field>
        </div>
        <Field label="Ends (text shown to players)"><input className={inputCls} value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
        <p className="text-[10px] text-slate-500">Each winner gets ₹{Math.floor((+f.pool || 0) / Math.max(1, +f.winners || 1))}, paid to the Winnings wallet.</p>
        <Btn type="submit" full>Launch draw</Btn>
      </form>
      {luckyDraws.length === 0 ? <Empty text="No lucky draws yet." /> : luckyDraws.map((d) => (
        <Card key={d.id} className="space-y-2">
          <div className="flex justify-between items-start"><div><h4 className="font-bold text-sm text-slate-100">{d.title}</h4><p className="text-[11px] font-mono text-emerald-400">Pool ₹{d.prizePool} • ₹{d.ticketPrice}/ticket • {d.soldTickets}/{d.totalTickets} sold</p></div><Badge color={d.status === 'upcoming' ? 'cyan' : 'purple'}>{d.status === 'upcoming' ? `${d.winnersCount} winners` : d.endTime}</Badge></div>
          {d.status === 'upcoming' && (
            <div className="grid grid-cols-2 gap-2">
              <Btn small disabled={busy === d.id} onClick={() => draw(d)}><Dices className="w-3.5 h-3.5" /> Draw & pay</Btn>
              <Btn small tone="danger" disabled={busy === d.id} onClick={() => cancel(d)}>Cancel & refund</Btn>
            </div>
          )}
          {d.status === 'resulted' && d.winnersList && d.winnersList.length > 0 && <p className="text-[11px] text-slate-400">Winners: {d.winnersList.join(', ')}</p>}
        </Card>
      ))}
      {toast.node}
    </div>
  );
};

export const AdminPromos: React.FC = () => {
  const { data } = useDbValue<Record<string, PromoCode>>('promoCodes');
  const toast = useToast();
  const [f, setF] = useState({ code: '', kind: 'promo' as NonNullable<PromoCode['kind']>, type: 'bonus' as PromoCode['type'], amount: '50', maxUses: '100' });
  const [inv, setInv] = useState('');
  const list = Object.values(data || {});

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await adminSavePromo({ code: f.code, kind: f.kind, type: f.type, amount: +f.amount, maxUses: +f.maxUses, active: true });
    r.ok ? (toast.show(`Code ${f.code.toUpperCase()} saved.`), setF({ ...f, code: '' })) : toast.show(r.error || 'Error', true);
  };
  const saveInvite = async () => {
    const c = inv.trim().toUpperCase();
    if (!/^[A-Z0-9]{3,20}$/.test(c)) return toast.show('Invite code: 3-20 letters/digits.', true);
    try { await set(ref(db, `inviteCodes/${c}`), 'admin'); toast.show(`Invite code ${c} created.`); setInv(''); } catch (e: any) { toast.show(e?.message, true); }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={save} className="bg-[#091512] border border-emerald-500/40 p-4 rounded-2xl space-y-2.5">
        <h3 className="text-[11px] font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5"><Ticket className="w-4 h-4 text-emerald-400" /> {f.kind === 'gift' ? 'Gift code' : 'Promo code'}</h3>
        <div className="grid grid-cols-2 gap-2 bg-[#050c0a] border border-slate-800 rounded-xl p-1">
          {(['promo', 'gift'] as const).map((k) => (
            <button type="button" key={k} onClick={() => setF({ ...f, kind: k, maxUses: k === 'gift' && f.maxUses === '100' ? '1' : k === 'promo' && f.maxUses === '1' ? '100' : f.maxUses })} className={`py-2 rounded-lg text-[11px] font-bold uppercase ${f.kind === k ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-300' : 'text-slate-400'}`}>{k === 'promo' ? '🏷️ Promo code' : '🎁 Gift code'}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Code"><input required className={`${inputCls} uppercase font-mono`} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="SAHENSHA50" /></Field>
          <Field label="Reward goes to"><select className={inputCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as PromoCode['type'] })}><option value="bonus">Bonus wallet</option><option value="cash">Deposit wallet (cash)</option></select></Field>
          <Field label="Amount"><NumInput  className={inputCls} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Max uses (0 = ∞)"><NumInput  className={inputCls} value={f.maxUses} onChange={(e) => setF({ ...f, maxUses: e.target.value })} /></Field>
        </div>
        <Btn type="submit" full>Save {f.kind === 'gift' ? 'gift' : 'promo'} code</Btn>
        <p className="text-[10px] text-slate-500">Each player can use a code once. Codes live in the database – nothing is hard-coded in the app any more.</p>
      </form>
      {list.length === 0 ? <Empty text="No promo codes yet." /> : list.map((p) => (
        <div key={p.code} className="flex items-center justify-between bg-[#08120f] border border-slate-800 rounded-xl px-3 py-2">
          <div><span className="font-mono font-bold text-sm text-emerald-300">{p.code}</span><span className="ml-2 text-[9px] font-bold uppercase text-cyan-300 border border-cyan-500/40 rounded px-1.5 py-0.5">{p.kind === 'gift' ? 'Gift' : 'Promo'}</span><span className="text-[11px] text-slate-400 block">₹{p.amount} {p.type === 'cash' ? '→ Deposit' : '→ Bonus'} • used {p.used}/{p.maxUses || '∞'}</span></div>
          <div className="flex gap-1.5">
            <Btn small tone="ghost" onClick={() => adminSavePromo({ ...p, active: !p.active })}>{p.active ? 'Pause' : 'Resume'}</Btn>
            <Btn small tone="danger" onClick={() => adminDeletePromo(p.code)}><Trash2 className="w-3.5 h-3.5" /></Btn>
          </div>
        </div>
      ))}
      <Card className="space-y-2">
        <h4 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Custom invite code (e.g. for creators)</h4>
        <div className="flex gap-2"><input className={`${inputCls} uppercase font-mono`} value={inv} onChange={(e) => setInv(e.target.value)} placeholder="AXPY" /><Btn small onClick={saveInvite}>Create</Btn></div>
      </Card>
      {toast.node}
    </div>
  );
};

export const AdminBroadcast: React.FC = () => {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [msg, setMsg] = useState('');
  const [type, setType] = useState<'system' | 'match' | 'reward'>('system');
  const [busy, setBusy] = useState(false);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { await broadcastNotification(title, msg, type); toast.show('Broadcast sent to all players.'); setTitle(''); setMsg(''); } catch (err: any) { toast.show(err?.message || 'Failed', true); }
    setBusy(false);
  };
  return (
    <form onSubmit={send} className="bg-[#091512] border border-emerald-500/40 p-4 rounded-2xl space-y-3">
      <h3 className="text-[11px] font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5"><BellRing className="w-4 h-4 text-emerald-400" /> Broadcast to all players</h3>
      <p className="text-[10px] text-amber-300/80">Never put Room ID / Password here – everyone would see it. Use the match's “Release room” button instead.</p>
      <Field label="Title"><input required className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Mega tournament tonight 9 PM!" /></Field>
      <Field label="Message"><textarea required rows={3} className={inputCls} value={msg} onChange={(e) => setMsg(e.target.value)} /></Field>
      <div className="grid grid-cols-3 gap-2">{(['system', 'match', 'reward'] as const).map((t) => (
        <button type="button" key={t} onClick={() => setType(t)} className={`py-2 rounded-xl border text-[11px] font-bold uppercase ${type === t ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300' : 'bg-[#050c0a] border-slate-800 text-slate-400'}`}>{t}</button>
      ))}</div>
      <Btn type="submit" full disabled={busy}>Send broadcast</Btn>
      {toast.node}
    </form>
  );
};
