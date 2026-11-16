import React, { useMemo, useState } from 'react';
import { Search, Crown, Plus, Minus, Loader2, Ban, ShieldCheck } from 'lucide-react';
import { useDbValue, useDbList } from '../../hooks/useDb';
import { useApp } from '../../context/AppContext';
import { useChallenge } from '../../context/ChallengeContext';
import { Transaction, UserProfile, MyMatchEntry, DepositRequest, WithdrawalRequest, ProductOrder } from '../../types';
import { adjustWallet, logTx, logBonus, WalletKind } from '../../services/wallet';
import { notifyUser } from '../../services/notify';
import { adminBanUser, adminUnbanUser } from '../../services/admin';
import { logAudit } from '../../services/audit';
import { ref, update } from 'firebase/database';
import { db } from '../../config/firebase';
import { makeId, num, formatTs, toList, vipStatus } from '../../utils/format';
import { Card, Badge, Btn, Field, inputCls, Empty, Modal, useToast, askConfirm, askPrompt } from './ui';
import { NumInput } from '../../components/NumInput';
import { Coin } from '../../components/Coin';

interface UserRow {
  uid: string;
  profile?: UserProfile;
  depositBalance?: number;
  winningsBalance?: number;
  bonusBalance?: number;
}

type Tab = 'wallet' | 'history' | 'matches' | 'requests' | 'orders' | 'duels';

const Row: React.FC<{ left: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode }> = ({ left, sub, right }) => (
  <div className="flex items-center justify-between gap-2 bg-[#080d1a] border border-[#1c2740] rounded-lg px-2.5 py-1.5">
    <div className="min-w-0"><span className="text-[11px] text-slate-200 block truncate">{left}</span>{sub && <span className="text-[10px] text-slate-500 block truncate">{sub}</span>}</div>
    {right}
  </div>
);

const UserModal: React.FC<{ u: UserRow; banned: boolean; onClose: () => void; toast: (m: string, e?: boolean) => void }> = ({ u, banned, onClose, toast }) => {
  const { matches } = useApp();
  const { challenges } = useChallenge();
  const [tab, setTab] = useState<Tab>('wallet');
  const [kind, setKind] = useState<WalletKind>('deposit');
  const [amount, setAmount] = useState('100');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const live = useDbValue<any>(`users/${u.uid}`).data;
  const p: UserProfile | undefined = live?.profile || u.profile;
  const { list: txs } = useDbList<Transaction>(`userTx/${u.uid}`, 200);
  const my = useDbValue<Record<string, MyMatchEntry>>(`userMatches/${u.uid}`).data;
  const deps = useDbValue<Record<string, DepositRequest>>(`depositRequests/${u.uid}`).data;
  const wds = useDbValue<Record<string, WithdrawalRequest>>(`withdrawals/${u.uid}`).data;
  const ords = useDbValue<Record<string, ProductOrder>>(`storeOrders/${u.uid}`).data;
  const myDuels = challenges.filter((c) => c.challenger.userId === u.uid || c.opponent?.userId === u.uid);

  const apply = async (sign: 1 | -1) => {
    const val = num(amount);
    if (!(val > 0)) return;
    if (!(await askConfirm(`${sign > 0 ? 'Credit' : 'Deduct'} ${val} Coins ${sign > 0 ? 'to' : 'from'} ${p?.name}'s ${kind} wallet?`))) return;
    setBusy(true);
    const key = makeId('adj');
    const r = await adjustWallet(u.uid, kind, sign * val, key);
    if (r.ok) {
      await logTx(u.uid, { id: key.toUpperCase(), type: 'adjustment', title: `Admin ${sign > 0 ? 'credit' : 'deduction'} (${kind})${note ? `: ${note}` : ''}`, amount: val, isCredit: sign > 0, referenceId: 'ADMIN-ADJ' });
      await notifyUser(u.uid, sign > 0 ? 'Wallet credited' : 'Wallet adjusted', `${val} Coins ${sign > 0 ? 'added to' : 'deducted from'} your ${kind} wallet by admin.${note ? ` Note: ${note}` : ''}`, 'reward', key);
      if (kind === 'bonus' && sign > 0) await logBonus(u.uid, { id: `BN-${key.toUpperCase()}`, kind: 'credit', source: 'admin', amount: val, title: `Added by admin${note ? `: ${note}` : ''}` });
      void logAudit(sign > 0 ? 'wallet.credit' : 'wallet.deduct', `${p?.name} ${kind} ${val} Coins${note ? ` – ${note}` : ''}`);
      toast(`Done. New ${kind} balance ${r.balance} Coins.`);
    } else toast(r.error || 'Failed', true);
    setBusy(false);
  };

  const setVip = async (on: boolean) => {
    try {
      await update(ref(db, `users/${u.uid}/profile`), { isVip: on, vipDaysLeft: on ? 30 : 0, vipUntil: on ? Date.now() + 30 * 86400000 : null });
      await update(ref(db, `publicProfiles/${u.uid}`), { isVip: on, vipDaysLeft: on ? 30 : 0, vipUntil: on ? Date.now() + 30 * 86400000 : null }).catch(() => {});
      void logAudit(on ? 'vip.grant' : 'vip.remove', p?.name || u.uid);
      toast(on ? 'VIP granted for 30 days.' : 'VIP removed.');
    } catch (e: any) {
      toast(e?.message || 'Failed', true);
    }
  };

  const toggleBan = async () => {
    if (banned) {
      if (!(await askConfirm(`Unban ${p?.name}? They will be able to login again.`))) return;
      const r = await adminUnbanUser(u.uid, p?.name || u.uid);
      toast(r.ok ? 'User unbanned.' : r.error || 'Failed', !r.ok);
    } else {
      const reason = await askPrompt(`Ban ${p?.name}?\nThey will be logged out and cannot login (they see “contact support”).\n\nReason:`, 'Rule violation');
      if (reason === null) return;
      const r = await adminBanUser(u.uid, p?.name || '', p?.email || '', reason);
      toast(r.ok ? 'User banned.' : r.error || 'Failed', !r.ok);
    }
  };

  const tabs: [Tab, string][] = [['wallet', 'Wallet'], ['history', `History (${txs.length})`], ['matches', `Matches (${Object.keys(my || {}).length})`], ['requests', 'Deposits/Payouts'], ['orders', `Orders`], ['duels', `Duels (${myDuels.length})`]];
  const matchTitle = (id: string) => matches.find((m) => m.id === id)?.title || id;

  return (
    <Modal title={p?.name || 'Player'} onClose={onClose} wide>
      <div className="flex items-center gap-1.5 flex-wrap -mt-1 text-xs text-slate-400">{p?.email} {vipStatus(p).active && <Badge color="amber">VIP</Badge>} {banned && <Badge color="red">Banned</Badge>}</div>
      <div className="grid grid-cols-2 gap-2 text-center">
        {[['Deposit', live?.depositBalance, 'text-emerald-400'], ['Winnings', live?.winningsBalance, 'text-yellow-400']].map(([l, v, c]) => (
          <div key={l as string} className="bg-[#080d1a] border border-[#1c2740] rounded-xl py-2"><span className="text-[9px] text-slate-400 uppercase block">{l}</span><span className={`font-black font-mono text-sm ${c}`}><Coin />{num(v)}</span></div>
        ))}
      </div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
        {tabs.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase ${tab === k ? 'bg-[#00d4f0] text-slate-950' : 'bg-[#080d1a] border border-[#1c2740] text-slate-400'}`}>{l}</button>)}
      </div>

      {tab === 'wallet' && (
        <>
          <Card className="space-y-2">
            <h4 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Add / deduct money</h4>
            <div className="flex gap-2">
              <select className={`${inputCls} !w-auto`} value={kind} onChange={(e) => setKind(e.target.value as WalletKind)}><option value="deposit">Deposit</option><option value="winnings">Winnings</option><option value="bonus">Bonus</option></select>
              <NumInput  min="0" className={`${inputCls} font-mono`} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (shown to player, optional)" />
            <div className="grid grid-cols-2 gap-2">
              <Btn disabled={busy} onClick={() => apply(1)}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Credit</Btn>
              <Btn tone="danger" disabled={busy} onClick={() => apply(-1)}><Minus className="w-4 h-4" /> Deduct</Btn>
            </div>
          </Card>
          <div className="grid grid-cols-2 gap-2">
            <Btn tone={vipStatus(p).active ? 'ghost' : 'amber'} onClick={() => setVip(!vipStatus(p).active)}><Crown className="w-4 h-4" /> {vipStatus(p).active ? 'Remove VIP' : 'Grant VIP'}</Btn>
            <Btn tone={banned ? 'primary' : 'danger'} onClick={toggleBan}>{banned ? <ShieldCheck className="w-4 h-4" /> : <Ban className="w-4 h-4" />} {banned ? 'Unban user' : 'Ban user'}</Btn>
          </div>
        </>
      )}

      {tab === 'history' && <div className="space-y-1">{txs.length === 0 ? <Empty text="No transactions." /> : [...txs].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map((t) => (
        <Row key={t.id} left={t.title} sub={t.timestamp} right={<span className={`font-mono font-bold text-[11px] shrink-0 ${t.isCredit ? 'text-emerald-400' : 'text-slate-400'}`}>{t.isCredit ? '+' : '-'}<Coin />{t.amount}</span>} />))}</div>}

      {tab === 'matches' && <div className="space-y-1">{!my || Object.keys(my).length === 0 ? <Empty text="Never joined a match." /> : Object.values(my).sort((a, b) => b.joinedAt - a.joinedAt).map((m) => (
        <Row key={m.matchId} left={matchTitle(m.matchId)} sub={`${m.inGameName} • paid ${m.fee} Coins • ${formatTs(m.joinedAt)}${m.kills !== undefined ? ` • ${m.kills} kills, rank ${m.rank || '-'}` : ''}`}
          right={<Badge color={m.status === 'settled' ? (m.prize ? 'green' : 'slate') : m.status === 'refunded' ? 'amber' : 'cyan'}>{m.status === 'settled' ? (m.prize ? `+${m.prize} Coins` : 'played') : m.status}</Badge>} />))}</div>}

      {tab === 'requests' && <div className="space-y-1">
        {[...toList<DepositRequest>(deps).map((d) => ({ k: d.id, t: `Deposit ${d.amount} Coins`, s: `UTR ${d.utr} • ${formatTs(d.createdAt)}`, st: d.status, ts: d.createdAt })),
          ...toList<WithdrawalRequest>(wds).map((w) => ({ k: w.id, t: `Withdrawal ${w.amount} Coins → ${w.address}`, s: formatTs(w.createdAt), st: w.status, ts: w.createdAt }))]
          .sort((a, b) => b.ts - a.ts).map((r) => <Row key={r.k} left={r.t} sub={r.s} right={<Badge color={r.st === 'approved' || r.st === 'paid' ? 'green' : r.st === 'pending' ? 'amber' : 'red'}>{r.st}</Badge>} />)}
        {!deps && !wds && <Empty text="No deposit or withdrawal requests." />}</div>}

      {tab === 'orders' && <div className="space-y-1">{!ords ? <Empty text="No store orders." /> : toList<ProductOrder>(ords).map((o) => <Row key={o.id} left={o.productTitle} sub={`${o.productPrice} Coins • ${o.createdAt}`} right={<Badge color={o.status === 'COMPLETED' ? 'green' : o.status === 'CANCELLED' ? 'red' : 'amber'}>{o.status}</Badge>} />)}</div>}

      {tab === 'duels' && <div className="space-y-1">{myDuels.length === 0 ? <Empty text="No challenges." /> : myDuels.map((c) => <Row key={c.id} left={c.title} sub={`${c.id} • ${c.entryFee} Coins stake`} right={<Badge color={c.status === 'COMPLETED' ? 'green' : c.status === 'DISPUTED' ? 'red' : 'cyan'}>{c.status}</Badge>} />)}</div>}
    </Modal>
  );
};

export const AdminUsers: React.FC = () => {
  const { data, error } = useDbValue<Record<string, any>>('users');
  const bans = useDbValue<Record<string, any>>('bans').data || {};
  const [q, setQ] = useState('');
  const [onlyBanned, setOnlyBanned] = useState(false);
  const [sel, setSel] = useState<UserRow | null>(null);
  const toast = useToast();

  const users: UserRow[] = useMemo(
    () => Object.entries(data || {}).map(([uid, v]) => ({ uid, profile: v.profile, depositBalance: v.depositBalance, winningsBalance: v.winningsBalance, bonusBalance: v.bonusBalance })),
    [data]
  );
  const filtered = users.filter((u) => (!onlyBanned || bans[u.uid]) && `${u.profile?.name} ${u.profile?.email}`.toLowerCase().includes(q.toLowerCase())).slice(0, 80);
  const totals = users.reduce((s, u) => ({ d: s.d + num(u.depositBalance), w: s.w + num(u.winningsBalance) }), { d: 0, w: 0 });

  return (
    <div className="space-y-3">
      {error && <Card tone="bad"><p className="text-xs text-red-300">Cannot read users: {error}</p></Card>}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-[#0d1424] border border-cyan-500/30 rounded-2xl p-3"><span className="text-[10px] text-slate-400 uppercase font-bold tracking-[0.15em] block">Total users</span><span className="text-3xl font-black font-mono text-cyan-400">{users.length}</span></div>
        <button onClick={() => setOnlyBanned(!onlyBanned)} className={`text-left bg-[#0d1424] border rounded-2xl p-3 ${onlyBanned ? 'border-red-400' : 'border-red-500/30'}`}><span className="text-[10px] text-slate-400 uppercase font-bold tracking-[0.15em] block">Banned {onlyBanned && '(filter on)'}</span><span className="text-3xl font-black font-mono text-red-400">{Object.keys(bans).length}</span></button>
        <div className="bg-[#0d1424] border border-[#1c2740] rounded-2xl p-3"><span className="text-[10px] text-slate-400 uppercase font-bold tracking-[0.15em] block">Owed (winnings)</span><span className="text-xl font-black font-mono text-yellow-400"><Coin />{Math.round(totals.w)}</span></div>
        <div className="bg-[#0d1424] border border-[#1c2740] rounded-2xl p-3"><span className="text-[10px] text-slate-400 uppercase font-bold tracking-[0.15em] block">Deposit wallets</span><span className="text-xl font-black font-mono text-emerald-400"><Coin />{Math.round(totals.d)}</span></div>
      </div>
      <div className="relative"><Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" /><input className={`${inputCls} pl-9`} placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {filtered.length === 0 ? <Empty text="No players found." /> : filtered.map((u) => (
        <button key={u.uid} onClick={() => setSel(u)} className="w-full text-left bg-[#0d1424] hover:bg-[#111a30] border border-[#1c2740] rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 active:scale-[0.99]">
          <div className="min-w-0">
            <span className="text-sm font-bold text-slate-100 block truncate">{u.profile?.name || 'Unnamed'} {vipStatus(u.profile).active && <span className="text-yellow-400">👑</span>} {bans[u.uid] && <span className="text-[10px] text-red-400 font-bold">BANNED</span>}</span>
            <span className="text-[11px] text-slate-500 block truncate">{u.profile?.email}</span>
          </div>
          <div className="text-right shrink-0 font-mono text-[11px]"><span className="text-emerald-400 block">D <Coin />{num(u.depositBalance)}</span><span className="text-yellow-400 block">W <Coin />{num(u.winningsBalance)}</span></div>
        </button>
      ))}
      {sel && <UserModal u={sel} banned={!!bans[sel.uid]} onClose={() => setSel(null)} toast={toast.show} />}
      {toast.node}
    </div>
  );
};
