import React, { useMemo, useState } from 'react';
import { Search, Crown, Plus, Minus, Loader2 } from 'lucide-react';
import { useDbValue, useDbList } from '../../hooks/useDb';
import { Transaction, UserProfile } from '../../types';
import { adjustWallet, logTx, WalletKind } from '../../services/wallet';
import { notifyUser } from '../../services/notify';
import { ref, update } from 'firebase/database';
import { db } from '../../config/firebase';
import { makeId, num } from '../../utils/format';
import { Card, Badge, Btn, Field, inputCls, Empty, Modal, useToast } from './ui';

interface UserRow {
  uid: string;
  profile?: UserProfile;
  depositBalance?: number;
  winningsBalance?: number;
  bonusBalance?: number;
}

const UserModal: React.FC<{ u: UserRow; onClose: () => void; toast: (m: string, e?: boolean) => void }> = ({ u, onClose, toast }) => {
  const [kind, setKind] = useState<WalletKind>('deposit');
  const [amount, setAmount] = useState('100');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const { list: txs } = useDbList<Transaction>(`userTx/${u.uid}`, 12);
  const live = useDbValue<any>(`users/${u.uid}`).data;
  const p = live?.profile || u.profile;

  const apply = async (sign: 1 | -1) => {
    const val = num(amount);
    if (!(val > 0)) return;
    if (!confirm(`${sign > 0 ? 'Credit' : 'Deduct'} ₹${val} ${sign > 0 ? 'to' : 'from'} ${p?.name}'s ${kind} wallet?`)) return;
    setBusy(true);
    const key = makeId('adj');
    const r = await adjustWallet(u.uid, kind, sign * val, key);
    if (r.ok) {
      await logTx(u.uid, { id: key.toUpperCase(), type: 'adjustment', title: `Admin ${sign > 0 ? 'credit' : 'deduction'} (${kind})${note ? `: ${note}` : ''}`, amount: val, isCredit: sign > 0, referenceId: 'ADMIN-ADJ' });
      await notifyUser(u.uid, sign > 0 ? 'Wallet credited' : 'Wallet adjusted', `₹${val} ${sign > 0 ? 'added to' : 'deducted from'} your ${kind} wallet by admin.${note ? ` Note: ${note}` : ''}`, 'reward', key);
      toast(`Done. New ${kind} balance ₹${r.balance}.`);
    } else toast(r.error || 'Error', true);
    setBusy(false);
  };

  const setVip = async (on: boolean) => {
    try {
      await update(ref(db, `users/${u.uid}/profile`), { isVip: on, vipDaysLeft: on ? 30 : 0 });
      toast(on ? 'VIP granted for 30 days.' : 'VIP removed.');
    } catch (e: any) { toast(e?.message || 'Failed', true); }
  };

  return (
    <Modal title={p?.name || 'Player'} onClose={onClose} wide>
      <div className="text-xs text-slate-400 -mt-1">{p?.email} {p?.isVip && <Badge color="amber">VIP</Badge>}</div>
      <div className="grid grid-cols-3 gap-2 text-center">
        {[['Deposit', live?.depositBalance, 'text-emerald-400'], ['Winnings', live?.winningsBalance, 'text-yellow-400'], ['Bonus', live?.bonusBalance, 'text-cyan-400']].map(([l, v, c]) => (
          <div key={l as string} className="bg-[#050c0a] border border-slate-800 rounded-xl py-2"><span className="text-[9px] text-slate-400 uppercase block">{l}</span><span className={`font-black font-mono text-sm ${c}`}>₹{num(v)}</span></div>
        ))}
      </div>
      <Card className="space-y-2">
        <h4 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Manual wallet correction</h4>
        <div className="flex gap-2">
          <select className={`${inputCls} !w-auto`} value={kind} onChange={(e) => setKind(e.target.value as WalletKind)}>
            <option value="deposit">Deposit</option><option value="winnings">Winnings</option><option value="bonus">Bonus</option>
          </select>
          <input type="number" min="0" className={`${inputCls} font-mono`} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (shown to player, optional)" />
        <div className="grid grid-cols-2 gap-2">
          <Btn disabled={busy} onClick={() => apply(1)}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Credit</Btn>
          <Btn tone="danger" disabled={busy} onClick={() => apply(-1)}><Minus className="w-4 h-4" /> Deduct</Btn>
        </div>
      </Card>
      <Btn tone={p?.isVip ? 'ghost' : 'amber'} full onClick={() => setVip(!p?.isVip)}><Crown className="w-4 h-4" /> {p?.isVip ? 'Remove VIP' : 'Grant VIP (30 days)'}</Btn>
      <div>
        <h4 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1.5">Recent transactions</h4>
        <div className="space-y-1">
          {txs.length === 0 ? <Empty text="No transactions." /> : [...txs].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map((t) => (
            <div key={t.id} className="flex justify-between text-[11px] bg-[#050c0a] border border-slate-800 rounded-lg px-2.5 py-1.5 gap-2">
              <span className="text-slate-300 truncate">{t.title}</span>
              <span className={`font-mono font-bold shrink-0 ${t.isCredit ? 'text-emerald-400' : 'text-slate-400'}`}>{t.isCredit ? '+' : '-'}₹{t.amount}</span>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
};

export const AdminUsers: React.FC = () => {
  const { data, error } = useDbValue<Record<string, any>>('users');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<UserRow | null>(null);
  const toast = useToast();

  const users: UserRow[] = useMemo(
    () => Object.entries(data || {}).map(([uid, v]) => ({ uid, profile: v.profile, depositBalance: v.depositBalance, winningsBalance: v.winningsBalance, bonusBalance: v.bonusBalance })),
    [data]
  );
  const filtered = users.filter((u) => `${u.profile?.name} ${u.profile?.email}`.toLowerCase().includes(q.toLowerCase())).slice(0, 60);
  const totals = users.reduce((s, u) => ({ d: s.d + num(u.depositBalance), w: s.w + num(u.winningsBalance), b: s.b + num(u.bonusBalance) }), { d: 0, w: 0, b: 0 });

  return (
    <div className="space-y-3">
      {error && <Card tone="bad"><p className="text-xs text-red-300">Cannot read users: {error}</p></Card>}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="bg-[#08120f] border border-slate-800 rounded-xl py-2"><span className="text-[9px] text-slate-400 uppercase block">Players</span><span className="font-black font-mono text-slate-100">{users.length}</span></div>
        <div className="bg-[#08120f] border border-slate-800 rounded-xl py-2"><span className="text-[9px] text-slate-400 uppercase block">Owed (Win)</span><span className="font-black font-mono text-yellow-400">₹{Math.round(totals.w)}</span></div>
        <div className="bg-[#08120f] border border-slate-800 rounded-xl py-2"><span className="text-[9px] text-slate-400 uppercase block">Deposits</span><span className="font-black font-mono text-emerald-400">₹{Math.round(totals.d)}</span></div>
      </div>
      <div className="relative">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input className={`${inputCls} pl-9`} placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {filtered.length === 0 ? <Empty text="No players found." /> : filtered.map((u) => (
        <button key={u.uid} onClick={() => setSel(u)} className="w-full text-left bg-[#08120f] hover:bg-[#0c1a16] border border-slate-800 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 active:scale-[0.99]">
          <div className="min-w-0">
            <span className="text-sm font-bold text-slate-100 block truncate">{u.profile?.name || 'Unnamed'} {u.profile?.isVip && <span className="text-yellow-400">👑</span>}</span>
            <span className="text-[11px] text-slate-500 block truncate">{u.profile?.email}</span>
          </div>
          <div className="text-right shrink-0 font-mono text-[11px]">
            <span className="text-emerald-400 block">D ₹{num(u.depositBalance)}</span>
            <span className="text-yellow-400 block">W ₹{num(u.winningsBalance)}</span>
          </div>
        </button>
      ))}
      {sel && <UserModal u={sel} onClose={() => setSel(null)} toast={toast.show} />}
      {toast.node}
    </div>
  );
};
