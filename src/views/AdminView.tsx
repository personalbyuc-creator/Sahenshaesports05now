import React, { useState } from 'react';
import { ShieldCheck, MailWarning, Swords, Wallet, Users, Trophy, Store, Gift, Ticket, Bell, LayoutDashboard, Loader2, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useChallenge } from '../context/ChallengeContext';
import { TopBar } from '../components/TopBar';
import { Stat, Card, Btn, useToast } from './admin/ui';
import { AdminMatches } from './admin/AdminMatches';
import { AdminMoney, useMoneyQueues } from './admin/AdminMoney';
import { AdminUsers } from './admin/AdminUsers';
import { AdminChallenges } from './admin/AdminChallenges';
import { AdminStore } from './admin/AdminStore';
import { AdminLuckyDraw, AdminPromos, AdminBroadcast } from './admin/AdminExtras';

type Tab = 'home' | 'matches' | 'money' | 'users' | 'duels' | 'store' | 'draw' | 'promo' | 'push';

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'home', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'matches', label: 'Matches', icon: <Trophy className="w-4 h-4" /> },
  { id: 'money', label: 'Money', icon: <Wallet className="w-4 h-4" /> },
  { id: 'users', label: 'Players', icon: <Users className="w-4 h-4" /> },
  { id: 'duels', label: 'Duels', icon: <Swords className="w-4 h-4" /> },
  { id: 'store', label: 'Store', icon: <Store className="w-4 h-4" /> },
  { id: 'draw', label: 'Lucky Draw', icon: <Gift className="w-4 h-4" /> },
  { id: 'promo', label: 'Codes', icon: <Ticket className="w-4 h-4" /> },
  { id: 'push', label: 'Broadcast', icon: <Bell className="w-4 h-4" /> },
];

const Overview: React.FC<{ go: (t: Tab) => void }> = ({ go }) => {
  const { matches } = useApp();
  const { challenges } = useChallenge();
  const { deposits, withdrawals } = useMoneyQueues();
  const pd = deposits.filter((d) => d.status === 'pending');
  const pw = withdrawals.filter((w) => w.status === 'pending');
  const live = matches.filter((m) => m.status === 'upcoming' || m.status === 'ongoing');
  const disputes = challenges.filter((c) => c.status === 'DISPUTED').length;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5">
        <Stat label="Active matches" value={live.length} />
        <Stat label="Players joined" value={live.reduce((s, m) => s + (m.filledSlots || 0), 0)} color="text-cyan-400" />
        <Stat label="Deposits to verify" value={pd.length} color={pd.length ? 'text-amber-400' : 'text-slate-300'} sub={pd.length ? `₹${pd.reduce((s, d) => s + d.amount, 0)} waiting` : 'all clear'} />
        <Stat label="Withdrawals to pay" value={pw.length} color={pw.length ? 'text-amber-400' : 'text-slate-300'} sub={pw.length ? `₹${pw.reduce((s, w) => s + w.netAmount, 0)} to send` : 'all clear'} />
      </div>
      {(pd.length > 0 || pw.length > 0) && <Btn full tone="amber" onClick={() => go('money')}>Open money queue</Btn>}
      {disputes > 0 && <Btn full tone="danger" onClick={() => go('duels')}>⚠️ {disputes} challenge dispute(s)</Btn>}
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
  const { isAdmin, adminNeedsVerification, firebaseUser, resendVerification, refreshAuth, logout, goBack } = useApp();
  const [tab, setTab] = useState<Tab>('home');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  if (!isAdmin) {
    // Reached only by the admin e-mail whose address is not verified yet (App.tsx hides this screen from everyone else)
    return (
      <div className="flex-1 flex flex-col min-h-screen bg-[#060b09]">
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
    <div className="flex-1 flex flex-col min-h-screen bg-[#060b09] pb-28 select-none">
      <TopBar title="SUPER ADMIN" showBack />
      <div className="px-4 pt-3 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/60 flex items-center justify-center shrink-0"><ShieldCheck className="w-5 h-5 text-emerald-300" /></div>
          <div className="min-w-0"><span className="text-sm font-bold text-slate-100 block leading-tight">Admin Console</span><span className="text-[10px] text-emerald-400 block truncate">{firebaseUser?.email} • verified</span></div>
        </div>
        <button onClick={logout} className="text-slate-500 hover:text-red-400 p-2" aria-label="Logout"><LogOut className="w-4 h-4" /></button>
      </div>

      <div className="sticky top-0 z-30 bg-[#060b09]/95 backdrop-blur px-4 py-3">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold border transition-all ${tab === t.id ? 'bg-[#10e5a5] text-slate-950 border-[#10e5a5] shadow-[0_0_12px_rgba(16,229,165,0.35)]' : 'bg-[#0a1411] text-slate-400 border-slate-800'}`}>
              {t.icon}{t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4">
        {tab === 'home' && <Overview go={setTab} />}
        {tab === 'matches' && <AdminMatches />}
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
