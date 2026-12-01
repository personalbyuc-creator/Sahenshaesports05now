import React, { useEffect, useState } from 'react';
import { ShieldCheck, MailWarning, Swords, Wallet, Users, Trophy, Store, Gift, Ticket, Bell, LayoutDashboard, Loader2, LogOut, Layers, ShieldHalf, Image as ImageIcon, Link2, Settings as SettingsIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useChallenge } from '../context/ChallengeContext';
import { TopBar } from '../components/TopBar';
import { Stat, Card, Btn, useToast, DialogHost } from './admin/ui';
import { useDbValue } from '../hooks/useDb';
import { AdminCategories } from './admin/AdminCategories';
import { AdminStaff } from './admin/AdminStaff';
import { AdminBanners } from './admin/AdminBanners';
import { AdminLinks } from './admin/AdminLinks';
import { AdminSettings } from './admin/AdminSettings';
import { auth } from '../config/firebase';
import { formatTs } from '../utils/format';
import { AdminMatches } from './admin/AdminMatches';
import { AdminMoney, useMoneyQueues } from './admin/AdminMoney';
import { AdminUsers } from './admin/AdminUsers';
import { AdminChallenges } from './admin/AdminChallenges';
import { AdminStore } from './admin/AdminStore';
import { AdminGrandLeague } from './admin/AdminGrandLeague';
import { AdminLuckyDraw, AdminPromos, AdminBroadcast } from './admin/AdminExtras';
import { Coin } from '../components/Coin';

type Tab = 'home' | 'banners' | 'links' | 'settings' | 'cats' | 'staff' | 'matches' | 'money' | 'users' | 'duels' | 'store' | 'draw' | 'promo' | 'push' | 'grandleague';

/** perm: permission key a staff member needs (null = admin only) */
const TABS: { id: Tab; label: string; icon: React.ReactNode; perm: string | null }[] = [
  { id: 'home', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" />, perm: 'overview' },
  { id: 'matches', label: 'Matches', icon: <Trophy className="w-4 h-4" />, perm: 'matches' },
  { id: 'cats', label: 'Categories', icon: <Layers className="w-4 h-4" />, perm: 'categories' },
  { id: 'money', label: 'Money', icon: <Wallet className="w-4 h-4" />, perm: 'money' },
  { id: 'users', label: 'Players', icon: <Users className="w-4 h-4" />, perm: 'players' },
  { id: 'store', label: 'Store', icon: <Store className="w-4 h-4" />, perm: 'store' },
  { id: 'grandleague', label: 'Grand League', icon: <Trophy className="w-4 h-4" />, perm: 'grandleague' },
  { id: 'duels', label: 'Duels', icon: <Swords className="w-4 h-4" />, perm: 'duels' },
  { id: 'banners', label: 'Banners', icon: <ImageIcon className="w-4 h-4" />, perm: 'content' },
  { id: 'links', label: 'Links', icon: <Link2 className="w-4 h-4" />, perm: 'content' },
  { id: 'draw', label: 'Lucky Draw', icon: <Gift className="w-4 h-4" />, perm: 'draw' },
  { id: 'promo', label: 'Codes', icon: <Ticket className="w-4 h-4" />, perm: 'codes' },
  { id: 'push', label: 'Broadcast', icon: <Bell className="w-4 h-4" />, perm: 'broadcast' },
  { id: 'staff', label: 'Staff', icon: <ShieldHalf className="w-4 h-4" />, perm: null },
  { id: 'settings', label: 'Settings', icon: <SettingsIcon className="w-4 h-4" />, perm: null },
];

/** Money numbers – only mounted for people who may read deposits / withdrawals (admin, or staff with Money permission). */
const MoneyPart: React.FC<{ part: 'revenue' | 'queues'; go: (t: Tab) => void }> = ({ part, go }) => {
  const { deposits, withdrawals } = useMoneyQueues();
  const pd = deposits.filter((d) => d.status === 'pending');
  const pw = withdrawals.filter((w) => w.status === 'pending');
  const totalDeposit = deposits.filter((d) => d.status === 'approved').reduce((a, d) => a + (Number(d.amount) || 0), 0);
  const totalWithdraw = withdrawals.filter((w) => w.status === 'paid').reduce((a, w) => a + (Number(w.netAmount) || 0), 0);
  const revenue = Math.round((totalDeposit - totalWithdraw) * 100) / 100;
  if (part === 'revenue') {
    return (
      <div className="rounded-2xl border border-emerald-500/40 bg-[#091512] p-4">
        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total revenue</p>
        <p className={`text-3xl font-black mt-1 ${revenue >= 0 ? 'text-emerald-400' : 'text-red-400'}`}><Coin />{revenue.toLocaleString('en-IN')}</p>
        <p className="text-[11px] text-slate-500 mt-1">Deposits <Coin />{totalDeposit.toLocaleString('en-IN')} − Withdrawals <Coin />{totalWithdraw.toLocaleString('en-IN')}</p>
      </div>
    );
  }
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <Stat label="Deposits to verify" value={pd.length} color={pd.length ? 'text-amber-400' : 'text-slate-300'} sub={pd.length ? `${pd.reduce((s, d) => s + d.amount, 0)} Coins waiting` : 'all clear'} />
        <Stat label="Withdrawals to pay" value={pw.length} color={pw.length ? 'text-amber-400' : 'text-slate-300'} sub={pw.length ? `${pw.reduce((s, w) => s + w.netAmount, 0)} Coins to send` : 'all clear'} />
      </div>
      {(pd.length > 0 || pw.length > 0) && <Btn full tone="amber" onClick={() => go('money')}>Open money queue</Btn>}
    </>
  );
};

const UsersStat: React.FC = () => {
  const usersCount = Object.keys(useDbValue<Record<string, any>>('users').data || {}).length;
  return <Stat label="Total users" value={usersCount} color="text-cyan-400" />;
};

/** Total users + income + revenue. Comes from /api/stats so staff with ONLY the Overview permission can see it without opening Deposits / Withdrawals. */
const StatsPanel: React.FC = () => {
  const { can } = useApp();
  const [st, setSt] = useState<{ totalUsers: number; income: number; payout: number; revenue: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const load = async () => {
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/stats', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      const j = await res.json().catch(() => null);
      if (j?.ok) { setSt(j); setFailed(false); } else setFailed(true);
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => { void load(); }, []);
  const inr = (n: number) => `${n.toLocaleString('en-IN')} Coins`;
  if (st) {
    return (
      <div className="space-y-2.5">
        <div className="rounded-2xl border border-emerald-500/40 bg-[#091512] p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total revenue</p>
            <button onClick={load} className="text-[10px] text-slate-500 hover:text-emerald-400">↻ refresh</button>
          </div>
          <p className={`text-3xl font-black mt-1 ${st.revenue >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{inr(st.revenue)}</p>
          <p className="text-[11px] text-slate-500 mt-1">Income {inr(st.income)} − Paid out {inr(st.payout)}</p>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <Stat label="Total users" value={st.totalUsers} color="text-cyan-400" />
          <Stat label="Total income" value={inr(st.income)} color="text-emerald-400" />
        </div>
      </div>
    );
  }
  // Server numbers not reachable (e.g. local preview): fall back to direct reads for those who are allowed to read them.
  if (failed) {
    return (
      <>
        {can('money') && <MoneyPart part="revenue" go={() => {}} />}
        {can('players') && <div className="grid grid-cols-2 gap-2.5"><UsersStat /></div>}
      </>
    );
  }
  return <div className="rounded-2xl border border-slate-800 bg-[#091512] p-4 text-xs text-slate-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading numbers…</div>;
};

const Overview: React.FC<{ go: (t: Tab) => void }> = ({ go }) => {
  const { matches, games, isAdmin, can } = useApp();
  const { challenges } = useChallenge();
  // Staff only see the numbers their other permissions already allow (money / players / duels).
  const cleanup = useDbValue<{ at?: number; deleted?: Record<string, number> }>(isAdmin ? 'config/cleanup' : null).data;
  const [cleaning, setCleaning] = useState(false);
  const [cleanMsg, setCleanMsg] = useState('');
  const runCleanup = async () => {
    setCleaning(true);
    setCleanMsg('');
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/cleanup', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      const j = await res.json().catch(() => null);
      setCleanMsg(j?.ok ? `Done – removed ${Object.values<number>(j.deleted || {}).reduce((a, b) => a + b, 0)} old records.` : j?.error || 'Cleanup is not available here (works on the live Vercel site).');
    } catch {
      setCleanMsg('Cleanup is not available here (works on the live Vercel site).');
    }
    setCleaning(false);
  };
  const live = matches.filter((m) => m.status === 'upcoming' || m.status === 'ongoing');
  const disputes = can('duels') ? challenges.filter((c) => c.status === 'DISPUTED').length : 0;
  return (
    <div className="space-y-3">
      <StatsPanel />
      <div className="grid grid-cols-2 gap-2.5">
        <Stat label="Categories" value={games.length} color="text-amber-400" />
        <Stat label="Active matches" value={live.length} />
        <Stat label="Players joined" value={live.reduce((s, m) => s + (m.filledSlots || 0), 0)} color="text-cyan-400" />
      </div>
      {can('money') && <MoneyPart part="queues" go={go} />}
      {disputes > 0 && <Btn full tone="danger" onClick={() => go('duels')}>⚠️ {disputes} challenge dispute(s)</Btn>}
      {isAdmin && (
        <Card className="space-y-2">
          <h4 className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider">Auto cleanup (keeps the database light)</h4>
          <p className="text-[11px] text-slate-400 leading-relaxed">Every night old notifications (24 h), wallet history & admin logs (7 days) and old finished payment records (30 days) are deleted. Matches and results are never deleted.</p>
          <p className="text-[11px] text-slate-500">Last cleanup: {cleanup?.at ? formatTs(cleanup.at) : 'not run yet'}{cleanup?.deleted ? ` • removed ${Object.values(cleanup.deleted).reduce((a, b) => a + b, 0)} records` : ''}</p>
          <Btn full tone="ghost" disabled={cleaning} onClick={runCleanup}>{cleaning && <Loader2 className="w-4 h-4 animate-spin" />} Clean now</Btn>
          {cleanMsg && <p className="text-[11px] text-amber-300">{cleanMsg}</p>}
        </Card>
      )}
      <Card>
        <h4 className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider mb-1.5">How match day works</h4>
        <ol className="text-[11px] text-slate-400 space-y-1 list-decimal pl-4">
          <li><b className="text-slate-200">Matches → New match</b> – players can join instantly.</li>
          <li>Open <b className="text-slate-200">Manage → Release room</b> to send Room ID/Password privately to joined players only.</li>
          <li>After the game: <b className="text-slate-200">Declare results</b> – prizes go to Winnings wallets.</li>
          <li>Match not happening? <b className="text-slate-200">Cancel & refund all</b> – everyone gets exactly what they paid, to the same wallets.</li>
        </ol>
      </Card>
    </div>
  );
};

export const AdminView: React.FC = () => {
  const { isAdmin, isStaff, can, staffCats, staffName, adminNeedsVerification, firebaseUser, resendVerification, refreshAuth, logout, goBack } = useApp();
  const visibleTabs = TABS.filter((t) => (t.perm === null ? isAdmin : can(t.perm)));
  const [tab, setTab] = useState<Tab>(isStaff && !isAdmin ? ((visibleTabs[0]?.id as Tab) || 'matches') : 'home');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  if (!isAdmin && !isStaff) {
    // Reached only by the admin e-mail whose address is not verified yet (App.tsx hides this screen from everyone else)
    return (
      <div className="flex-1 flex flex-col min-h-screen bg-[#050810]">
        <TopBar title="ADMIN VERIFICATION" showBack />
        <div className="p-5 space-y-4">
          <Card tone="warn" className="space-y-3 text-center">
            <MailWarning className="w-10 h-10 text-amber-400 mx-auto" />
            <h3 className="font-heading font-bold text-lg text-slate-100">Verify your email to unlock admin</h3>
            <p className="text-xs text-slate-400">
              For safety, admin access needs a <b>verified</b> email ({firebaseUser?.email}). Open the verification link sent to your inbox (check spam), then tap the button below.
            </p>
            <Btn full disabled={busy} onClick={async () => { setBusy(true); await refreshAuth(); setBusy(false); }}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} I verified – refresh</Btn>
            <Btn full tone="ghost" onClick={async () => { const r = await resendVerification(); toast.show(r.ok ? r.info || 'Sent.' : r.error || 'Failed', !r.ok); }}>Resend verification email</Btn>
            <Btn full tone="ghost" onClick={goBack}>Back</Btn>
          </Card>
        </div>
        {toast.node}
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#050810] pb-28 select-none">
      {isAdmin ? <TopBar title="SUPER ADMIN" showBack /> : null}
      <div className="px-4 pt-3 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/60 flex items-center justify-center shrink-0"><ShieldCheck className="w-5 h-5 text-emerald-300" /></div>
          <div className="min-w-0"><span className="text-sm font-bold text-slate-100 block leading-tight">{isAdmin ? 'Admin Console' : `Staff Panel • ${staffName}`}</span><span className="text-[10px] text-emerald-400 block truncate">{isAdmin ? `${firebaseUser?.email} • verified` : `${visibleTabs.length} section(s) allowed`}</span></div>
        </div>
        <button onClick={logout} className="text-slate-500 hover:text-red-400 p-2" aria-label="Logout"><LogOut className="w-4 h-4" /></button>
      </div>

      <div className="sticky top-0 z-30 bg-[#050810]/95 backdrop-blur px-4 py-3">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
          {visibleTabs.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold border transition-all ${tab === t.id && t.id === 'cats' ? 'bg-[#ffb800] text-slate-950 border-[#ffb800]' : tab === t.id ? 'bg-[#00d4f0] text-slate-950 border-[#00d4f0] shadow-[0_0_12px_rgba(0,212,240,0.4)]' : 'bg-[#0d1424] text-slate-400 border-[#1c2740]'}`}>
              {t.icon}{t.label}
            </button>
          ))}
        </div>
      </div>

      <DialogHost />
      <div className="px-4">
        {tab === 'home' && visibleTabs.some((t) => t.id === 'home') && <Overview go={setTab} />}
        {tab === 'matches' && visibleTabs.some((t) => t.id === 'matches') && <AdminMatches allowedGameIds={isAdmin ? undefined : staffCats} />}
        {tab === 'banners' && visibleTabs.some((t) => t.id === 'banners') && <AdminBanners />}
        {tab === 'links' && visibleTabs.some((t) => t.id === 'links') && <AdminLinks />}
        {tab === 'settings' && visibleTabs.some((t) => t.id === 'settings') && <AdminSettings />}
        {tab === 'cats' && visibleTabs.some((t) => t.id === 'cats') && <AdminCategories />}
        {tab === 'staff' && visibleTabs.some((t) => t.id === 'staff') && <AdminStaff />}
        {tab === 'money' && visibleTabs.some((t) => t.id === 'money') && <AdminMoney />}
        {tab === 'users' && visibleTabs.some((t) => t.id === 'users') && <AdminUsers />}
        {tab === 'duels' && visibleTabs.some((t) => t.id === 'duels') && <AdminChallenges />}
        {tab === 'grandleague' && visibleTabs.some((t) => t.id === 'grandleague') && <AdminGrandLeague />}
        {tab === 'store' && visibleTabs.some((t) => t.id === 'store') && <AdminStore />}
        {tab === 'draw' && visibleTabs.some((t) => t.id === 'draw') && <AdminLuckyDraw />}
        {tab === 'promo' && visibleTabs.some((t) => t.id === 'promo') && <AdminPromos />}
        {tab === 'push' && visibleTabs.some((t) => t.id === 'push') && <AdminBroadcast />}
      </div>
    </div>
  );
};
