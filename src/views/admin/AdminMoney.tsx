import React, { useMemo, useState } from 'react';
import { Check, X, Copy, ArrowDownToLine, ArrowUpFromLine, Zap, Loader2 } from 'lucide-react';
import { useDbValue } from '../../hooks/useDb';
import { DepositRequest, WithdrawalRequest } from '../../types';
import { adminApproveDeposit, adminRejectDeposit, adminMarkWithdrawalPaid, adminRejectWithdrawal } from '../../services/payments';
import { formatTs, relativeTime } from '../../utils/format';
import { Card, Badge, Btn, Empty, useToast, askConfirm, askPrompt, SearchBox, matchesQuery } from './ui';
import { NumInput } from '../../components/NumInput';
import { Coin } from '../../components/Coin';

const flatten2 = <T,>(val: Record<string, Record<string, T>> | null): T[] =>
  Object.values(val || {}).flatMap((inner) => Object.values(inner || {})) as T[];

export const useMoneyQueues = () => {
  const dep = useDbValue<Record<string, Record<string, DepositRequest>>>('depositRequests');
  const wd = useDbValue<Record<string, Record<string, WithdrawalRequest>>>('withdrawals');
  const deposits = useMemo(() => flatten2(dep.data).sort((a, b) => b.createdAt - a.createdAt), [dep.data]);
  const withdrawals = useMemo(() => flatten2(wd.data).filter((w: any) => w.status !== 'creating').sort((a, b) => b.createdAt - a.createdAt), [wd.data]);
  return { deposits, withdrawals, error: dep.error || wd.error };
};

const Copy1: React.FC<{ text: string }> = ({ text }) => (
  <button onClick={() => navigator.clipboard.writeText(text).catch(() => {})} className="text-slate-500 hover:text-emerald-400 p-0.5" aria-label="copy"><Copy className="w-3.5 h-3.5" /></button>
);

export const AdminMoney: React.FC = () => {
  const { deposits, withdrawals, error } = useMoneyQueues();
  const toast = useToast();
  const [sub, setSub] = useState<'deposits' | 'withdrawals'>('deposits');
  const [busy, setBusy] = useState<string | null>(null);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [q, setQ] = useState('');

  const pendingD = deposits.filter((d) => d.status === 'pending');
  const pendingW = withdrawals.filter((w) => w.status === 'pending');
  const searching = q.trim().length > 0;
  const depHit = (d: DepositRequest) => matchesQuery(q, d.name, d.email, d.utr, d.amount, d.id, d.status);
  const wdHit = (w: WithdrawalRequest) => matchesQuery(q, w.name, w.email, w.address, w.whatsapp, w.telegram, (w as any).ifsc, w.amount, w.netAmount, w.id, w.status, w.method);
  const shownPendingD = pendingD.filter(depHit);
  const shownPendingW = pendingW.filter(wdHit);
  const histD = deposits.filter((d) => d.status !== 'pending').filter(depHit).slice(0, searching ? 60 : 15);
  const histW = withdrawals.filter((w) => w.status !== 'pending').filter(wdHit).slice(0, searching ? 60 : 15);

  const run = async (id: string, fn: () => Promise<{ ok: boolean; error?: string }>, okMsg: string) => {
    setBusy(id);
    const r: any = await fn();
    setBusy(null);
    r.ok ? toast.show(okMsg) : toast.show(r.error, true);
  };

  return (
    <div className="space-y-3">
      {error && <Card tone="bad"><p className="text-xs text-red-300">Cannot read requests: {error}. Publish database.rules.json and log in with the verified admin email.</p></Card>}
      <div className="flex bg-[#0a1411] border border-slate-800 rounded-xl p-0.5">
        <button onClick={() => { setSub('deposits'); setQ(''); }} className={`flex-1 py-2 text-[11px] font-bold rounded-lg flex items-center justify-center gap-1.5 ${sub === 'deposits' ? 'bg-[#10e5a5] text-slate-950' : 'text-slate-400'}`}><ArrowDownToLine className="w-3.5 h-3.5" /> Deposits ({pendingD.length})</button>
        <button onClick={() => { setSub('withdrawals'); setQ(''); }} className={`flex-1 py-2 text-[11px] font-bold rounded-lg flex items-center justify-center gap-1.5 ${sub === 'withdrawals' ? 'bg-[#10e5a5] text-slate-950' : 'text-slate-400'}`}><ArrowUpFromLine className="w-3.5 h-3.5" /> Withdrawals ({pendingW.length})</button>
      </div>

      <SearchBox value={q} onChange={setQ} placeholder={sub === 'deposits' ? 'Search name, email, UTR, amount…' : 'Search name, email, UPI / account, amount…'} />

      {sub === 'deposits' && (
        <>
          {shownPendingD.length === 0 ? <Empty text={searching ? 'No pending deposit matches your search.' : 'No deposit requests waiting. 🎉'} /> : shownPendingD.map((d) => (
            <Card key={d.id} tone="warn" className="space-y-2.5">
              <div className="flex justify-between items-start">
                <div className="min-w-0">
                  <h4 className="font-bold text-sm text-slate-100 truncate">{d.name}</h4>
                  <span className="text-[11px] text-slate-400 block truncate">{d.email}</span>
                  <span className="text-[10px] text-slate-500">{formatTs(d.createdAt)} • {relativeTime(d.createdAt)}</span>
                </div>
                <span className="text-xl font-black font-mono text-emerald-400"><Coin />{d.amount}</span>
              </div>
              <div className="bg-[#050c0a] border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
                <span className="text-slate-400">UTR</span>
                <span className="font-mono font-bold text-amber-300 flex items-center gap-1.5">{d.utr}<Copy1 text={d.utr} /></span>
              </div>
              <p className="text-[10px] text-slate-500">Check this UTR in your bank/UPI app first. Credit exactly what you received.</p>
              <div className="flex gap-2 items-center">
                <NumInput  className="w-24 bg-[#050c0a] border border-slate-700 rounded-xl px-2 py-2 text-xs font-mono text-slate-100" value={amounts[d.id] ?? d.amount} onChange={(e) => setAmounts({ ...amounts, [d.id]: e.target.value })} />
                <Btn small full disabled={busy === d.id} onClick={() => run(d.id, () => adminApproveDeposit(d, Number(amounts[d.id] ?? d.amount)), `${amounts[d.id] ?? d.amount} Coins credited to ${d.name}.`)}>{busy === d.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Approve</Btn>
                <Btn small tone="danger" disabled={busy === d.id} onClick={async () => { const n = await askPrompt('Reason for rejecting (shown to player):', 'Payment not received'); if (n !== null) run(d.id, () => adminRejectDeposit(d, n), 'Deposit rejected.'); }}><X className="w-3.5 h-3.5" /></Btn>
              </div>
            </Card>
          ))}
          <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider pt-1">Recent history</h4>
          {histD.map((d) => (
            <div key={d.id} className="flex items-center justify-between bg-[#08120f] border border-slate-800 rounded-xl px-3 py-2 text-xs">
              <div className="min-w-0"><span className="font-semibold text-slate-200 block truncate">{d.name} • <Coin />{d.amount}</span><span className="text-[10px] text-slate-500 font-mono block">{d.utr}</span><span className="text-[10px] text-slate-500 block">🕒 {formatTs(d.createdAt)}{d.resolvedAt ? ` • done ${formatTs(d.resolvedAt)}` : ''}</span></div>
              <Badge color={d.status === 'approved' ? 'green' : 'red'}>{d.status}</Badge>
            </div>
          ))}
        </>
      )}

      {sub === 'withdrawals' && (
        <>
          {shownPendingW.length === 0 ? <Empty text={searching ? 'No pending withdrawal matches your search.' : 'No withdrawals waiting. 🎉'} /> : shownPendingW.map((w) => (
            <Card key={w.id} tone="warn" className="space-y-2.5">
              <div className="flex justify-between items-start">
                <div className="min-w-0">
                  <h4 className="font-bold text-sm text-slate-100 truncate flex items-center gap-1.5">{w.name} {w.isInstant && <Badge color="amber"><Zap className="w-3 h-3 mr-0.5" />Instant</Badge>}</h4>
                  <span className="text-[11px] text-slate-400 block truncate">{w.email}</span>
                  <span className="text-[10px] text-slate-500">{formatTs(w.createdAt)} • {relativeTime(w.createdAt)}</span>
                </div>
                <div className="text-right">
                  <span className="text-[9px] text-slate-500 uppercase block">Pay</span>
                  <span className="text-xl font-black font-mono text-cyan-300"><Coin />{w.netAmount}</span>
                  {w.fee > 0 && <span className="text-[10px] text-slate-500 block">(<Coin />{w.amount} − <Coin />{w.fee} tax)</span>}
                  {w.promoCode && <span className="text-[10px] text-amber-300 block">🏷️ Promo {w.promoCode}: {w.promoMode === 'extra' ? `+${w.promoBenefit} Coins extra` : `${w.promoBenefit} Coins off tax`}</span>}
                </div>
              </div>
              <div className="bg-[#050c0a] border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
                <span className="text-slate-400 uppercase">{w.method === 'redeem' ? 'REDEEM CODE • E-MAIL' : w.method}</span>
                <span className="font-mono font-bold text-slate-100 flex items-center gap-1.5">{w.address}<Copy1 text={w.address} /></span>
              </div>
              {w.method === 'redeem' && (
                <>
                  <div className="bg-[#050c0a] border border-pink-500/30 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
                    <span className="text-slate-400 uppercase">WhatsApp</span>
                    <span className="font-mono font-bold text-pink-200 flex items-center gap-1.5">{w.whatsapp || '-'}{w.whatsapp && <Copy1 text={w.whatsapp} />}</span>
                  </div>
                  <div className="bg-[#050c0a] border border-pink-500/30 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
                    <span className="text-slate-400 uppercase">Telegram</span>
                    <span className="font-mono font-bold text-pink-200 flex items-center gap-1.5">{w.telegram || 'not given'}{w.telegram && <Copy1 text={w.telegram} />}</span>
                  </div>
                </>
              )}
              {(w as any).ifsc && (
                <div className="bg-[#050c0a] border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
                  <span className="text-slate-400 uppercase">IFSC</span>
                  <span className="font-mono font-bold text-amber-300 flex items-center gap-1.5">{(w as any).ifsc}<Copy1 text={(w as any).ifsc} /></span>
                </div>
              )}
              <div className="flex gap-2">
                <Btn small full tone="cyan" disabled={busy === w.id} onClick={async () => { const ref = await askPrompt(`Mark ${w.netAmount} Coins as PAID to ${w.address}${(w as any).ifsc ? ' (IFSC ' + (w as any).ifsc + ')' : ''}.\nOptional payout reference / UTR:`, ''); if (ref !== null) run(w.id, () => adminMarkWithdrawalPaid(w, ref), 'Marked as paid. Player notified.'); }}>{busy === w.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Mark paid</Btn>
                <Btn small tone="danger" disabled={busy === w.id} onClick={async () => { const n = await askPrompt('Reject and refund ' + w.amount + ' Coins to the player\'s Winnings wallet. Reason:', 'Invalid payout details'); if (n !== null) run(w.id, () => adminRejectWithdrawal(w, n), 'Rejected – money returned to player.'); }}>Reject & refund</Btn>
              </div>
            </Card>
          ))}
          <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider pt-1">Recent history</h4>
          {histW.map((w) => (
            <div key={w.id} className="flex items-center justify-between bg-[#08120f] border border-slate-800 rounded-xl px-3 py-2 text-xs">
              <div className="min-w-0"><span className="font-semibold text-slate-200 block truncate">{w.name} • <Coin />{w.amount}</span><span className="text-[10px] text-slate-500 font-mono truncate block">{w.address}</span><span className="text-[10px] text-slate-500 block">🕒 {formatTs(w.createdAt)}{w.resolvedAt ? ` • done ${formatTs(w.resolvedAt)}` : ''}</span></div>
              <Badge color={w.status === 'paid' ? 'green' : 'red'}>{w.status}</Badge>
            </div>
          ))}
        </>
      )}
      {toast.node}
    </div>
  );
};
