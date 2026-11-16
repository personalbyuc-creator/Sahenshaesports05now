import React, { useEffect, useRef, useState } from 'react';
import { Gift, BellRing, Ticket, Trash2, Dices, Pencil, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useDbValue } from '../../hooks/useDb';
import { PromoCode } from '../../types';
import { adminSaveDraw, adminUpdateDraw, adminDrawWinners, adminCancelDraw, adminDeleteDraw, adminSavePromo, adminDeletePromo } from '../../services/payments';
import { broadcastNotification } from '../../services/notify';
import { ref, set } from 'firebase/database';
import { db } from '../../config/firebase';
import { Card, Badge, Btn, Field, inputCls, Empty, Modal, useToast, askConfirm, askPrompt, SearchBox, matchesQuery } from './ui';
import { toLocalInput, fromLocalInput, scheduleLabel, num } from '../../utils/format';
import { NumInput } from '../../components/NumInput';
import { Coin } from '../../components/Coin';

/* ---------------- participants: kisne join kiya / kisne nahi ---------------- */
const DrawPlayers: React.FC<{ draw: any; onClose: () => void }> = ({ draw, onClose }) => {
  const { data: tk } = useDbValue<Record<string, Record<string, any>>>(`luckyTickets/${draw.id}`);
  const { data: users, error } = useDbValue<Record<string, any>>('users');
  const [tab, setTab] = useState<'joined' | 'notjoined'>('joined');
  const [q, setQ] = useState('');

  const joined = Object.entries(tk || {}).map(([uid, t]) => {
    const list = Object.values<any>(t || {}).filter((x) => x?.status === 'ok');
    return { uid, name: list[0]?.name || users?.[uid]?.profile?.name || 'Player', email: users?.[uid]?.profile?.email || '', count: list.length };
  }).filter((r) => r.count > 0);
  const joinedIds = new Set(joined.map((r) => r.uid));
  const notJoined = Object.entries(users || {})
    .filter(([uid]) => !joinedIds.has(uid))
    .map(([uid, v]) => ({ uid, name: v?.profile?.name || 'Unnamed', email: v?.profile?.email || '', count: 0 }));
  const rows = (tab === 'joined' ? joined : notJoined).filter((r) => matchesQuery(q, r.name, r.email, r.uid));
  const winners: string[] = draw.winnerUids || [];

  return (
    <Modal title={`Players • ${draw.title}`} onClose={onClose} wide>
      <div className="grid grid-cols-2 gap-1.5">
        <button onClick={() => setTab('joined')} className={`py-2 text-[11px] font-bold uppercase rounded-xl border ${tab === 'joined' ? 'bg-emerald-400 border-emerald-400 text-slate-950' : 'bg-[#080d1a] border-[#1c2740] text-slate-400'}`}>Joined ({joined.length})</button>
        <button onClick={() => setTab('notjoined')} className={`py-2 text-[11px] font-bold uppercase rounded-xl border ${tab === 'notjoined' ? 'bg-amber-400 border-amber-400 text-slate-950' : 'bg-[#080d1a] border-[#1c2740] text-slate-400'}`}>Not joined ({users ? notJoined.length : '–'})</button>
      </div>
      {error && tab === 'notjoined' && <p className="text-[11px] text-amber-300">Users list read nahi ho pa rahi ({error}) – sirf admin ko poori list dikhti hai.</p>}
      <SearchBox value={q} onChange={setQ} placeholder="Search name / email…" />
      {rows.length === 0 ? <Empty text={tab === 'joined' ? 'Abhi tak kisi ne join nahi kiya.' : 'Sab users ne join kar liya (ya list khali hai).'} /> : (
        <div className="space-y-1.5 max-h-[55vh] overflow-y-auto">
          {rows.slice(0, 200).map((r) => (
            <div key={r.uid} className="bg-[#050c0a] border border-slate-800 rounded-xl px-3 py-2 flex items-center gap-2 text-xs">
              <div className="flex-1 min-w-0"><span className="font-bold text-slate-100 block truncate">{r.name} {winners.includes(r.uid) && '🏆'}</span><span className="text-[10px] text-slate-500 block truncate">{r.email}</span></div>
              {tab === 'joined' ? <Badge color="green">{r.count} ticket{r.count > 1 ? 's' : ''}</Badge> : <Badge color="slate">Not joined</Badge>}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
};

const emptyDraw = { title: '', pool: '5000', price: '20', winners: '5', tickets: '500', endText: '' };

export const AdminLuckyDraw: React.FC = () => {
  const { luckyDraws } = useApp();
  const toast = useToast();
  const [f, setF] = useState(emptyDraw);
  const [editing, setEditing] = useState<any | null>(null);
  const [playersOf, setPlayersOf] = useState<any | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const autoBusy = useRef<Set<string>>(new Set());

  const endAtOf = () => (f.endText ? fromLocalInput(f.endText) : 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const endAt = endAtOf();
    if (endAt && endAt < Date.now() - 60000) return toast.show('Draw time past me hai – future ka time chuno.', true);
    if (editing) {
      const r = await adminUpdateDraw(editing, { title: f.title, prizePool: +f.pool, ticketPrice: +f.price, totalTickets: +f.tickets, winnersCount: +f.winners, endAt: endAt || undefined });
      if (r.ok) { toast.show('Lucky draw updated.'); setEditing(null); setF(emptyDraw); } else toast.show(r.error || 'Error', true);
      return;
    }
    const r = await adminSaveDraw({ title: f.title, prizePool: +f.pool, ticketPrice: +f.price, totalTickets: +f.tickets, soldTickets: 0, endTime: endAt ? '' : 'Soon', endAt: endAt || undefined, status: 'upcoming', winnersCount: +f.winners });
    r.ok ? (toast.show(endAt ? 'Lucky draw launched – set time pe server khud draw karega.' : 'Lucky draw launched.'), setF({ ...f, title: '' })) : toast.show(r.error || 'Error', true);
  };
  const startEdit = (d: any) => {
    setEditing(d);
    setF({ title: d.title, pool: String(d.prizePool), price: String(d.ticketPrice), winners: String(d.winnersCount), tickets: String(d.totalTickets), endText: d.endAt ? toLocalInput(d.endAt) : '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const draw = async (d: any) => {
    if (!await askConfirm(`Draw ${d.winnersCount} winner(s) for "${d.title}" and pay ${Math.floor(d.prizePool / Math.max(1, d.winnersCount))} Coins each?`)) return;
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

  const removeDraw = async (d: any) => {
    if (!await askConfirm(`Delete "${d.title}" permanently? This cannot be undone.`)) return;
    setBusy(d.id);
    const r = await adminDeleteDraw(d);
    setBusy(null);
    r.ok ? toast.show('Lucky draw deleted.') : toast.show(r.error || 'Error', true);
  };

  // AUTO DRAW: asli auto draw SERVER karta hai (api/lucky/run, Vercel cron – set time pe, panel band ho tab bhi).
  // Ye sirf BACKUP hai: agar server ne time ke 3 min baad bhi draw nahi kiya, tabhi panel khula hone par yahan se hoga.
  useEffect(() => {
    const tick = async () => {
      for (const d of luckyDraws as any[]) {
        if (d.status !== 'upcoming' || !d.endAt || d.endAt + 3 * 60 * 1000 > Date.now() || autoBusy.current.has(d.id)) continue;
        if (d.drawClaimAt && Date.now() - d.drawClaimAt < 3 * 60 * 1000) continue; // server abhi draw kar raha hai
        autoBusy.current.add(d.id);
        const r = await adminDrawWinners(d);
        if (r.ok) toast.show(`Auto draw done: ${d.title} → ${(r.winners || []).join(', ')}`);
        else if (/No tickets/i.test(r.error || '')) toast.show(`Auto draw skipped "${d.title}": kisi ne ticket nahi li. Edit karke naya time do ya cancel karo.`, true);
        else { toast.show(`Auto draw failed "${d.title}": ${r.error}`, true); setTimeout(() => autoBusy.current.delete(d.id), 60000); }
      }
    };
    tick();
    const t = setInterval(tick, 15000);
    return () => clearInterval(t);
  }, [luckyDraws]);

  const soldLocked = editing && num(editing.soldTickets) > 0;

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="bg-[#091512] border border-emerald-500/40 p-4 rounded-2xl space-y-2.5">
        <h3 className="text-[11px] font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5"><Gift className="w-4 h-4 text-emerald-400" /> {editing ? `Edit lucky draw • ${editing.title}` : 'New lucky draw'}</h3>
        <Field label="Title"><input required className={inputCls} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Royal Pass + 5000 Diamonds" /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Prize pool (Coins)"><NumInput  className={inputCls} value={f.pool} onChange={(e) => setF({ ...f, pool: e.target.value })} /></Field>
          <Field label="Ticket (Coins)" hint={soldLocked ? 'Locked: tickets sold' : undefined}><NumInput  disabled={!!soldLocked} className={inputCls} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
          <Field label="Winners"><NumInput  className={inputCls} value={f.winners} onChange={(e) => setF({ ...f, winners: e.target.value })} /></Field>
          <Field label="Total tickets"><NumInput  className={inputCls} value={f.tickets} onChange={(e) => setF({ ...f, tickets: e.target.value })} /></Field>
        </div>
        <Field label="Auto draw date & time" hint="Is time pe server khud draw kar dega (panel khula hona zaruri nahi). Khali = manual draw.">
          <input type="datetime-local" className={inputCls} value={f.endText} onChange={(e) => setF({ ...f, endText: e.target.value })} />
        </Field>
        <p className="text-[10px] text-slate-500">Each winner gets <Coin />{Math.floor((+f.pool || 0) / Math.max(1, +f.winners || 1))}, paid to the Winnings wallet.</p>
        <div className={editing ? 'grid grid-cols-2 gap-2' : ''}>
          {editing && <Btn type="button" tone="ghost" onClick={() => { setEditing(null); setF(emptyDraw); }}>Cancel edit</Btn>}
          <Btn type="submit" full>{editing ? 'Save changes' : 'Launch draw'}</Btn>
        </div>
      </form>
      {luckyDraws.length === 0 ? <Empty text="No lucky draws yet." /> : luckyDraws.map((d: any) => (
        <Card key={d.id} className="space-y-2">
          <div className="flex justify-between items-start"><div><h4 className="font-bold text-sm text-slate-100">{d.title}</h4><p className="text-[11px] font-mono text-emerald-400">Pool <Coin />{d.prizePool} • <Coin />{d.ticketPrice}/ticket • {d.soldTickets}/{d.totalTickets} sold</p>{d.status === 'upcoming' && d.endAt && <p className="text-[10px] text-amber-300">⏰ Auto draw: {scheduleLabel(d.endAt)}</p>}</div><Badge color={d.status === 'upcoming' ? 'cyan' : 'purple'}>{d.status === 'upcoming' ? `${d.winnersCount} winners` : d.endTime}</Badge></div>
          <Btn small tone="ghost" full onClick={() => setPlayersOf(d)}><Users className="w-3.5 h-3.5" /> Players – joined / not joined</Btn>
          {d.status === 'upcoming' && (
            <div className="grid grid-cols-3 gap-2">
              <Btn small tone="ghost" onClick={() => startEdit(d)}><Pencil className="w-3.5 h-3.5" /> Edit</Btn>
              <Btn small disabled={busy === d.id} onClick={() => draw(d)}><Dices className="w-3.5 h-3.5" /> Draw</Btn>
              <Btn small tone="danger" disabled={busy === d.id} onClick={() => cancel(d)}>Cancel</Btn>
            </div>
          )}
          <Btn small tone="danger" full disabled={busy === d.id} onClick={() => removeDraw(d)}><Trash2 className="w-3.5 h-3.5" /> Delete draw</Btn>
          {d.status === 'resulted' && d.winnersList && d.winnersList.length > 0 && <p className="text-[11px] text-slate-400">Winners: {d.winnersList.join(', ')}</p>}
        </Card>
      ))}
      {playersOf && <DrawPlayers draw={playersOf} onClose={() => setPlayersOf(null)} />}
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
    if (!isPromoRec(p)) return `${p.amount} Coins ${p.type === 'cash' ? '→ Deposit' : '→ Bonus'}`;
    const where = p.applyOn === 'both' ? 'Deposit + Withdraw' : p.applyOn === 'withdrawal' ? 'Withdraw' : 'Deposit';
    const what = p.mode === 'extra' ? 'extra' : p.applyOn === 'withdrawal' ? 'off tax' : 'discount';
    return `${p.percent}% ${what} • ${where}${p.maxBenefit ? ` • max ${p.maxBenefit} Coins` : ''}`;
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
            <Field label="Max benefit (Coins) (0 = no limit)"><NumInput className={inputCls} value={f.maxBenefit} onChange={(e) => setF({ ...f, maxBenefit: e.target.value })} /></Field>
            <Field label="Min amount (Coins) (0 = any)"><NumInput className={inputCls} value={f.minAmount} onChange={(e) => setF({ ...f, minAmount: e.target.value })} /></Field>
            <Field label="Uses per player"><NumInput className={inputCls} value={f.perUserLimit} onChange={(e) => setF({ ...f, perUserLimit: e.target.value })} /></Field>
            <Field label="Total uses (0 = ∞)"><NumInput className={inputCls} value={f.maxUses} onChange={(e) => setF({ ...f, maxUses: e.target.value })} /></Field>
            <Field label="Valid until (empty = always)"><input type="date" className={inputCls} value={f.expires} onChange={(e) => setF({ ...f, expires: e.target.value })} /></Field>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Reward goes to"><select className={inputCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as PromoCode['type'] })}><option value="bonus">Bonus wallet</option><option value="cash">Deposit wallet (cash)</option></select></Field>
            <Field label="Reward (Coins)"><NumInput className={inputCls} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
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
    try { const phones = await broadcastNotification(title, msg, type); toast.show(phones > 0 ? `Broadcast sent in-app + push to ${phones} phone(s).` : 'Broadcast sent in-app. (No phone push – nobody has the new app yet, or push failed.)'); setTitle(''); setMsg(''); } catch (err: any) { toast.show(err?.message || 'Failed', true); }
    setBusy(false);
  };
  return (
    <form onSubmit={send} className="bg-[#091512] border border-emerald-500/40 p-4 rounded-2xl space-y-3">
      <h3 className="text-[11px] font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5"><BellRing className="w-4 h-4 text-emerald-400" /> Broadcast to all players</h3>
      <p className="text-[10px] text-amber-300/80">Also sent as a phone push notification to everyone who has the app. Never put Room ID / Password here – everyone would see it. Use the match's “Release room” button instead.</p>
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
