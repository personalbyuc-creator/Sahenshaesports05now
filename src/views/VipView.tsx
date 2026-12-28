import React, { useState } from 'react';
import { Gem, Sparkles, Check, ShieldCheck, Crown, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SHOW_MONEY } from '../config/features';
import { TopBar } from '../components/TopBar';
import type { VipPlan } from '../services/vip';
import { Coin } from '../components/Coin';
import { WITHDRAW_LIMIT_NORMAL, WITHDRAW_LIMIT_VIP } from '../utils/rewards';

/** VIP Membership: benefits + weekly / monthly pass. Prices and days are set by the admin; the amount is cut from the wallet. */
export const VipView: React.FC = () => {
  const { vipConfig, vipActive, vipDaysLeft, user, depositBalance, winningsBalance, buyVip } = useApp();
  const [plan, setPlan] = useState<VipPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const spendable = Math.round((depositBalance + winningsBalance) * 100) / 100;
  const plans: { id: VipPlan; label: string; price: number; days: number }[] = [
    { id: 'weekly', label: 'WEEKLY', price: vipConfig.weeklyPrice, days: vipConfig.weeklyDays },
    { id: 'monthly', label: 'MONTHLY', price: vipConfig.monthlyPrice, days: vipConfig.monthlyDays },
  ];
  const chosen = plans.find((p) => p.id === plan) || null;
  // perks whose % the admin sets (a perk set to 0 is hidden)
  const perks: { icon: string; title: string; text: string }[] = [
    vipConfig.entryDiscountPct > 0 && { icon: '🏆', title: `${vipConfig.entryDiscountPct}% OFF tournament entry`, text: 'Every tournament entry fee is cheaper for VIP players.' },
    SHOW_MONEY && vipConfig.depositBonusPct > 0 && { icon: '💰', title: `${vipConfig.depositBonusPct}% EXTRA on every deposit`, text: 'Bonus is added to your Deposit wallet on top of what you pay.' },
    SHOW_MONEY && { icon: '💸', title: `${WITHDRAW_LIMIT_VIP} withdrawals per day`, text: `VIP players can withdraw ${WITHDRAW_LIMIT_VIP} times a day. Normal players: ${WITHDRAW_LIMIT_NORMAL} per day.` },
    SHOW_MONEY && vipConfig.taxDiscountPct > 0 && { icon: '⚡', title: vipConfig.taxDiscountPct >= 100 ? '0% tax on Instant withdrawal' : `${vipConfig.taxDiscountPct}% less tax on Instant withdrawal`, text: vipConfig.taxDiscountPct >= 100 ? 'VIP never pays the instant-withdrawal tax.' : 'VIP pays a smaller instant-withdrawal tax.' },
  ].filter(Boolean) as { icon: string; title: string; text: string }[];

  const buy = async () => {
    if (!chosen || busy) return;
    if (spendable < chosen.price) {
      setMsg({ text: `Not enough balance. You need ${chosen.price} Coins in your Deposit / Winnings wallet (you have ${spendable} Coins). Bonus money cannot buy VIP.`, error: true });
      return;
    }
    if (!window.confirm(`Buy ${chosen.label.toLowerCase()} VIP pass for ${chosen.price} Coins? The amount will be cut from your wallet.`)) return;
    setBusy(true);
    setMsg(null);
    const r = await buyVip(chosen.id);
    setBusy(false);
    setMsg({ text: r.message, error: !r.success });
    if (r.success) setPlan(null);
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#07060d] pb-28 select-none">
      <TopBar title="VIP MEMBERSHIP" showBack />

      <div className="px-4 pt-6 space-y-5">
        {/* Hero */}
        <div className="flex flex-col items-center text-center">
          <div className="relative">
            <div className="absolute inset-0 blur-2xl bg-yellow-400/30 rounded-full" />
            <Gem className="relative w-20 h-20 text-yellow-400 drop-shadow-[0_0_14px_rgba(250,204,21,0.8)]" strokeWidth={1.6} />
          </div>
          <h1 className="mt-3 font-heading font-black text-3xl bg-gradient-to-r from-yellow-300 via-amber-400 to-orange-500 bg-clip-text text-transparent">VIP Membership</h1>
          <p className="text-sm text-slate-400 mt-1 max-w-[280px]">Premium access for players who want the full experience.</p>
          {vipActive && (
            <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-yellow-500/15 border border-yellow-400/70 text-yellow-300 text-xs font-bold">
              <Crown className="w-4 h-4" /> VIP ACTIVE{vipDaysLeft > 0 ? ` • ${vipDaysLeft} day${vipDaysLeft === 1 ? '' : 's'} left` : ''}
            </div>
          )}
        </div>

        {/* Benefits */}
        <div className="rounded-3xl border border-yellow-500/70 bg-gradient-to-b from-[#1b1236] to-[#2a1456] p-4 shadow-[0_0_25px_rgba(234,179,8,0.15)]">
          <h2 className="flex items-center gap-2 font-heading font-black text-lg text-yellow-300 mb-1">
            <Sparkles className="w-5 h-5" /> VIP Benefits
          </h2>
          {perks.length > 0 && (
            <div className="grid gap-2 mt-2 mb-1">
              {perks.map((p) => (
                <div key={p.title} className="flex items-center gap-3 rounded-2xl border border-yellow-400/40 bg-yellow-500/10 px-3 py-2.5">
                  <span className="text-2xl">{p.icon}</span>
                  <div className="min-w-0"><span className="block text-[13px] font-black text-yellow-200">{p.title}</span><span className="block text-[11px] text-slate-300 leading-snug">{p.text}</span></div>
                </div>
              ))}
            </div>
          )}
          <ul>
            {vipConfig.benefits.map((b, i) => (
              <li key={i} className="flex items-start gap-3 py-3 border-b border-white/10 last:border-b-0 text-[13px] font-semibold text-slate-100">
                <Check className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Choose pass */}
        <div className="rounded-3xl border border-white/10 bg-[#101018] p-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-heading font-black text-xl text-slate-100">Choose Your Pass</h2>
              <p className="text-xs text-slate-500 mt-0.5">Price is controlled by Admin.</p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-xs font-bold text-yellow-400">Wallet: </span>
              <span className="text-sm font-black text-slate-100"><Coin />{spendable}</span>
            </div>
          </div>

          {!vipConfig.enabled ? (
            <p className="text-xs text-amber-300 bg-amber-950/30 border border-amber-500/30 rounded-xl p-3 text-center">VIP pass is not available right now. Please check again later.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {plans.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setPlan(p.id);
                    setMsg(null);
                  }}
                  className={`text-left rounded-2xl border p-3.5 transition-all active:scale-95 ${plan === p.id ? 'border-yellow-400 bg-yellow-500/10 shadow-[0_0_14px_rgba(250,204,21,0.25)]' : 'border-white/10 bg-[#17171f]'}`}
                >
                  <span className="text-[11px] font-bold tracking-wider text-slate-400 block">{p.label}</span>
                  <span className="font-heading font-black text-2xl text-slate-100 block mt-1"><Coin />{p.price}</span>
                  <span className="text-xs text-slate-500 block mt-0.5">{p.days} days</span>
                </button>
              ))}
            </div>
          )}

          {msg && (
            <div className={`text-xs p-2.5 rounded-xl border text-center ${msg.error ? 'bg-red-950/60 border-red-500/50 text-red-300' : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'}`}>{msg.text}</div>
          )}

          {SHOW_MONEY && (
          <div className="rounded-xl border border-yellow-400/40 bg-yellow-500/10 px-3 py-2 text-center text-[12px] font-bold text-yellow-200">
            💸 Withdrawal limit: Normal players {WITHDRAW_LIMIT_NORMAL} per day • VIP {WITHDRAW_LIMIT_VIP} per day
          </div>
          )}

          <button
            onClick={buy}
            disabled={!chosen || busy || !vipConfig.enabled}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-500 text-slate-950 font-black text-sm flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98] transition-all"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            {busy ? 'Please wait…' : vipActive ? 'Extend VIP Pass' : 'Buy VIP Pass'}
          </button>
          <p className="text-center text-xs text-slate-500">
            {chosen ? `${chosen.price} Coins will be cut from your wallet (Deposit first, then Winnings).${vipActive ? ' Days are added to your current pass.' : ''}` : 'Select a plan to continue.'}
          </p>
          {user?.name && vipActive && <p className="text-center text-[11px] text-yellow-400/80">👑 {user.name}</p>}
        </div>
      </div>
    </div>
  );
};
