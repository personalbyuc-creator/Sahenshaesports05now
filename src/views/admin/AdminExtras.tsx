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

type PromoForm = {
  kind: 'promo' | 'gift';
  /** set while editing an existing code (codes are never typed by hand – new ones are generated) */
  editing: string | null;
  // promo (%) code
  percent: string;
  mode: 'discount' | 'extra';
  applyOn: 'deposit' | 'withdrawal' | 'both';
  maxBenefit: string;
  minAmount: string;
  perUserLimit: string;
  // gift code
  type: PromoCode['type'];
  amount: string;
  count: string;
  // both
  maxUses: string;
  expires: string; // yyyy-mm-dd, empty = never
};

const PROMO_DEFAULTS: PromoForm = {
  kind: 'promo', editing: null,
  percent: '10', mode: 'discount', applyOn: 'deposit', maxBenefit: '0', minAmount: '0', perUserLimit: '1',
  type: 'bonus', amount: '50', count: '1',
  maxUses: '100', expires: '',
};

const dateToMs = (d: string) => (d ? new Date(`${d}T23:59:59+05:30`).getTime() : 0);
const msToDate = (ms?: number) => (ms && ms > 0 ? new Date(ms + 5.5 * 3600 * 1000).toISOString().slice(0, 10) : '');

export const AdminPromos: React.FC = () => {
  const { data } = useDbValue<Record<string, PromoCode>>('promoCodes');
  const toast = useToast();
  const [f, setF] = useState<PromoForm>(PROMO_DEFAULTS);
  const [made, setMade] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [inv, setInv] = useState('');
  const list = Object.values(data || {});
  const isPromoRec = (p: PromoCode) => p.kind !== 'gift' && (p.percent || 0) > 0;

  const switchKind = (k: 'promo' | 'gift') => setF({ ...PROMO_DEFAULTS, kind: k, maxUses: k === 'gift' ? '1' : '100' });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const common = { kind: f.kind, maxUses: +f.maxUses || 0, active: true, expiresAt: dateToMs(f.expires) };
    const input = f.kind === 'promo'
      ? { ...common, type: 'bonus' as const, amount: 0, percent: +f.percent, mode: f.mode, applyOn: f.applyOn, maxBenefit: +f.maxBenefit || 0, minAmount: +f.minAmount || 0, perUserLimit: +f.perUserLimit || 1 }
      : { ...common, type: f.type, amount: +f.amount };
    const times = f.kind === 'gift' && !f.editing ? Math.max(1, Math.min(50, Math.floor(+f.count || 1))) : 1;
    const created: string[] = [];
    let err = '';
    for (let i = 0; i < times; i++) {
      // no code given → the app generates a fresh random one; editing keeps the same code
      const r = await adminSavePromo({ ...input, code: f.editing || undefined, active: f.editing ? (data?.[f.editing]?.active ?? true) : true });
      if (!r.ok) { err = r.error || 'Error'; break; }
      created.push(r.code as string);
    }
    setBusy(false);
    if (err) return toast.show(err, true);
    toast.show(f.editing ? `Code ${f.editing} updated.` : `${created.length} code${created.length > 1 ? 's' : ''} created.`);
    setMade(f.editing ? [] : created);
    setF({ ...PROMO_DEFAULTS, kind: f.kind, maxUses: f.kind === 'gift' ? '1' : '100' });
  };

  const edit = (p: PromoCode) => {
    const promo = isPromoRec(p);
    setMade([]);
    setF({
      ...PROMO_DEFAULTS,
      kind: promo ? 'promo' : 'gift',
      editing: p.code,
      percent: String(p.percent ?? 10),
      mode: p.mode === 'extra' ? 'extra' : 'discount',
      applyOn: p.applyOn || 'deposit',
      maxBenefit: String(p.maxBenefit ?? 0),
      minAmount: String(p.minAmount ?? 0),
      perUserLimit: String(p.perUserLimit ?? 1),
      type: p.type === 'cash' ? 'cash' : 'bonus',
      amount: String(p.amount ?? 0),
      maxUses: String(p.maxUses ?? 0),
      expires: msToDate(p.expiresAt),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const copy = async (c: string) => {
    try { await navigator.clipboard.writeText(c); toast.show(`${c} copied.`); } catch { toast.show(c); }
  };

  const saveInvite = async () => {
    const c = inv.trim().toUpperCase();
    if (!/^[A-Z0-9]{3,20}$/.test(c)) return toast.show('Invite code: 3-20 letters/digits.', true);
    try { await set(ref(db, `inviteCodes/${c}`), 'admin'); toast.show(`Invite code ${c} created.`); setInv(''); } catch (e: any) { toast.show(e?.message, true); }
  };

  const describe = (p: PromoCode) => {
    if (!isPromoRec(p)) return `₹${p.amount} ${p.type === 'cash' ? '→ Deposit' : '→ Bonus'}`;
    const where = p.applyOn === 'both' ? 'Deposit + Withdraw' : p.applyOn === 'withdrawal' ? 'Withdraw' : 'Deposit';
    const what = p.mode === 'extra' ? 'extra' : p.applyOn === 'withdrawal' ? 'off tax' : 'discount';
    return `${p.percent}% ${what} • ${where}${p.maxBenefit ? ` • max ₹${p.maxBenefit}` : ''}`;
  };

  return (
    <div className="space-y-4">
      <form onSubmit={save} className="bg-[#091512] border border-emerald-500/40 p-4 rounded-2xl space-y-2.5">
        <h3 className="text-[11px] font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5"><Ticket className="w-4 h-4 text-emerald-400" /> {f.editing ? `Edit ${f.editing}` : f.kind === 'gift' ? 'New gift code' : 'New promo code'}</h3>
        {!f.editing && (
          <div className="grid grid-cols-2 gap-2 bg-[#050c0a] border border-slate-800 rounded-xl p-1">
            {(['promo', 'gift'] as const).map((k) => (
              <button type="button" key={k} onClick={() => switchKind(k)} className={`py-2 rounded-lg text-[11px] font-bold uppercase ${f.kind === k ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-300' : 'text-slate-400'}`}>{k === 'promo' ? '🏷️ Promo % (Deposit/Withdraw)' : '🎁 Gift (Redeem)'}</button>
            ))}
          </div>
        )}

        {f.kind === 'promo' ? (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Percent %"><NumInput className={inputCls} value={f.percent} onChange={(e) => setF({ ...f, percent: e.target.value })} /></Field>
            <Field label="Works on"><select className={inputCls} value={f.applyOn} onChange={(e) => setF({ ...f, applyOn: e.target.value as PromoForm['applyOn'] })}><option value="deposit">Deposit</option><option value="withdrawal">Withdrawal</option><option value="both">Deposit + Withdrawal</option></select></Field>
            <Field label="Benefit type"><select className={inputCls} value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as PromoForm['mode'] })}><option value="discount">Discount (pay less)</option><option value="extra">Extra (get more)</option></select></Field>
            <Field label="Max benefit ₹ (0 = no limit)"><NumInput className={inputCls} value={f.maxBenefit} onChange={(e) => setF({ ...f, maxBenefit: e.target.value })} /></Field>
            <Field label="Min amount ₹ (0 = any)"><NumInput className={inputCls} value={f.minAmount} onChange={(e) => setF({ ...f, minAmount: e.target.value })} /></Field>
            <Field label="Uses per player"><NumInput className={inputCls} value={f.perUserLimit} onChange={(e) => setF({ ...f, perUserLimit: e.target.value })} /></Field>
            <Field label="Total uses (0 = ∞)"><NumInput className={inputCls} value={f.maxUses} onChange={(e) => setF({ ...f, maxUses: e.target.value })} /></Field>
            <Field label="Valid until (empty = always)"><input type="date" className={inputCls} value={f.expires} onChange={(e) => setF({ ...f, expires: e.target.value })} /></Field>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Reward goes to"><select className={inputCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as PromoCode['type'] })}><option value="bonus">Bonus wallet</option><option value="cash">Deposit wallet (cash)</option></select></Field>
            <Field label="Reward ₹"><NumInput className={inputCls} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
            <Field label="Total uses (0 = ∞)"><NumInput className={inputCls} value={f.maxUses} onChange={(e) => setF({ ...f, maxUses: e.target.value })} /></Field>
            <Field label="Valid until (empty = always)"><input type="date" className={inputCls} value={f.expires} onChange={(e) => setF({ ...f, expires: e.target.value })} /></Field>
            {!f.editing && <Field label="How many codes (1-50)"><NumInput className={inputCls} value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })} /></Field>}
          </div>
        )}

        <div className="flex gap-2">
          <Btn type="submit" full disabled={busy}>{busy ? 'Saving…' : f.editing ? 'Save changes' : f.kind === 'gift' ? '🎲 Generate gift code(s)' : '🎲 Generate promo code'}</Btn>
          {f.editing && <Btn type="button" tone="ghost" onClick={() => setF({ ...PROMO_DEFAULTS, kind: f.kind })}>Cancel</Btn>}
        </div>
        <p className="text-[10px] text-slate-500">
          {f.kind === 'promo'
            ? 'Code is generated automatically. Player types it in Deposit / Withdraw – NOT in Redeem. Discount: player pays less on deposit but gets the full amount (on withdrawal: % off the instant tax). Extra: player gets % more.'
            : 'Code is generated automatically. Player types it in Wallet → Redeem Gift Code and gets the normal bonus. It does not work in Deposit / Withdraw.'}
        </p>
      </form>

      {made.length > 0 && (
        <Card className="space-y-1.5">
          <h4 className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider">New code{made.length > 1 ? 's' : ''} – tap to copy</h4>
          <div className="flex flex-wrap gap-2">
            {made.map((c) => (
              <button key={c} type="button" onClick={() => copy(c)} className="font-mono font-bold text-sm text-emerald-200 bg-emerald-500/10 border border-emerald-400/50 rounded-lg px-2.5 py-1.5">{c}</button>
            ))}
          </div>
        </Card>
      )}

      {list.length === 0 ? <Empty text="No codes yet." /> : list.map((p) => (
        <div key={p.code} className="flex items-center justify-between gap-2 bg-[#08120f] border border-slate-800 rounded-xl px-3 py-2">
          <div className="min-w-0">
            <button type="button" onClick={() => copy(p.code)} className="font-mono font-bold text-sm text-emerald-300">{p.code}</button>
            <span className="ml-2 text-[9px] font-bold uppercase text-cyan-300 border border-cyan-500/40 rounded px-1.5 py-0.5">{isPromoRec(p) ? 'Promo %' : 'Gift'}</span>
            <span className="text-[11px] text-slate-400 block">{describe(p)} • used {p.used || 0}/{p.maxUses || '∞'}{p.expiresAt ? ` • till ${msToDate(p.expiresAt)}` : ''}</span>
          </div>
          <div className="flex gap-1.5 shrink-0">
            <Btn small tone="ghost" onClick={() => edit(p)}>Edit</Btn>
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
