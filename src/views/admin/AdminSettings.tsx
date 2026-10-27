import React, { useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { adminSaveReferralConfig } from '../../services/admin';
import { NumInput } from '../../components/NumInput';
import { ReferralConfig } from '../../types';
import { Card, Btn, Field, inputCls, useToast } from './ui';

export const AdminSettings: React.FC = () => {
  const { referralConfig } = useApp();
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

  return (
    <div className="space-y-3">
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-heading font-bold text-sm text-slate-100 uppercase tracking-wider flex items-center gap-2"><Gift className="w-4 h-4 text-cyan-400" /> Referral rewards</h3>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-300"><input type="checkbox" checked={c.enabled} onChange={(e) => setC({ ...c, enabled: e.target.checked })} /> ON</label>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          A new player who joins with a friend’s code gets the <b>welcome cash</b> at once (Deposit wallet). The friend who invited gets the <b>referrer reward</b> only after the new player has deposited the minimum AND joined the required match(es).
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Welcome cash ₹ (new player)"><NumInput className={inputCls} value={c.welcomeAmount} onChange={(e) => setC({ ...c, welcomeAmount: Number(e.target.value) })} /></Field>
          <Field label="Referrer reward ₹"><NumInput className={inputCls} value={c.referrerReward} onChange={(e) => setC({ ...c, referrerReward: Number(e.target.value) })} /></Field>
          <Field label="Min deposit ₹ by new player"><NumInput className={inputCls} value={c.minDeposit} onChange={(e) => setC({ ...c, minDeposit: Number(e.target.value) })} /></Field>
          <Field label="Matches to join"><NumInput decimal={false} className={inputCls} value={c.minMatches} onChange={(e) => setC({ ...c, minMatches: Number(e.target.value) })} /></Field>
        </div>
        <Btn full disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save referral settings'}</Btn>
      </Card>
      {toast.node}
    </div>
  );
};
