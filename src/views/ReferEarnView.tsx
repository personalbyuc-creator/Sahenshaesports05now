import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { HomeBanners } from '../components/HomeBanners';
import { useApp } from '../context/AppContext';
import { TopBar } from '../components/TopBar';
import { sound } from '../utils/sound';
import { Coin } from '../components/Coin';

export const ReferEarnView: React.FC = () => {
  const { user, referralConfig: cfg, referralStats, referralInfo } = useApp();
  const [copied, setCopied] = useState(false);

  const inviteCode = user?.inviteCode || '';
  const inviteLink = `${typeof window !== 'undefined' ? window.location.origin : ''}/?ref=${inviteCode}`;

  const handleCopy = () => {
    sound.playTap();
    navigator.clipboard.writeText(inviteLink).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = (platform: 'whatsapp' | 'telegram' | 'native') => {
    sound.playTap();
    const text = `Join me on Sahensha e-Sport! Play daily tournaments and win exciting coin rewards.${cfg.enabled && cfg.welcomeAmount > 0 ? ` Join with my link and get ${cfg.welcomeAmount} Coins free!` : ''} My code: ${inviteCode}\n${inviteLink}`;
    if (platform === 'whatsapp') {
      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
    } else if (platform === 'telegram') {
      window.open(`https://t.me/share/url?url=${encodeURIComponent(inviteLink)}&text=${encodeURIComponent(text)}`, '_blank');
    } else {
      if (navigator.share) {
        navigator.share({ title: 'Sahensha e-Sport', text, url: inviteLink }).catch(() => {});
      } else {
        handleCopy();
      }
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#060b09] pb-24 select-none">
      <TopBar title="REFER & EARN" showBack />
      <HomeBanners section="refer_earn" className="mx-4 mt-3" />

      <div className="flex-1 px-4 py-4 flex flex-col items-center max-w-md mx-auto w-full space-y-4">
        {/* 3D Isometric Cubes Graphic matching Page 14 */}
        <div className="relative w-24 h-24 flex items-center justify-center my-1">
          <div className="absolute inset-0 bg-emerald-500/20 blur-xl rounded-full"></div>
          {/* Isometric cubes SVG */}
          <svg viewBox="0 0 100 100" className="w-20 h-20 text-[#10e5a5] relative z-10" fill="currentColor">
            {/* Top cube */}
            <path d="M50 15 L70 26 L50 38 L30 26 Z" fill="#10e5a5" />
            <path d="M30 26 L50 38 L50 62 L30 50 Z" fill="#059669" />
            <path d="M70 26 L50 38 L50 62 L70 50 Z" fill="#047857" />

            {/* Bottom left cube */}
            <path d="M30 45 L50 56 L30 68 L10 56 Z" fill="#10e5a5" />
            <path d="M10 56 L30 68 L30 92 L10 80 Z" fill="#059669" />
            <path d="M50 56 L30 68 L30 92 L50 80 Z" fill="#047857" />

            {/* Bottom right cube */}
            <path d="M70 45 L90 56 L70 68 L50 56 Z" fill="#10e5a5" />
            <path d="M50 56 L70 68 L70 92 L50 80 Z" fill="#059669" />
            <path d="M90 56 L70 68 L70 92 L90 80 Z" fill="#047857" />
          </svg>
        </div>

        {/* Title & Subtitle */}
        <div className="text-center space-y-1">
          <h1 className="font-heading font-black text-2xl text-slate-100 tracking-wide">
            Refer & Earn
          </h1>
          <p className="text-xs text-slate-300">Invite friends and earn together!</p>
        </div>

        {/* Info Card with Bright Lime / Green Border matching Page 14 */}
        <div className="w-full bg-[#071310] border-2 border-[#84cc16] rounded-2xl p-4 space-y-3 shadow-[0_0_15px_rgba(132,204,22,0.2)]">
          {cfg.enabled ? (
            <>
              <div className="flex items-start gap-2.5">
                <span className="text-sm">🎁</span>
                <p className="text-xs text-slate-200 leading-snug">Your friend joins with your link or code and gets <b className="text-[#84cc16]"><Coin />{cfg.welcomeAmount}</b> in the Bonus wallet instantly.</p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="text-sm">🏆</span>
                <p className="text-xs text-slate-200 leading-snug">You get <b className="text-[#84cc16]"><Coin />{cfg.referrerReward}</b> after your friend deposits <b><Coin />{cfg.minDeposit}+</b> and joins {cfg.minMatches} match{cfg.minMatches === 1 ? '' : 'es'} – added to your Bonus wallet.</p>
              </div>
            </>
          ) : (
            <div className="flex items-start gap-2.5">
              <span className="text-sm">⚡</span>
              <p className="text-xs text-slate-200 leading-snug">Share your code with friends so they can join Sahensha e-Sport tournaments.</p>
            </div>
          )}
          {referralInfo?.referredBy && (
            <div className="flex items-start gap-2.5 pt-1 border-t border-slate-800/80">
              <span className="text-sm">✅</span>
              <p className="text-[11px] text-slate-300 leading-snug">You joined with code <b className="font-mono text-emerald-400">{referralInfo.referredBy}</b>{referralInfo.welcomeAmount ? ` and received ${referralInfo.welcomeAmount} Coins.` : '.'}</p>
            </div>
          )}
        </div>

        {/* Two Stat Boxes: Friends Invited matching Page 14 */}
        <div className="w-full grid grid-cols-3 gap-2.5">
          {[
            [referralStats.invited, 'Joined', 'text-slate-100'],
            [referralStats.rewarded, 'Rewarded', 'text-emerald-400'],
            [`${referralStats.earned} Coins`, 'Earned', 'text-yellow-400'],
          ].map(([v, l]) => (
            <div key={l as string} className="bg-[#091512] border border-slate-800 rounded-2xl py-3.5 flex flex-col items-center justify-center text-center">
              <span className={`font-cyber font-bold text-xl ${((v as any) && '') || ''} ${l === 'Rewarded' ? 'text-emerald-400' : l === 'Earned' ? 'text-yellow-400' : 'text-slate-100'}`}>{v}</span>
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-1">{l}</span>
            </div>
          ))}
        </div>

        {/* SHARE YOUR INVITE CODE & LINK Box matching Page 14 */}
        <div className="w-full bg-[#071310] border border-slate-800 rounded-2xl p-4 space-y-3">
          <span className="text-[11px] font-heading font-bold text-slate-400 uppercase tracking-wider text-center block">
            SHARE YOUR INVITE LINK
          </span>

          <div className="flex items-center justify-between bg-[#040907] border border-emerald-900/60 rounded-xl px-4 py-3">
            <span className="font-mono text-emerald-400 font-bold text-sm tracking-wider">
              {inviteCode}
            </span>
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 text-xs font-bold text-[#10e5a5] hover:text-[#00f2fe] bg-emerald-950/60 border border-emerald-500/40 px-3 py-1.5 rounded-lg active:scale-95 transition-all"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <p className="text-[10px] text-slate-500 font-mono break-all text-center">{inviteLink}</p>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={() => handleShare('whatsapp')}
              className="py-2.5 px-3 rounded-xl bg-[#25d366]/20 border border-[#25d366]/50 text-[#25d366] font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <span>WhatsApp</span>
            </button>

            <button
              onClick={() => handleShare('telegram')}
              className="py-2.5 px-3 rounded-xl bg-[#0088cc]/20 border border-[#0088cc]/50 text-[#0088cc] font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <span>Telegram</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
