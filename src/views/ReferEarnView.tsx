import React, { useState } from 'react';
import { Copy, Check, Share2, Users, DollarSign, Zap, Trophy, Box } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TopBar } from '../components/TopBar';
import { sound } from '../utils/sound';

export const ReferEarnView: React.FC = () => {
  const { user } = useApp();
  const [copied, setCopied] = useState(false);

  const inviteCode = user?.inviteCode || 'HENSHA88';
  const inviteLink = `https://sahensha.esport.app/join?ref=${inviteCode}`;

  const handleCopy = () => {
    sound.playTap();
    navigator.clipboard.writeText(inviteLink).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = (platform: 'whatsapp' | 'telegram' | 'native') => {
    sound.playTap();
    const text = `Join me on Sahensha e-Sport! Play daily tournaments, win real cash and spin the wheel! Use my invite code: ${inviteCode}\n${inviteLink}`;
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
          <div className="flex items-start gap-2.5">
            <span className="text-sm">⚡</span>
            <p className="text-xs text-slate-200 leading-snug">
              Your friend gets <span className="text-[#84cc16] font-bold">₹25</span> instantly on joining.
            </p>
          </div>

          <div className="flex items-start gap-2.5">
            <span className="text-sm">🏆</span>
            <p className="text-xs text-slate-200 leading-snug">
              And you get <span className="text-[#84cc16] font-bold">₹25</span> when your friend makes a deposit and joins a paid match.
            </p>
          </div>
        </div>

        {/* Two Stat Boxes: Friends Invited & Bonus Earned matching Page 14 */}
        <div className="w-full grid grid-cols-2 gap-3">
          {/* FRIENDS INVITED */}
          <div className="bg-[#091512] border border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center">
            <Users className="w-6 h-6 text-[#10e5a5] mb-2" />
            <span className="font-cyber font-bold text-2xl text-slate-100">
              {user?.friendsInvited || 0}
            </span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">
              FRIENDS INVITED
            </span>
          </div>

          {/* BONUS EARNED */}
          <div className="bg-[#091512] border border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center">
            <div className="w-6 h-6 rounded-full bg-yellow-500/20 border border-yellow-400 flex items-center justify-center text-yellow-400 text-xs font-bold mb-2">
              $
            </div>
            <span className="font-cyber font-bold text-2xl text-slate-100">
              {user?.bonusEarned || 0}
            </span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">
              BONUS EARNED
            </span>
          </div>
        </div>

        {/* SHARE YOUR INVITE LINK Box matching Page 14 */}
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
