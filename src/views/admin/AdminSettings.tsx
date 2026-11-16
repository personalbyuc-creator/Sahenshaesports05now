import React, { useEffect, useState } from 'react';
import { Gift, Crown, Wallet, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { adminSaveReferralConfig, adminSaveBonusConfig, adminSaveVipConfig, adminSaveWithdrawalConfig } from '../../services/admin';
import { NumInput } from '../../components/NumInput';
import { ReferralConfig, BonusConfig, VipConfig } from '../../types';
import { Card, Btn, Field, inputCls, useToast } from './ui';

export const AdminSettings: React.FC = () => {
  const { referralConfig, bonusConfig, vipConfig, withdrawalConfig } = useApp();
  const [wTax, setWTax] = useState<number>(withdrawalConfig.instantTaxPercent);
  useEffect(() => setWTax(withdrawalConfig.instantTaxPercent), [withdrawalConfig]);
  const [b, setB] = useState<BonusConfig>(bonusConfig);
  const [v, setV] = useState<VipConfig>(vipConfig);
  const [benefitsText, setBenefitsText] = useState(vipConfig.benefits.join('\n'));
  useEffect(() => setB(bonusConfig), [bonusConfig]);
  useEffect(() => {
    setV(vipConfig);
    setBenefitsText(vipConfig.benefits.join('\n'));
  }, [vipConfig]);
  const [c, setC] = useState<ReferralConfig>(referralConfig);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => setC(referralConfig), [referralConfig]);

  const save = async () => {
    setBusy(true);
    const r = await adminSaveReferralConfig(c);
    setBusy(false);
    toast.show(r.ok ? 'Referral settings saved.' : r.error || 'Failed', !r.ok);
  };

  const saveBonus = async () => {
    setBusy(true);
    const r = await adminSaveBonusConfig(b);
    setBusy(false);
    toast.show(r.ok ? 'Bonus settings saved.' : r.error || 'Failed', !r.ok);
  };
  const saveWithdrawal = async () => {
    setBusy(true);
    const r = await adminSaveWithdrawalConfig({ instantTaxPercent: wTax });
    setBusy(false);
    toast.show(r.ok ? 'Instant withdrawal tax saved.' : r.error || 'Failed', !r.ok);
  };
  const saveVip = async () => {
    setBusy(true);
    const r = await adminSaveVipConfig({ ...v, benefits: benefitsText.split('\n') });
    setBusy(false);
    toast.show(r.ok ? 'VIP settings saved.' : r.error || 'Failed', !r.ok);
  };

  return (
    <div className="space-y-3">
      <Card className="space-y-3">
        <h3 className="font-heading font-bold text-sm text-slate-100 uppercase tracking-wider flex items-center gap-2"><Zap className="w-4 h-4 text-amber-400" /> Instant withdrawal tax</h3>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Tax taken from <b>Instant</b> withdrawals (paid in 1-2 hours). Standard withdrawals stay free and VIP players never pay it. The database enforces this %, so a player cannot send a lower fee.
        </p>
        <Field label="Instant tax % (0 - 20)"><NumInput className={inputCls} value={wTax} onChange={(e) => setWTax(Number(e.target.value))} /></Field>
        <Btn full disabled={busy} onClick={saveWithdrawal}>{busy ? 'Saving…' : 'Save instant tax'}</Btn>
      </Card>

      <Card className="space-y-3">
        <h3 className="font-heading font-bold text-sm text-slate-100 uppercase tracking-wider flex items-center gap-2"><Wallet className="w-4 h-4 text-amber-400" /> Bonus wallet</h3>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Free money (signup, referral, codes, spin & scratch) goes to the <b>Bonus wallet</b>. When a player joins a match, the Bonus wallet pays up to the % below of the entry fee, the rest comes from Deposit, then Winnings.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Signup bonus (Coins) (0 = off)"><NumInput className={inputCls} value={b.signupAmount} onChange={(e) => setB({ ...b, signupAmount: Number(e.target.value) })} /></Field>
          <Field label="Bonus % of entry fee"><NumInput className={inputCls} value={b.matchPct} onChange={(e) => setB({ ...b, matchPct: Number(e.target.value) })} /></Field>
        </div>
        <Btn full disabled={busy} onClick={saveBonus}>{busy ? 'Saving…' : 'Save bonus settings'}</Btn>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-heading font-bold text-sm text-slate-100 uppercase tracking-wider flex items-center gap-2"><Crown className="w-4 h-4 text-yellow-400" /> VIP pass</h3>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-300"><input type="checkbox" checked={v.enabled} onChange={(e) => setV({ ...v, enabled: e.target.checked })} /> ON</label>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">Players buy the pass from their wallet (Deposit first, then Winnings). Price and days are taken from here.</p>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Weekly price (Coins)"><NumInput className={inputCls} value={v.weeklyPrice} onChange={(e) => setV({ ...v, weeklyPrice: Number(e.target.value) })} /></Field>
          <Field label="Weekly days"><NumInput decimal={false} className={inputCls} value={v.weeklyDays} onChange={(e) => setV({ ...v, weeklyDays: Number(e.target.value) })} /></Field>
          <Field label="Monthly price (Coins)"><NumInput className={inputCls} value={v.monthlyPrice} onChange={(e) => setV({ ...v, monthlyPrice: Number(e.target.value) })} /></Field>
          <Field label="Monthly days"><NumInput decimal={false} className={inputCls} value={v.monthlyDays} onChange={(e) => setV({ ...v, monthlyDays: Number(e.target.value) })} /></Field>
        </div>
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/5 p-2.5 space-y-2">
          <span className="text-[11px] font-bold text-yellow-300 uppercase tracking-wider block">VIP perks (percent, editable)</span>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Tournament entry discount %"><NumInput className={inputCls} value={v.entryDiscountPct} onChange={(e) => setV({ ...v, entryDiscountPct: Number(e.target.value) })} /></Field>
            <Field label="Deposit extra bonus %"><NumInput className={inputCls} value={v.depositBonusPct} onChange={(e) => setV({ ...v, depositBonusPct: Number(e.target.value) })} /></Field>
            <Field label="Withdraw tax cut %"><NumInput className={inputCls} value={v.taxDiscountPct} onChange={(e) => setV({ ...v, taxDiscountPct: Number(e.target.value) })} /></Field>
          </div>
          <p className="text-[10px] text-slate-400 leading-relaxed">Example: 5 / 5 / 100 → VIP pays 5% less on every entry fee, gets 5% extra in the Deposit wallet on every deposit, and pays no instant-withdrawal tax (100 = tax fully removed, 50 = half the tax). 0 turns that perk off.</p>
        </div>
        <Field label="Benefits shown to players (one per line)"><textarea rows={5} className={inputCls} value={benefitsText} onChange={(e) => setBenefitsText(e.target.value)} /></Field>
        <p className="text-[10px] text-amber-300/80">The app itself enforces: the three % perks above, 40 Coins minimum withdrawal, VIP crown/tag and Admin Contact unlock (the perks are added to the VIP page automatically). Only list other benefits if you give them manually.</p>
        <Btn full disabled={busy} onClick={saveVip}>{busy ? 'Saving…' : 'Save VIP settings'}</Btn>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-heading font-bold text-sm text-slate-100 uppercase tracking-wider flex items-center gap-2"><Gift className="w-4 h-4 text-cyan-400" /> Referral rewards</h3>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-300"><input type="checkbox" checked={c.enabled} onChange={(e) => setC({ ...c, enabled: e.target.checked })} /> ON</label>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          A new player who joins with a friend’s code gets the <b>welcome bonus</b> at once (Bonus wallet). The friend who invited gets the <b>referrer reward</b> only after the new player has deposited the minimum AND joined the required match(es).
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Welcome bonus (Coins) (new player)"><NumInput className={inputCls} value={c.welcomeAmount} onChange={(e) => setC({ ...c, welcomeAmount: Number(e.target.value) })} /></Field>
          <Field label="Referrer reward (Coins)"><NumInput className={inputCls} value={c.referrerReward} onChange={(e) => setC({ ...c, referrerReward: Number(e.target.value) })} /></Field>
          <Field label="Min deposit (Coins) by new player"><NumInput className={inputCls} value={c.minDeposit} onChange={(e) => setC({ ...c, minDeposit: Number(e.target.value) })} /></Field>
          <Field label="Matches to join"><NumInput decimal={false} className={inputCls} value={c.minMatches} onChange={(e) => setC({ ...c, minMatches: Number(e.target.value) })} /></Field>
        </div>
        <Btn full disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save referral settings'}</Btn>
      </Card>
      {toast.node}
    </div>
  );
};
