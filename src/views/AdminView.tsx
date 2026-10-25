import React, { useState } from 'react';
import { ShieldCheck, MailWarning, Swords, Wallet, Users, Trophy, Store, Gift, Ticket, Bell, LayoutDashboard, Loader2, LogOut, Layers, ShieldHalf } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useChallenge } from '../context/ChallengeContext';
import { TopBar } from '../components/TopBar';
import { Stat, Card, Btn, useToast, DialogHost } from './admin/ui';
import { useDbValue } from '../hooks/useDb';
import { AdminCategories } from './admin/AdminCategories';
import { AdminStaff } from './admin/AdminStaff';
import { auth } from '../config/firebase';
import { formatTs } from '../utils/format';
import { AdminMatches } from './admin/AdminMatches';
import { AdminMoney, useMoneyQueues } from './admin/AdminMoney';
import { AdminUsers } from './admin/AdminUsers';
import { AdminChallenges } from './admin/AdminChallenges';
import { AdminStore } from './admin/AdminStore';
import { AdminLuckyDraw, AdminPromos, AdminBroadcast } from './admin/AdminExtras';

type Tab = 'home' | 'cats' | 'staff' | 'matches' | 'money' | 'users' | 'duels' | 'store' | 'draw' | 'promo' | 'push';

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'home', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'matches', label: 'Matches', icon: <Trophy className="w-4 h-4" /> },
  { id: 'cats', label: 'Categories', icon: <Layers className="w-4 h-4" /> },
  { id: 'staff', label: 'Staff', icon: <ShieldHalf className="w-4 h-4" /> },
  { id: 'money', label: 'Money', icon: <Wallet className="w-4 h-4" /> },
  { id: 'users', label: 'Players', icon: <Users className="w-4 h-4" /> },
  { id: 'duels', label: 'Duels', icon: <Swords className="w-4 h-4" /> },
  { id: 'store', label: 'Store', icon: <Store className="w-4 h-4" /> },
  { id: 'draw', label: 'Lucky Draw', icon: <Gift className="w-4 h-4" /> },
  { id: 'promo', label: 'Codes', icon: <Ticket className="w-4 h-4" /> },
  { id: 'push', label: 'Broadcast', icon: <Bell className="w-4 h-4" /> },
];

const Overview: React.FC<{ go: (t: Tab) => void }> = ({ go }) => {
  const { matches, games } = useApp();
  const { challenges } = useChallenge();
  const usersCount = Object.keys(useDbValue<Record<string, any>>('users').data || {}).length;
  const cleanup = useDbValue<{ at?: number; deleted?: Record<string, number> }>('config/cleanup').data;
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
  const { deposits, withdrawals } = useMoneyQueues();
  const pd = deposits.filter((d) => d.status === 'pending');
  const pw = withdrawals.filter((w) => w.status === 'pending');
  const live = matches.filter((m) => m.status === 'upcoming' || m.status === 'ongoing');
  const disputes = challenges.filter((c) => c.status === 'DISPUTED').length;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5">
        <Stat label="Total users" value={usersCount} color="text-cyan-400" />
        <Stat label="Categories" value={games.length} color="text-amber-400" />
        <Stat label="Active matches" value={live.length} />
        <Stat label="Players joined" value={live.reduce((s, m) => s + (m.filledSlots || 0), 0)} color="text-cyan-400" />
        <Stat label="Deposits to verify" value={pd.length} color={pd.length ? 'text-amber-400' : 'text-slate-300'} sub={pd.length ? `₹${pd.reduce((s, d) => s + d.amount, 0)} waiting` : 'all clear'} />
        <Stat label="Withdrawals to pay" value={pw.length} color={pw.length ? 'text-amber-400' : 'text-slate-300'} sub={pw.length ? `₹${pw.reduce((s, w) => s + w.netAmount, 0)} to send` : 'all clear'} />
      </div>
      {(pd.length > 0 || pw.length > 0) && <Btn full tone="amber" onClick={() => go('money')}>Open money queue</Btn>}
      {disputes > 0 && <Btn full tone="danger" onClick={() => go('duels')}>⚠️ {disputes} challenge dispute(s)</Btn>}
      <Card className="space-y-2">
        <h4 className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider">Auto cleanup (keeps the database light)</h4>
        <p className="text-[11px] text-slate-400 leading-relaxed">Every night old notifications (24 h), wallet history & admin logs (7 days) and old finished payment records (30 days) are deleted. Matches and results are never deleted.</p>
        <p className="text-[11px] text-slate-500">Last cleanup: {cleanup?.at ? formatTs(cleanup.at) : 'not run yet'}{cleanup?.deleted ? ` • removed ${Object.values(cleanup.deleted).reduce((a, b) => a + b, 0)} records` : ''}</p>
        <Btn full tone="ghost" disabled={cleaning} onClick={runCleanup}>{cleaning && <Loader2 className="w-4 h-4 animate-spin" />} Clean now</Btn>
        {cleanMsg && <p className="text-[11px] text-amber-300">{cleanMsg}</p>}
      </Card>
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
  const { isAdmin, isStaff, staffCats, staffName, adminNeedsVerification, firebaseUser, resendVerification, refreshAuth, logout, goBack } = useApp();
  const [tab, setTab] = useState<Tab>(isStaff && !isAdmin ? 'matches' : 'home');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  if (!isAdmin && isStaff) {
    return (
      <div className="flex-1 flex flex-col min-h-screen bg-[#050810] pb-28 select-none">
        <div className="px-4 pt-4 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/60 flex items-center justify-center shrink-0"><ShieldCheck className="w-5 h-5 text-cyan-300" /></div>
            <div className="min-w-0"><span className="text-sm font-bold text-slate-100 block leading-tight">Staff Panel • {staffName}</span><span className="text-[10px] text-cyan-400 block truncate">{staffCats.length} categor{staffCats.length === 1 ? 'y' : 'ies'} assigned</span></div>
          </div>
          <button onClick={logout} className="text-slate-400 hover:text-red-400 p-2 flex items-center gap-1 text-[11px] font-bold" aria-label="Logout"><LogOut className="w-4 h-4" /> Logout</button>
        </div>
        <div className="px-4 pt-3"><AdminMatches allowedGameIds={staffCats} /></div>
        <DialogHost />
      </div>
    );
  }

  if (!isAdmin) {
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
      <TopBar title="SUPER ADMIN" showBack />
      <div className="px-4 pt-3 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/60 flex items-center justify-center shrink-0"><ShieldCheck className="w-5 h-5 text-emerald-300" /></div>
          <div className="min-w-0"><span className="text-sm font-bold text-slate-100 block leading-tight">Admin Console</span><span className="text-[10px] text-emerald-400 block truncate">{firebaseUser?.email} • verified</span></div>
        </div>
        <button onClick={logout} className="text-slate-500 hover:text-red-400 p-2" aria-label="Logout"><LogOut className="w-4 h-4" /></button>
      </div>

      <div className="sticky top-0 z-30 bg-[#050810]/95 backdrop-blur px-4 py-3">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold border transition-all ${tab === t.id && t.id === 'cats' ? 'bg-[#ffb800] text-slate-950 border-[#ffb800]' : tab === t.id ? 'bg-[#00d4f0] text-slate-950 border-[#00d4f0] shadow-[0_0_12px_rgba(0,212,240,0.4)]' : 'bg-[#0d1424] text-slate-400 border-[#1c2740]'}`}>
              {t.icon}{t.label}
            </button>
          ))}
        </div>
      </div>

      <DialogHost />
      <div className="px-4">
        {tab === 'home' && <Overview go={setTab} />}
        {tab === 'matches' && <AdminMatches />}
        {tab === 'cats' && <AdminCategories />}
        {tab === 'staff' && <AdminStaff />}
        {tab === 'money' && <AdminMoney />}
        {tab === 'users' && <AdminUsers />}
        {tab === 'duels' && <AdminChallenges />}
        {tab === 'store' && <AdminStore />}
        {tab === 'draw' && <AdminLuckyDraw />}
        {tab === 'promo' && <AdminPromos />}
        {tab === 'push' && <AdminBroadcast />}
      </div>
    </div>
  );
};
