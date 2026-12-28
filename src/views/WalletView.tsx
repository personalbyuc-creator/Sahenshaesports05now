import React, { useState, useEffect, useRef } from 'react';
import { Plus, Check, Fingerprint, Cpu, ArrowUpRight, ArrowDownLeft, ShieldCheck, History, Gift, ChevronRight } from 'lucide-react';
import { HomeBanners } from '../components/HomeBanners';
import { useApp } from '../context/AppContext';
import { formatTs } from '../utils/format';
import { NumInput } from '../components/NumInput';
import { minWithdrawalFor, calculateWithdrawalFee, dailyWithdrawLimitFor, startOfToday, WITHDRAW_LIMIT_NORMAL, WITHDRAW_LIMIT_VIP } from '../utils/rewards';
import type { PromoQuote } from '../types';
import { Coin } from '../components/Coin';
import { SHOW_MONEY } from '../config/features';

export const WalletView: React.FC = () => {
  const {
    depositBalance,
    winningsBalance,
    bonusBalance,
    totalBalance,
    vipActive,
    withdrawalConfig,
    vipConfig,
    navigateTo,
    transactions,
    startGatewayDeposit,
    checkGatewayOrder,
    gatewayOrders,
    gatewayNotice,
    clearGatewayNotice,
    withdrawFunds,
    deposits,
    withdrawals,
    redeemCode,
    checkPromo,
  } = useApp();

  const [giftCode, setGiftCode] = useState('');
  // History: show 50 at a time, "Load more" shows the next 50
  const TX_PAGE = 50;
  const [txVisible, setTxVisible] = useState(TX_PAGE);
  const [giftMsg, setGiftMsg] = useState<{ text: string; error?: boolean } | null>(null);

  // promo codes live INSIDE Deposit / Withdraw (never in Redeem). The quote is what the server says the code gives.
  const [depPromo, setDepPromo] = useState('');
  const [depQuote, setDepQuote] = useState<(PromoQuote & { forAmount: number }) | null>(null);
  const [depPromoMsg, setDepPromoMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [wdPromo, setWdPromo] = useState('');
  const [wdQuote, setWdQuote] = useState<(PromoQuote & { forAmount: number; forInstant: boolean }) | null>(null);
  const [wdPromoMsg, setWdPromoMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);

  // Modals
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [depositAmount, setDepositAmount] = useState<number>(0);
  const [depositMsg, setDepositMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [gatewayUrl, setGatewayUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const autoChecked = useRef<Set<string>>(new Set());

  // daily withdrawal limit: used / allowed (rejected requests do not count – same rule as the payment service)
  const withdrawLimit = dailyWithdrawLimitFor(vipActive);
  const withdrawUsed = withdrawals.filter((w) => w.status !== 'rejected' && Number(w.createdAt) >= startOfToday()).length;
  const withdrawFull = withdrawUsed >= withdrawLimit;

  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState<number>(0);
  const [withdrawMethod, setWithdrawMethod] = useState<'upi' | 'bank' | 'redeem'>('upi');
  const [wdWhatsapp, setWdWhatsapp] = useState('');
  const [wdTelegram, setWdTelegram] = useState('');
  const [payoutAddress, setPayoutAddress] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [isInstantWithdraw, setIsInstantWithdraw] = useState(false);
  const [withdrawMsg, setWithdrawMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const handleRedeemGift = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await redeemCode(giftCode);
    setGiftMsg({ text: res.message, error: !res.success });
    if (res.success) setGiftCode('');
    setTimeout(() => setGiftMsg(null), 3500);
  };

  const applyDepositPromo = async () => {
    if (promoBusy) return;
    if (!(depositAmount >= 10)) return setDepPromoMsg({ text: 'Enter the deposit amount first.', error: true });
    setPromoBusy(true);
    const q = await checkPromo(depPromo, 'deposit', depositAmount);
    setPromoBusy(false);
    if (!q.ok) {
      setDepQuote(null);
      return setDepPromoMsg({ text: q.message || 'Invalid promo code.', error: true });
    }
    setDepQuote({ ...q, forAmount: depositAmount });
    setDepPromoMsg({ text: q.mode === 'extra' ? `✅ Promo applied: you pay ${q.pay} Coins and get ${q.credit} Coins` : `✅ Promo applied: you pay only ${q.pay} Coins and get ${q.credit} Coins` });
  };

  const applyWithdrawPromo = async () => {
    if (promoBusy) return;
    if (!(withdrawAmount > 0)) return setWdPromoMsg({ text: 'Enter the withdrawal amount first.', error: true });
    setPromoBusy(true);
    const baseFee = calculateWithdrawalFee(withdrawAmount, isInstantWithdraw, vipActive, withdrawalConfig.instantTaxPercent, vipConfig.taxDiscountPct).fee;
    const q = await checkPromo(wdPromo, 'withdrawal', withdrawAmount, baseFee);
    setPromoBusy(false);
    if (!q.ok) {
      setWdQuote(null);
      return setWdPromoMsg({ text: q.message || 'Invalid promo code.', error: true });
    }
    setWdQuote({ ...q, forAmount: withdrawAmount, forInstant: isInstantWithdraw });
    setWdPromoMsg({ text: q.mode === 'extra' ? `✅ Promo applied: you get ${q.benefit} Coins extra → ${q.net} Coins total` : `✅ Promo applied: tax ${q.fee} Coins • you get ${q.net} Coins` });
  };

  // a quote only counts while the amount (and instant switch) are the same as when it was checked
  const depQuoteOk = !!depQuote && depQuote.forAmount === depositAmount;
  const wdQuoteOk = !!wdQuote && wdQuote.forAmount === withdrawAmount && wdQuote.forInstant === isInstantWithdraw;

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setDepositMsg(null);
    setGatewayUrl(null);
    const res = await startGatewayDeposit(depositAmount, depQuoteOk ? depPromo : '');
    if (res.success && res.popup) {
      // payment popup is open inside the app – free the button, the wallet updates by itself
      setBusy(false);
      setShowDepositModal(false);
      setDepositAmount(0);
      setDepPromo('');
      setDepQuote(null);
      setDepPromoMsg(null);
      return;
    }
    if (res.success) {
      if (res.paymentUrl) setGatewayUrl(res.paymentUrl);
      setDepositMsg({ text: res.message }); // page is navigating to the payment screen – keep the button locked
      setTimeout(() => setBusy(false), 8000); // (in case the player comes back with the browser back button)
      return;
    }
    setBusy(false);
    setDepositMsg({ text: res.message, error: true });
  };

  // online deposits that are still waiting for the gateway (last 3 hours)
  const pendingOnline = gatewayOrders
    .filter((o) => o.status === 'pending' && Date.now() - o.createdAt < 3 * 3600 * 1000)
    .sort((a, b) => b.createdAt - a.createdAt);

  const recheck = async (orderId: string) => {
    setCheckingId(orderId);
    await checkGatewayOrder(orderId); // the wallet / list update live from the database
    setCheckingId(null);
  };

  // if the webhook was missed (closed tab, slow network) the wallet still catches up when it is opened
  useEffect(() => {
    pendingOnline.slice(0, 3).forEach((o) => {
      if (autoChecked.current.has(o.id)) return;
      autoChecked.current.add(o.id);
      void checkGatewayOrder(o.id);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gatewayOrders.length]);

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await withdrawFunds(withdrawAmount, withdrawMethod, payoutAddress, isInstantWithdraw, ifsc, wdQuoteOk ? wdPromo : '', { whatsapp: wdWhatsapp, telegram: wdTelegram });
    setBusy(false);
    if (!res.success) {
      setWithdrawMsg({ text: res.message, error: true });
    } else {
      setWithdrawMsg({ text: res.message, error: false });
      setWdPromo('');
      setWdQuote(null);
      setWdPromoMsg(null);
      setWdWhatsapp('');
      setWdTelegram('');
      setTimeout(() => {
        setShowWithdrawModal(false);
        setWithdrawMsg(null);
      }, 1500);
    }
  };

  return (
    <div className="flex-1 flex flex-col px-4 pt-3 pb-28 space-y-5 select-none">
      <HomeBanners section="wallet" className="" />
      {/* WALLET Header matching Page 16 */}
      <div className="pt-1">
        <h1 className="font-heading font-black text-xl text-slate-100 tracking-wider uppercase">
          WALLET
        </h1>
      </div>

      {gatewayNotice && (
        <div className={`text-xs p-3 rounded-xl border flex justify-between gap-3 items-start ${gatewayNotice.error ? 'bg-red-950/60 border-red-500/50 text-red-300' : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'}`}>
          <span>{gatewayNotice.text}</span>
          <button onClick={clearGatewayNotice} className="font-bold shrink-0" aria-label="close">✕</button>
        </div>
      )}

      {/* Cyber Biometric Card matching Page 16 */}
      <div className="w-full rounded-3xl bg-[#091512] border border-emerald-950/80 p-5 shadow-2xl relative overflow-hidden">
        {/* Background Fingerprint Watermark matching screenshot */}
        <div className="absolute right-3 top-3 opacity-15 pointer-events-none">
          <Fingerprint className="w-32 h-32 text-slate-300 stroke-[1]" />
        </div>

        {/* Top: Microchip & Card details */}
        <div className="flex justify-between items-start relative z-10">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              AVAILABLE BALANCE
            </span>
            <div className="flex items-center gap-1 mt-0.5">
              <Coin size={30} />
              <span className="font-cyber font-black text-3xl text-slate-100 tracking-tight">
                {totalBalance.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Microchip icon matching screenshot top right */}
          <div className="w-9 h-7 rounded-md bg-[#132822] border border-emerald-500/40 flex items-center justify-center text-emerald-400">
            <Cpu className="w-5 h-5 stroke-[1.5]" />
          </div>
        </div>

        {/* Balance Breakdown: DEPOSIT, WINNINGS */}
        <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-slate-800/80 text-left relative z-10">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              DEPOSIT
            </span>
            <span className="font-cyber font-bold text-sm text-slate-100 block mt-0.5">
              <Coin />{depositBalance.toFixed(2)}
            </span>
          </div>

          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              WINNINGS
            </span>
            <span className="font-cyber font-bold text-sm text-emerald-400 block mt-0.5">
              <Coin />{winningsBalance.toFixed(2)}
            </span>
          </div>

          <button onClick={() => navigateTo('bonus')} className="text-left active:scale-95 transition-transform" aria-label="Open bonus wallet">
            <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block">
              BONUS
            </span>
            <span className="font-cyber font-bold text-sm text-amber-300 block mt-0.5">
              <Coin />{bonusBalance.toFixed(2)}
            </span>
          </button>
        </div>

        <button
          onClick={() => navigateTo('bonus')}
          className="relative z-10 mt-3 w-full flex items-center justify-between gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-200 active:scale-[0.98] transition-all"
        >
          <span className="flex items-center gap-1.5"><Gift className="w-3.5 h-3.5" /> Bonus pays a part of each entry fee • see how you got it</span>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
        </button>

        {/* 2 Buttons: + Deposit & ✓ Withdraw matching Page 16 */}
        {SHOW_MONEY && (<>
        <div className="grid grid-cols-2 gap-3 mt-5 relative z-10">
          <button
            onClick={() => {
              setDepositMsg(null);
              setShowDepositModal(true);
            }}
            className="py-3 px-4 rounded-xl bg-[#0e241e] hover:bg-[#13332a] border border-emerald-500/40 text-emerald-300 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition-all shadow-sm"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            <span>Deposit</span>
          </button>

          <button
            onClick={() => {
              setWithdrawMsg(null);
              setShowWithdrawModal(true);
            }}
            className="py-3 px-4 rounded-xl bg-[#0e241e] hover:bg-[#13332a] border border-cyan-500/40 text-cyan-300 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition-all shadow-sm"
          >
            <Check className="w-4 h-4 text-cyan-400" />
            <span>Withdraw</span>
          </button>
        </div>

        {/* Daily withdrawal limit: used / allowed */}
        <div className={`relative z-10 mt-3 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] ${withdrawFull ? 'bg-red-950/30 border-red-500/40 text-red-200' : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-100'}`}>
          <span className="flex flex-col leading-tight">
            <span className="font-bold uppercase tracking-wider">Daily withdrawal limit</span>
            <span className="text-[10px] opacity-80">
              {withdrawFull ? 'Limit reached – resets at midnight.' : vipActive ? `VIP: up to ${WITHDRAW_LIMIT_VIP} withdrawals per day.` : `Normal: ${WITHDRAW_LIMIT_NORMAL} per day • VIP: ${WITHDRAW_LIMIT_VIP} per day.`}
            </span>
          </span>
          <span className={`shrink-0 font-mono font-black text-base px-3 py-1 rounded-lg border ${withdrawFull ? 'border-red-400/60 text-red-300 bg-red-950/50' : 'border-cyan-400/60 text-cyan-200 bg-cyan-950/40'}`}>
            {withdrawUsed}/{withdrawLimit}
          </span>
        </div>
        </>)}
      </div>

      {/* Form 1: REDEEM CODE matching Page 16 */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-bold text-slate-400 tracking-wider uppercase block">
          REDEEM GIFT CODE <span className="text-slate-500 normal-case font-medium">(normal bonus)</span>
        </label>
        {giftMsg && (
          <div
            className={`text-xs p-2 rounded-xl border text-center ${
              giftMsg.error
                ? 'bg-red-950/60 border-red-500/50 text-red-300'
                : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
            }`}
          >
            {giftMsg.text}
          </div>
        )}
        <form onSubmit={handleRedeemGift} className="flex gap-2">
          <input
            type="text"
            value={giftCode}
            onChange={(e) => setGiftCode(e.target.value.toUpperCase())}
            placeholder="ENTER GIFT CODE"
            className="flex-1 bg-[#091512] border border-slate-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-slate-100 placeholder-slate-500 text-xs uppercase font-mono tracking-wider focus:outline-none"
          />
          <button
            type="submit"
            className="bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold px-6 py-3 rounded-xl text-xs uppercase tracking-wider shadow-[0_0_15px_rgba(16,229,165,0.3)] active:scale-95 transition-all"
          >
            Apply
          </button>
        </form>
      </div>

      {/* Online deposits waiting for the gateway */}
      {pendingOnline.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-[11px] font-bold text-amber-400 tracking-wider uppercase">⏳ Payment in progress</h3>
          {pendingOnline.map((o) => (
            <div key={o.id} className="bg-amber-950/20 border border-amber-500/30 rounded-xl p-3 flex justify-between items-center gap-2 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-amber-200 block">Deposit <Coin />{o.amount}</span>
                <span className="text-[10px] text-slate-400">{formatTs(o.createdAt)} • paid already? tap Check</span>
              </div>
              <button
                disabled={checkingId === o.id}
                onClick={() => recheck(o.id)}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/60 text-amber-200 text-[11px] font-bold shrink-0 disabled:opacity-60"
              >
                {checkingId === o.id ? 'Checking…' : 'Check status'}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Pending money requests */}
      {(deposits.some((d) => d.status === 'pending') || withdrawals.some((w) => w.status === 'pending')) && (
        <div className="space-y-2">
          <h3 className="text-[11px] font-bold text-amber-400 tracking-wider uppercase">⏳ Waiting for admin</h3>
          {deposits.filter((d) => d.status === 'pending').map((d) => (
            <div key={d.id} className="bg-amber-950/20 border border-amber-500/30 rounded-xl p-3 flex justify-between text-xs">
              <div>
                <span className="font-semibold text-amber-200 block">Deposit <Coin />{d.amount}</span>
                <span className="text-[10px] text-slate-400">UTR {d.utr} • {formatTs(d.createdAt)}</span>
              </div>
              <span className="text-[10px] font-bold text-amber-400 uppercase self-center">Verifying</span>
            </div>
          ))}
          {withdrawals.filter((w) => w.status === 'pending').map((w) => (
            <div key={w.id} className="bg-cyan-950/20 border border-cyan-500/30 rounded-xl p-3 flex justify-between text-xs">
              <div>
                <span className="font-semibold text-cyan-200 block">Withdrawal <Coin />{w.amount} → {w.address}</span>
                <span className="text-[10px] text-slate-400">{formatTs(w.createdAt)} • {w.isInstant ? 'Instant' : 'Standard'}</span>
              </div>
              <span className="text-[10px] font-bold text-cyan-400 uppercase self-center">Processing</span>
            </div>
          ))}
        </div>
      )}

      {/* Section: HISTORY matching Page 16 */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-emerald-400" />
            <h3 className="font-heading font-bold text-base text-slate-100 uppercase tracking-wider">
              HISTORY
            </h3>
          </div>
          <button
            onClick={() => alert(SHOW_MONEY ? 'Every deposit, prize, refund and withdrawal is recorded here.' : 'Every prize, bonus and refund is recorded here.')}
            className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold"
          >
            🔍 Check Status
          </button>
        </div>

        {/* Transactions List */}
        <div className="space-y-2">
          {transactions.slice(0, txVisible).map((txn, index) => (
            <div
              key={txn.id ? `${txn.id}-${index}` : index}
              className="bg-[#091512] border border-slate-800/80 rounded-xl p-3 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center ${
                    txn.isCredit
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-red-500/20 text-red-400'
                  }`}
                >
                  {txn.isCredit ? (
                    <ArrowDownLeft className="w-4 h-4" />
                  ) : (
                    <ArrowUpRight className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-slate-200">{txn.title}</h4>
                  <span className="text-[10px] text-slate-400">{txn.timestamp}</span>
                </div>
              </div>

              <div className="text-right">
                <span
                  className={`text-xs font-bold font-mono ${
                    txn.isCredit ? 'text-emerald-400' : 'text-slate-300'
                  }`}
                >
                  {txn.isCredit ? '+' : '-'}<Coin />{txn.amount}
                </span>
                <span className="text-[9px] text-emerald-500 block uppercase font-bold">
                  {txn.status}
                </span>
              </div>
            </div>
          ))}
        </div>

        {transactions.length > txVisible && (
          <button
            type="button"
            onClick={() => setTxVisible((v) => v + TX_PAGE)}
            className="w-full mt-3 min-h-[46px] rounded-xl border border-emerald-500/50 bg-emerald-500/10 text-emerald-300 text-sm font-bold active:scale-[0.98] transition-transform"
          >
            Load more ({Math.min(TX_PAGE, transactions.length - txVisible)} more · {transactions.length - txVisible} left)
          </button>
        )}
      </div>

      {/* Deposit Modal */}
      {showDepositModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs overflow-y-auto overscroll-contain p-4 flex" style={{ WebkitOverflowScrolling: 'touch' }}>
          <div className="w-full max-w-sm bg-[#091512] border border-emerald-500/50 rounded-2xl p-5 shadow-2xl space-y-4 m-auto">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-emerald-400">Add Cash</span>
                <h3 className="font-heading font-bold text-lg text-slate-100">Deposit Funds</h3>
              </div>
              <button
                onClick={() => setShowDepositModal(false)}
                className="text-slate-400 hover:text-slate-100 text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            {/* Quick Amount Chips */}
            <div className="grid grid-cols-4 gap-2">
              {[50, 100, 200, 500].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setDepositAmount(amt)}
                  className={`py-2 rounded-xl text-xs font-bold font-mono border transition-all ${
                    depositAmount === amt
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'bg-[#050c0a] border-slate-800 text-slate-300'
                  }`}
                >
                  <Coin />{amt}
                </button>
              ))}
            </div>

            <form onSubmit={handleDepositSubmit} className="space-y-3">
              {depositMsg && (
                <div className={`text-xs p-2.5 rounded-xl border text-center ${depositMsg.error ? 'bg-red-950/60 border-red-500/50 text-red-300' : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'}`}>
                  {depositMsg.text}
                </div>
              )}
              <div>
                <label className="text-[11px] font-bold text-slate-400 block mb-1">AMOUNT (Coins)</label>
                <NumInput
                  
                  min="10"
                  max="50000"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(Number(e.target.value))}
                  className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono text-base font-bold"
                />
              </div>

              {vipActive && vipConfig.depositBonusPct > 0 && (
                <div className="rounded-xl border border-yellow-400/50 bg-yellow-500/10 px-3 py-2 text-[11px] font-semibold text-yellow-200">
                  👑 VIP bonus: +{vipConfig.depositBonusPct}% extra on this deposit
                  {depositAmount >= 10 ? ` = +${Math.round(depositAmount * vipConfig.depositBonusPct) / 100} Coins added to your Deposit wallet` : ''}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-400 block">PROMO CODE (optional)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={depPromo}
                    onChange={(e) => {
                      setDepPromo(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''));
                      setDepQuote(null);
                      setDepPromoMsg(null);
                    }}
                    placeholder="ENTER PROMO CODE"
                    className="flex-1 min-w-0 bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono text-xs uppercase tracking-wider"
                  />
                  <button
                    type="button"
                    disabled={promoBusy || !depPromo.trim()}
                    onClick={applyDepositPromo}
                    className="px-4 rounded-xl bg-amber-500/20 border border-amber-400/60 text-amber-200 text-[11px] font-bold uppercase disabled:opacity-50"
                  >
                    {promoBusy ? '…' : 'Apply'}
                  </button>
                </div>
                {depPromoMsg && (
                  <p className={`text-[11px] ${depPromoMsg.error ? 'text-red-300' : 'text-emerald-300'}`}>{depPromoMsg.text}</p>
                )}
              </div>

              <div className="bg-[#050c0a] border border-emerald-500/30 rounded-xl p-3 space-y-1">
                <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block">Instant UPI payment</span>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Tap Pay → pay with any UPI app on the secure page → you come back here and <Coin />{depQuoteOk ? depQuote!.credit : depositAmount || 0} is added to your
                  Deposit wallet automatically. No UTR needed.
                </p>
              </div>

              <button
                type="submit"
                disabled={busy || !(depositAmount >= 10 && depositAmount <= 50000)}
                className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] disabled:opacity-60 text-slate-950 font-bold py-3 rounded-xl text-sm uppercase tracking-wider active:scale-95 shadow-[0_0_15px_rgba(16,229,165,0.4)]"
              >
                {busy ? 'Opening payment…' : `Pay ${depQuoteOk ? depQuote!.pay : depositAmount || 0} Coins${depQuoteOk && depQuote!.mode === 'discount' ? ` (you get ${depQuote!.credit} Coins)` : depQuoteOk ? ` (you get ${depQuote!.credit} Coins)` : ''}`}
              </button>

              {gatewayUrl && (
                <a
                  href={gatewayUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-center w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold py-3 px-2 rounded-xl text-xs uppercase tracking-wider shadow-lg animate-pulse"
                >
                  👉 Tap Here to Open Payment Gateway
                </a>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Withdraw Modal */}
      {showWithdrawModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs overflow-y-auto overscroll-contain p-4 flex" style={{ WebkitOverflowScrolling: 'touch' }}>
          <div className="w-full max-w-sm bg-[#091512] border border-cyan-500/50 rounded-2xl p-5 shadow-2xl space-y-4 m-auto">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-cyan-400">Withdraw Winnings</span>
                <h3 className="font-heading font-bold text-lg text-slate-100">Instant Payout</h3>
              </div>
              <button
                onClick={() => setShowWithdrawModal(false)}
                className="text-slate-400 hover:text-slate-100 text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="bg-[#050c0a] p-3 rounded-xl border border-slate-800 text-xs flex justify-between">
              <span className="text-slate-400">Available Winnings:</span>
              <span className="font-bold text-emerald-400 font-mono"><Coin />{winningsBalance.toFixed(2)}</span>
            </div>

            <div className={`p-3 rounded-xl border text-xs flex items-center justify-between ${withdrawFull ? 'bg-red-950/40 border-red-500/40' : 'bg-[#050c0a] border-slate-800'}`}>
              <span className="text-slate-400">Today's withdrawals (limit):</span>
              <span className={`font-bold font-mono ${withdrawFull ? 'text-red-300' : 'text-cyan-300'}`}>{withdrawUsed}/{withdrawLimit}</span>
            </div>
            {withdrawFull && (
              <p className="text-[11px] text-red-300 text-center">
                {vipActive ? `You used all ${withdrawLimit} withdrawals for today. Try again tomorrow.` : `Normal players can withdraw ${WITHDRAW_LIMIT_NORMAL} time per day. Buy VIP to withdraw ${WITHDRAW_LIMIT_VIP} times per day.`}
              </p>
            )}


            {withdrawMsg && (
              <div
                className={`text-xs p-2.5 rounded-xl border text-center ${
                  withdrawMsg.error
                    ? 'bg-red-950/60 border-red-500/50 text-red-300'
                    : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                }`}
              >
                {withdrawMsg.text}
              </div>
            )}

            <form onSubmit={handleWithdrawSubmit} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-400 block mb-1">
                  AMOUNT TO WITHDRAW (Coins) (Min <Coin />{minWithdrawalFor(vipActive)}{vipActive ? ' • VIP' : ''})
                </label>
                <NumInput
                  
                  min="50"
                  max={winningsBalance}
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(Number(e.target.value))}
                  className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono text-base font-bold"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-400 block mb-1">
                  PAYOUT METHOD
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setWithdrawMethod('upi');
                      setPayoutAddress('');
                      setIfsc('');
                    }}
                    className={`py-2 text-xs font-bold rounded-xl border ${
                      withdrawMethod === 'upi'
                        ? 'border-cyan-400 bg-cyan-950/60 text-cyan-300'
                        : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    UPI ID
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWithdrawMethod('bank');
                      setPayoutAddress('');
                      setIfsc('');
                    }}
                    className={`py-2 text-xs font-bold rounded-xl border ${
                      withdrawMethod === 'bank'
                        ? 'border-cyan-400 bg-cyan-950/60 text-cyan-300'
                        : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    Bank Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWithdrawMethod('redeem');
                      setPayoutAddress('');
                      setIfsc('');
                    }}
                    className={`py-2 text-xs font-bold rounded-xl border ${
                      withdrawMethod === 'redeem'
                        ? 'border-pink-400 bg-pink-950/50 text-pink-300'
                        : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    Redeem Code
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-400 block mb-1">
                  {withdrawMethod === 'upi' ? 'UPI ID' : withdrawMethod === 'bank' ? 'Bank Account Number' : 'E-MAIL (redeem code will be sent here)'}
                </label>
                <input
                  type={withdrawMethod === 'redeem' ? 'email' : 'text'}
                  required
                  value={payoutAddress}
                  placeholder={withdrawMethod === 'redeem' ? 'you@gmail.com' : undefined}
                  onChange={(e) => setPayoutAddress(e.target.value)}
                  className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono text-sm"
                />
              </div>

              {withdrawMethod === 'redeem' && (
                <div className="space-y-3 rounded-xl border border-pink-500/30 bg-pink-950/20 p-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-400 block mb-1">WHATSAPP NUMBER</label>
                    <input type="tel" inputMode="numeric" required maxLength={15} value={wdWhatsapp} onChange={(e) => setWdWhatsapp(e.target.value.replace(/[^0-9+]/g, ''))} placeholder="e.g. 9876543210" className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono text-sm" />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-400 block mb-1">TELEGRAM USERNAME <span className="text-slate-500 font-normal">(optional)</span></label>
                    <input type="text" maxLength={33} value={wdTelegram} onChange={(e) => setWdTelegram(e.target.value.replace(/[^A-Za-z0-9_@]/g, ''))} placeholder="@username" className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono text-sm" />
                  </div>
                </div>
              )}

              {withdrawMethod === 'bank' && (
                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">IFSC CODE</label>
                  <input
                    type="text"
                    required
                    maxLength={11}
                    value={ifsc}
                    onChange={(e) => setIfsc(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="e.g. SBIN0001234"
                    className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono text-sm tracking-wider"
                  />
                </div>
              )}

              {/* Instant Withdrawal Speed Option ("14- withdrawal amount me koi bhi charges na lage instant withdrawal on karne per lage option daal dena") */}
              <div className="bg-[#040907] border border-slate-800 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-200 block">⚡ Instant Express Payout</span>
                    <span className="text-[10px] text-slate-400 block">1-2 hour transfer speed</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsInstantWithdraw(!isInstantWithdraw)}
                    className={`w-12 h-6 rounded-full p-0.5 transition-colors ${
                      isInstantWithdraw ? 'bg-amber-500' : 'bg-slate-800'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-slate-950 transition-transform ${
                        isInstantWithdraw ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="border-t border-slate-800/80 pt-2 flex justify-between text-[11px]">
                  <span className="text-slate-400">Tax:</span>
                  {isInstantWithdraw && vipActive ? (
                    <span className="font-bold text-yellow-300 font-mono">
                      {(() => {
                        const c = calculateWithdrawalFee(withdrawAmount, true, true, withdrawalConfig.instantTaxPercent, vipConfig.taxDiscountPct);
                        return c.fee > 0 ? `👑 VIP ${c.ratePercent}% (${c.fee.toFixed(2)} Coins) • You get ${c.netAmount.toFixed(2)} Coins` : '0 Coins (👑 VIP – no tax)';
                      })()}
                    </span>
                  ) : isInstantWithdraw ? (
                    <span className="font-bold text-amber-400 font-mono">
                      {calculateWithdrawalFee(withdrawAmount, true, false, withdrawalConfig.instantTaxPercent).ratePercent}% (<Coin />{calculateWithdrawalFee(withdrawAmount, true, false, withdrawalConfig.instantTaxPercent).fee.toFixed(2)}) • You get <Coin />{calculateWithdrawalFee(withdrawAmount, true, false, withdrawalConfig.instantTaxPercent).netAmount.toFixed(2)}
                    </span>
                  ) : (
                    <span className="font-bold text-emerald-400 font-mono">
                      0 Coins tax • Standard 4-6 hrs (max 24 hrs)
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-400 block">PROMO CODE (optional)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={wdPromo}
                    onChange={(e) => {
                      setWdPromo(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''));
                      setWdQuote(null);
                      setWdPromoMsg(null);
                    }}
                    placeholder="ENTER PROMO CODE"
                    className="flex-1 min-w-0 bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono text-xs uppercase tracking-wider"
                  />
                  <button
                    type="button"
                    disabled={promoBusy || !wdPromo.trim()}
                    onClick={applyWithdrawPromo}
                    className="px-4 rounded-xl bg-amber-500/20 border border-amber-400/60 text-amber-200 text-[11px] font-bold uppercase disabled:opacity-50"
                  >
                    {promoBusy ? '…' : 'Apply'}
                  </button>
                </div>
                {wdPromoMsg && (
                  <p className={`text-[11px] ${wdPromoMsg.error ? 'text-red-300' : 'text-emerald-300'}`}>{wdPromoMsg.text}</p>
                )}
                {wdPromo.trim() && !wdQuoteOk && !wdPromoMsg && (
                  <p className="text-[11px] text-amber-300">Tap Apply to use this code (it is not applied yet).</p>
                )}
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={withdrawFull || busy}
                  className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold py-3 rounded-xl text-sm uppercase tracking-wider active:scale-95 shadow-[0_0_15px_rgba(16,229,165,0.4)] disabled:opacity-50 disabled:shadow-none"
                >
                  {withdrawFull ? `Daily limit reached (${withdrawUsed}/${withdrawLimit})` : busy ? "Processing…" : `Confirm Withdrawal of ${withdrawAmount} Coins`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
