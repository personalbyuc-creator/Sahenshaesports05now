import React from 'react';
import { Megaphone, X, Sparkles, Trophy } from 'lucide-react';
import { SHOW_MONEY } from '../config/features';

interface AnnouncementsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AnnouncementsModal: React.FC<AnnouncementsModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-sm bg-[#091512] border border-emerald-500/60 rounded-3xl p-5 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
        <div className="flex justify-between items-center border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-emerald-400" />
            <h3 className="font-heading font-bold text-lg text-slate-100 uppercase">
              Announcements
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 text-lg font-bold p-1"
          >
            ✕
          </button>
        </div>

        <div className="space-y-3 text-xs overflow-y-auto pr-1">
          <div className="bg-[#050c0a] border border-emerald-500/30 rounded-2xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-emerald-400 uppercase text-[10px] bg-emerald-950/60 px-2 py-0.5 rounded">
                🔥 Mega Event
              </span>
              <span className="text-[10px] text-slate-400">Today</span>
            </div>
            <h4 className="font-bold text-slate-100 text-sm">
              Weekend 50,000 Coins Grand Championship!
            </h4>
            <p className="text-slate-300 text-xs">
              Registrations now live in the HH Matches tab. Minimum entry 20 Coins with 15 Coins per-kill bounty and 15,000 Coins pool for 1st place!
            </p>
          </div>

          <div className="bg-[#050c0a] border border-slate-800 rounded-2xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-yellow-400 uppercase text-[10px] bg-yellow-950/60 px-2 py-0.5 rounded">
                🎁 Redeem Code
              </span>
              <span className="text-[10px] text-slate-400">Yesterday</span>
            </div>
            <h4 className="font-bold text-slate-100 text-sm">
              Redeem codes for free cash
            </h4>
            <p className="text-slate-300 text-xs">
              Go to your Wallet tab → Redeem Gift Code and enter a gift code from the admin to get a free bonus.{SHOW_MONEY ? ' Promo codes work inside Deposit / Withdraw.' : ''}
            </p>
          </div>

          <div className="bg-[#050c0a] border border-slate-800 rounded-2xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-cyan-400 uppercase text-[10px] bg-cyan-950/60 px-2 py-0.5 rounded">
                ⚡ Anti-Cheat
              </span>
              <span className="text-[10px] text-slate-400">2 days ago</span>
            </div>
            <h4 className="font-bold text-slate-100 text-sm">
              Anti-Cheat Engine 4.2 Deployed
            </h4>
            <p className="text-slate-300 text-xs">
              Automatic screen recording verification and hardware UID checks have been enforced for all prize matches.
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase tracking-wider"
        >
          Got It
        </button>
      </div>
    </div>
  );
};
