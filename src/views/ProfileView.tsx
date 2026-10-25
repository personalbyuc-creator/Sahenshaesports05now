import React, { useState } from 'react';
import {
  Crown,
  PlayCircle,
  Gift,
  Palette,
  MessageSquare,
  Headphones,
  Bot,
  Info,
  ShieldAlert,
  ShieldCheck,
  LogOut,
  ChevronRight,
  Lock,
  Sparkles,
  Check,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ProfileView: React.FC = () => {
  const { user, logout, navigateTo, isAdmin, adminNeedsVerification, isStaff } = useApp();

  const [activeModal, setActiveModal] = useState<string | null>(null);

  return (
    <div className="flex-1 flex flex-col px-4 pt-3 pb-28 space-y-4 select-none">
      {/* Top VIP Membership Banner matching Page 17 */}
      <div className="w-full rounded-3xl bg-[#091512] border-2 border-yellow-500/80 p-5 shadow-[0_0_20px_rgba(234,179,8,0.2)] relative overflow-hidden">
        <div className="flex justify-between items-start">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-yellow-400 uppercase tracking-widest block">
              PREMIUM MEMBERSHIP
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-yellow-400">💎</span>
              <h2 className="font-heading font-black text-xl text-slate-100 tracking-wide">
                VIP Membership
              </h2>
            </div>
            <p className="text-xs text-slate-300 max-w-[210px] leading-relaxed">
              Unlock premium profile, themes and support.
            </p>
          </div>

          <div className="px-3 py-1 rounded-full bg-yellow-500/20 border border-yellow-400 text-yellow-300 font-bold text-xs uppercase tracking-wider">
            VIP
          </div>
        </div>

        <button
          onClick={() => setActiveModal('vip')}
          className="mt-4 w-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold py-3 px-4 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(16,229,165,0.4)] active:scale-95 transition-all"
        >
          <Sparkles className="w-4 h-4" />
          <span>View VIP Benefits & Plans</span>
        </button>
      </div>

      {/* Menu Options List matching Page 17 & 18 */}
      <div className="space-y-2 pt-1">
        {/* 1. App Tutorials */}
        <button
          onClick={() => setActiveModal('tutorials')}
          className="w-full bg-[#08120f] hover:bg-[#0c1a16] border border-slate-800/80 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
              <PlayCircle className="w-4 h-4 fill-cyan-400 text-transparent" />
            </div>
            <span className="text-sm font-semibold text-slate-200">App Tutorials</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500" />
        </button>

        {/* 2. Refer & Earn */}
        <button
          onClick={() => navigateTo('refer_earn')}
          className="w-full bg-[#08120f] hover:bg-[#0c1a16] border border-slate-800/80 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Gift className="w-4 h-4" />
            </div>
            <span className="text-sm font-semibold text-slate-200">Refer & Earn</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500" />
        </button>

        {/* 3. Themes and Language */}
        <button
          onClick={() => setActiveModal('themes')}
          className="w-full bg-[#08120f] hover:bg-[#0c1a16] border border-slate-800/80 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-teal-500/20 text-teal-400 flex items-center justify-center">
              <Palette className="w-4 h-4" />
            </div>
            <span className="text-sm font-semibold text-slate-200">Themes and Language</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500" />
        </button>

        {/* 4. Admin Contact (VIP NEEDED) matching screenshot */}
        <button
          onClick={() => setActiveModal('admin_contact')}
          className="w-full bg-[#08120f] hover:bg-[#0c1a16] border border-slate-800/80 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
              <MessageSquare className="w-4 h-4" />
            </div>
            <span className="text-sm font-semibold text-slate-200">Admin Contact</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-yellow-500/10 border border-yellow-500/70 text-yellow-400 text-[10px] font-bold tracking-wider">
            <Lock className="w-3 h-3 text-cyan-400" />
            <span>VIP NEEDED</span>
          </div>
        </button>

        {/* 5. Help & Support */}
        <a
          href="https://t.me/sahenshaesports05"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full bg-[#08120f] hover:bg-[#0c1a16] border border-slate-800/80 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Headphones className="w-4 h-4" />
            </div>
            <div>
              <span className="text-sm font-semibold text-slate-200 block">Help & Support</span>
              <span className="text-[10px] text-emerald-400/90 font-mono block">Telegram: @sahenshaesports05</span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500" />
        </a>

        {/* 6. Ask Queries to AI */}
        <button
          onClick={() => navigateTo('ai_help')}
          className="w-full bg-[#08120f] hover:bg-[#0c1a16] border border-slate-800/80 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </div>
            <span className="text-sm font-semibold text-slate-200">Ask Queries to AI</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500" />
        </button>

        {/* 7. About Us */}
        <button
          onClick={() => setActiveModal('about')}
          className="w-full bg-[#08120f] hover:bg-[#0c1a16] border border-slate-800/80 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
              <Info className="w-4 h-4" />
            </div>
            <span className="text-sm font-semibold text-slate-200">About Us</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500" />
        </button>

        {/* 8. Rules & Policies */}
        <button
          onClick={() => setActiveModal('rules')}
          className="w-full bg-[#08120f] hover:bg-[#0c1a16] border border-slate-800/80 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <span className="text-sm font-semibold text-slate-200">Rules & Policies</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500" />
        </button>

        {/* Admin Panel entry – rendered ONLY for the admin account (never visible to normal players) */}
        {(isAdmin || adminNeedsVerification || isStaff) && (
          <button
            onClick={() => navigateTo('admin_panel')}
            className="w-full bg-gradient-to-r from-[#0d1f1a] to-[#0b241c] hover:from-[#122b24] hover:to-[#0f3328] border-2 border-emerald-400 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left transition-all shadow-[0_0_15px_rgba(16,229,165,0.2)]"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400 text-emerald-300 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <span className="text-sm font-bold text-slate-100 block">{isAdmin ? 'Sahensha Admin Panel' : 'Staff Panel'}</span>
                <span className="text-[10px] text-emerald-400 block">
                  {isAdmin ? 'Tournaments • Wallets • Payouts' : 'Verify your email to unlock'}
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-emerald-400" />
          </button>
        )}

        {/* 9. Secure Logout (Reddish accent) */}
        <button
          onClick={logout}
          className="w-full bg-[#08120f] hover:bg-red-950/20 border border-slate-800/80 hover:border-red-500/40 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left transition-colors pt-3"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center">
              <LogOut className="w-4 h-4" />
            </div>
            <span className="text-sm font-semibold text-red-400">Secure Logout</span>
          </div>
        </button>
      </div>

      {/* Modals */}
      {activeModal === 'vip' && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border-2 border-yellow-500 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-yellow-400" />
                <h3 className="font-heading font-bold text-lg text-slate-100">VIP Membership</h3>
              </div>
              <button
                onClick={() => setActiveModal(null)}
                className="text-slate-400 hover:text-slate-100 text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {[
                '0% Transaction / Payout Fee on all withdrawals',
                'Priority Room Access for High-Stakes Finals',
                'Direct 24/7 WhatsApp VIP Admin Support',
                'Exclusive Diamond Profile Badge and Custom Themes',
                'Double Free Spin Tickets on Weekend Tournaments',
              ].map((benefit, i) => (
                <div key={i} className="flex items-start gap-2 text-slate-200">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{benefit}</span>
                </div>
              ))}
            </div>

            <div className="pt-2">
              <button onClick={() => setActiveModal(null)}
                className="w-full bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-slate-950 font-bold py-3 rounded-xl text-xs uppercase tracking-wider"
              >
                {user?.isVip ? `VIP Active • ${user.vipDaysLeft} days left` : 'Contact Admin to Activate VIP'}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeModal === 'admin_contact' && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-cyan-500 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-heading font-bold text-lg text-slate-100">Admin Contact</h3>
              <button onClick={() => setActiveModal(null)} className="text-slate-400 p-1">
                ✕
              </button>
            </div>
            {user?.isVip ? (
              <div className="space-y-3 text-xs text-slate-200">
                <p className="text-emerald-400 font-bold">✓ VIP Status Active!</p>
                <p>
                  Official Telegram:{' '}
                  <a
                    href="https://t.me/sahenshaesports05"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-400 underline font-bold"
                  >
                    @sahenshaesports05
                  </a>
                </p>
                <p>Support: Reach our admin team 24/7 on Telegram</p>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-slate-300">
                <p className="text-emerald-400 font-semibold">
                  Official Telegram Support:{' '}
                  <a
                    href="https://t.me/sahenshaesports05"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-400 underline font-bold"
                  >
                    @sahenshaesports05
                  </a>
                </p>
                <p>
                  You can also use the <strong>AI Help Assistant</strong> anytime for 24/7 instant answers.
                </p>
                <button
                  onClick={() => {
                    setActiveModal('vip');
                  }}
                  className="w-full bg-yellow-400 text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase"
                >
                  Upgrade to VIP
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {activeModal === 'tutorials' && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-emerald-500 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-heading font-bold text-lg text-slate-100">App Tutorials</h3>
              <button onClick={() => setActiveModal(null)} className="text-slate-400 p-1">
                ✕
              </button>
            </div>
            <div className="space-y-2.5 text-xs text-slate-300">
              <div className="p-2.5 rounded-xl bg-[#050c0a] border border-slate-800">
                <h4 className="font-bold text-emerald-400">1. How to Join Custom Tournaments</h4>
                <p className="text-[11px] text-slate-400 mt-1">Select any game, click Join on an upcoming match, input your in-game Character ID and wait for room details.</p>
              </div>
              <div className="p-2.5 rounded-xl bg-[#050c0a] border border-slate-800">
                <h4 className="font-bold text-emerald-400">2. Room ID & Password Sharing</h4>
                <p className="text-[11px] text-slate-400 mt-1">Room details are sent 15 minutes prior to match launch via Notifications and the My Contests tab.</p>
              </div>
              <div className="p-2.5 rounded-xl bg-[#050c0a] border border-slate-800">
                <h4 className="font-bold text-emerald-400">3. Winnings & Withdrawals</h4>
                <p className="text-[11px] text-slate-400 mt-1">Your kill bounties and rank prizes are automatically credited to your Winnings balance upon match conclusion.</p>
              </div>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full bg-[#10e5a5] text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase"
            >
              Understood
            </button>
          </div>
        </div>
      )}

      {activeModal === 'themes' && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-teal-500 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-heading font-bold text-lg text-slate-100">Themes & Language</h3>
              <button onClick={() => setActiveModal(null)} className="text-slate-400 p-1">
                ✕
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 font-bold block mb-1">COLOR THEME</label>
                <div className="grid grid-cols-2 gap-2">
                  <button className="py-2 px-3 rounded-xl border border-emerald-400 bg-emerald-950/60 text-emerald-300 font-semibold text-xs">
                    Cyber Emerald (Default)
                  </button>
                  <button className="py-2 px-3 rounded-xl border border-slate-800 bg-[#050c0a] text-slate-400 font-semibold text-xs">
                    Neon Gold VIP
                  </button>
                </div>
              </div>

              <div>
                <label className="text-slate-400 font-bold block mb-1">APP LANGUAGE</label>
                <div className="grid grid-cols-2 gap-2">
                  <button className="py-2 px-3 rounded-xl border border-cyan-400 bg-cyan-950/60 text-cyan-300 font-semibold text-xs">
                    English (US/IN)
                  </button>
                  <button className="py-2 px-3 rounded-xl border border-slate-800 bg-[#050c0a] text-slate-400 font-semibold text-xs">
                    हिन्दी (Hindi)
                  </button>
                </div>
              </div>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full bg-[#10e5a5] text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase"
            >
              Save Preferences
            </button>
          </div>
        </div>
      )}

      {activeModal === 'about' && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-slate-700 rounded-3xl p-5 shadow-2xl space-y-3 text-xs text-slate-300">
            <h3 className="font-heading font-bold text-lg text-slate-100">About Sahensha e-Sport</h3>
            <p>
              Sahensha e-Sport is India's leading competitive mobile esports community. We host daily custom scrims, cash leagues, and weekly championships with verified fair-play anti-cheat moderation.
            </p>
            <p className="text-[11px] text-slate-400">Version 2.4.0 (Stable Production Build)</p>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full bg-[#10e5a5] text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {activeModal === 'rules' && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-red-500/50 rounded-3xl p-5 shadow-2xl space-y-3 text-xs text-slate-300">
            <h3 className="font-heading font-bold text-lg text-slate-100">Rules & Fair Play</h3>
            <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-300">
              <li>Teaming up with opponents in solo matches results in permanent hardware ban.</li>
              <li>Use of emulators, hacks, iPad view or config mods will freeze wallet balances.</li>
              <li>Match screenshot of final kill feed must be retained for dispute claims.</li>
              <li>Only users aged 18+ can deposit and withdraw cash.</li>
            </ul>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full bg-[#10e5a5] text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase"
            >
              I Agree
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
