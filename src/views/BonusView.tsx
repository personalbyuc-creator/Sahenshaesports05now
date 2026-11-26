import React from 'react';
import { Gift, Info, ArrowDownLeft, ArrowUpRight, Undo2, Ticket, Users, Disc } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TopBar } from '../components/TopBar';
import { formatTs } from '../utils/format';
import type { BonusSource } from '../types';
import { Coin } from '../components/Coin';

const SOURCE_LABEL: Record<BonusSource, string> = {
  signup: 'Signup bonus',
  referral_welcome: 'Referral – joined with a code',
  referral_reward: 'Referral – friend played',
  code: 'Gift code',
  spin: 'Spin to Win',
  scratch: 'Scratch Card',
  admin: 'Added by admin',
  match_entry: 'Used in a tournament',
  match_refund: 'Returned (match cancelled)',
  prediction: 'Fan Prediction reward',
};

/** Bonus wallet: how much bonus the player has, how it was earned and where it was used. */
export const BonusView: React.FC = () => {
  const { bonusBalance, bonusConfig, bonusEntries, referralConfig, navigateTo } = useApp();
  const pct = bonusConfig.matchPct;
  const earned = bonusEntries.filter((e) => e.kind === 'credit').reduce((s, e) => s + e.amount, 0);
  const used = bonusEntries.filter((e) => e.kind === 'used').reduce((s, e) => s + e.amount, 0) - bonusEntries.filter((e) => e.kind === 'refund').reduce((s, e) => s + e.amount, 0);
  const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

  const ways: { icon: React.ReactNode; title: string; sub: string; go?: () => void }[] = [
    ...(bonusConfig.signupAmount > 0 ? [{ icon: <Gift className="w-4 h-4" />, title: `Signup bonus ${fmt(bonusConfig.signupAmount)} Coins`, sub: 'Given once to every new account.' }] : []),
    ...(referralConfig.enabled
      ? [
          { icon: <Users className="w-4 h-4" />, title: `Referral ${fmt(referralConfig.welcomeAmount)} Coins + ${fmt(referralConfig.referrerReward)} Coins`, sub: `Friend gets ${fmt(referralConfig.welcomeAmount)} Coins when joining with your code. You get ${fmt(referralConfig.referrerReward)} Coins after your friend deposits ${fmt(referralConfig.minDeposit)} Coins and plays.`, go: () => navigateTo('refer_earn') },
        ]
      : []),
    { icon: <Ticket className="w-4 h-4" />, title: 'Gift codes', sub: 'Redeem a gift code in Wallet → Redeem Gift Code.', go: () => navigateTo('wallet') },
    { icon: <Disc className="w-4 h-4" />, title: 'Spin to Win & Scratch Card', sub: 'Free prizes are added to your Bonus wallet.', go: () => navigateTo('earn') },
  ];

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#060b09] pb-28 select-none">
      <TopBar title="BONUS WALLET" showBack />
      <div className="px-4 pt-4 space-y-4">
        {/* Balance */}
        <div className="rounded-3xl bg-gradient-to-br from-[#2a1a05] to-[#1a1206] border border-amber-500/50 p-5 shadow-[0_0_20px_rgba(245,158,11,0.15)]">
          <span className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">Bonus balance</span>
          <div className="flex items-baseline gap-1 mt-1">
            <Coin />
            <span className="font-cyber font-black text-4xl text-amber-100">{bonusBalance.toFixed(2)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-amber-500/20 text-xs">
            <div><span className="text-[10px] uppercase font-bold text-slate-400 block">Total earned</span><span className="font-bold text-emerald-400"><Coin />{fmt(earned)}</span></div>
            <div><span className="text-[10px] uppercase font-bold text-slate-400 block">Used in matches</span><span className="font-bold text-slate-200"><Coin />{fmt(Math.max(0, used))}</span></div>
          </div>
        </div>

        {/* How it works */}
        <div className="rounded-2xl bg-[#091512] border border-slate-800 p-4 space-y-2">
          <h3 className="flex items-center gap-2 text-[11px] font-bold text-cyan-400 uppercase tracking-wider"><Info className="w-4 h-4" /> How bonus works</h3>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc pl-4 leading-relaxed">
            <li>When you join a tournament, up to <b className="text-amber-300">{pct}%</b> of the entry fee is paid from your Bonus wallet (e.g. 50 Coins entry → up to <Coin />{fmt((50 * pct) / 100)} bonus).</li>
            <li>The rest is paid from your <b>Deposit</b> wallet. If Deposit is empty, it is paid from <b>Winnings</b>.</li>
            <li>No bonus? The full fee is simply taken from Deposit, then Winnings.</li>
            <li>If a match is cancelled, the bonus you used comes back to the Bonus wallet.</li>
            <li>Bonus cannot be withdrawn – it is only for entry fees.</li>
          </ul>
        </div>

        {/* Ways to get bonus */}
        <div className="space-y-2">
          <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Ways to get free bonus</h3>
          {ways.map((w, i) => (
            <button key={i} onClick={w.go} disabled={!w.go} className="w-full text-left bg-[#08120f] border border-slate-800/80 rounded-2xl px-3.5 py-3 flex items-start gap-3 disabled:cursor-default">
              <span className="w-8 h-8 rounded-full bg-amber-500/15 text-amber-300 flex items-center justify-center shrink-0">{w.icon}</span>
              <span className="min-w-0">
                <span className="text-sm font-semibold text-slate-200 block">{w.title}</span>
                <span className="text-[11px] text-slate-400 block leading-snug">{w.sub}</span>
              </span>
            </button>
          ))}
        </div>

        {/* History */}
        <div className="space-y-2">
          <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Bonus history</h3>
          {bonusEntries.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6 bg-[#08120f] border border-slate-800 rounded-2xl">No bonus activity yet.</p>
          ) : (
            bonusEntries.map((e) => (
              <div key={e.id} className="bg-[#091512] border border-slate-800/80 rounded-xl p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${e.kind === 'used' ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                    {e.kind === 'used' ? <ArrowUpRight className="w-4 h-4" /> : e.kind === 'refund' ? <Undo2 className="w-4 h-4" /> : <ArrowDownLeft className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-semibold text-slate-200 truncate">{e.title}</h4>
                    <span className="text-[10px] text-slate-400 block truncate">{SOURCE_LABEL[e.source] || 'Bonus'} • {formatTs(e.createdAt)}</span>
                  </div>
                </div>
                <span className={`text-xs font-bold font-mono shrink-0 ${e.kind === 'used' ? 'text-slate-300' : 'text-emerald-400'}`}>
                  {e.kind === 'used' ? '-' : '+'}<Coin />{fmt(e.amount)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
