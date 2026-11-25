import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Pencil,
  Copy,
  Clock,
  Bell,
  Coins,
  Camera,
  Loader2,
} from 'lucide-react';
import { ref, update } from 'firebase/database';
import { db } from '../config/firebase';
import { CrestLogo } from '../components/CrestLogo';
import { formatTs, num } from '../utils/format';
import type { MyMatchEntry } from '../types';
import { HomeBanners } from '../components/HomeBanners';
import { useApp } from '../context/AppContext';
import { SocialLinksSection } from '../components/SocialLinksSection';
import { uploadImage } from '../services/upload';
import { syncPublicProfile } from '../services/vip';
import { Coin } from '../components/Coin';
import { sound } from '../utils/sound';
import { useGlTitleMap } from '../hooks/useGlChampions';
import { CupBadges } from '../components/ChampionsHall';
import { fmtDate } from '../utils/glChampions';
import { useBonusXpMap } from '../hooks/useBonusXp';
import { TierBadge, tierForLevel } from '../components/PlayerCard';
import { PRESET_AVATARS } from '../utils/avatars';

export const ProfileView: React.FC = () => {
  const { user, logout, navigateTo, can, isAdmin, adminNeedsVerification, isStaff, vipActive, vipDaysLeft, firebaseUser, myMatches, matches, totalBalance, unreadCount, showToast, theme, setTheme } = useApp();

  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);

  const onPhotoPicked = async (file?: File | null) => {
    if (!file || !firebaseUser) return;
    if (!vipActive) {
      showToast('VIP only', 'Uploading your own photo is for VIP members. Pick a free anime avatar instead.');
      if (photoRef.current) photoRef.current.value = '';
      return;
    }
    setUploadingPhoto(true);
    try {
      const url = await uploadImage(file, 'avatar');
      await update(ref(db, `users/${firebaseUser.uid}/profile`), { avatarUrl: url });
      void syncPublicProfile();
      showToast('Photo updated', 'Your profile photo is changed.');
    } catch (e: any) {
      showToast('Upload failed', e?.message || 'Could not upload the photo. Please try again.');
    }
    setUploadingPhoto(false);
    if (photoRef.current) photoRef.current.value = '';
  };

  const pickPreset = async (url: string) => {
    if (!firebaseUser) return;
    setUploadingPhoto(true);
    try {
      await update(ref(db, `users/${firebaseUser.uid}/profile`), { avatarUrl: url });
      void syncPublicProfile();
      showToast('Avatar updated', 'Your profile avatar is changed.');
      setActiveModal(null);
    } catch (e: any) {
      showToast('Failed', e?.message || 'Could not change the avatar. Please try again.');
    }
    setUploadingPhoto(false);
  };

  const onUploadOwnClick = () => {
    if (!vipActive) {
      showToast('VIP only', 'Uploading your own photo is only for VIP members.');
      setActiveModal(null);
      navigateTo('vip');
      return;
    }
    photoRef.current?.click();
  };

  // ---- Real stats from the player's own match entries ----
  const entries = useMemo(
    () => (Object.values(myMatches || {}) as MyMatchEntry[]).filter((m) => m && (m.status === 'joined' || m.status === 'settled')),
    [myMatches]
  );
  const matchesPlayed = entries.length;
  const wins = entries.filter((m) => num(m.prize) > 0).length;
  const earned = entries.reduce((sum, m) => sum + num(m.prize), 0);

  // XP: 10 per match played + 20 extra per win. Every level needs 50 XP.
  const XP_PER_LEVEL = 50;
  const bonusXp = useBonusXpMap()[firebaseUser?.uid || ''] || 0; // Sahensha Grand League stage bonus
  const totalXp = matchesPlayed * 10 + wins * 20 + bonusXp;
  const level = 1 + Math.floor(totalXp / XP_PER_LEVEL);
  const xpInLevel = totalXp % XP_PER_LEVEL;

  // Level Up celebration sound (only when the level really went up since the last visit)
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid || !matchesPlayed && !bonusXp) return;
    try {
      const k = `sahensha-level-${uid}`;
      const last = Number(localStorage.getItem(k) || 0);
      if (last && level > last) sound.playLevelUp();
      localStorage.setItem(k, String(level));
    } catch { /* ignore */ }
  }, [level, firebaseUser?.uid, matchesPlayed, bonusXp]);

  // Sound ON / OFF
  const [soundOn, setSoundOn] = useState(!sound.isMuted());
  const toggleSound = () => { const on = !soundOn; sound.setMuted(!on); setSoundOn(on); if (on) sound.playCoin(); };
  const glTitles = useGlTitleMap().of(firebaseUser?.uid || '');

  const history = useMemo(
    () => [...entries].sort((a, b) => num(b.joinedAt) - num(a.joinedAt)),
    [entries]
  );

  const displayName = user?.name || 'Player';
  const initials = displayName.trim().slice(0, 2).toUpperCase() || 'P';
  const myCode = (user?.inviteCode || '').trim();

  const copyCode = async () => {
    if (!myCode) return;
    try {
      await navigator.clipboard.writeText(myCode);
      showToast('Code copied', 'Your invite code is copied.');
    } catch {
      /* clipboard blocked – ignore */
    }
  };

  const saveName = async () => {
    const n = nameDraft.trim();
    if (n.length < 2) return showToast('Name too short', 'Name must be at least 2 characters.');
    if (!firebaseUser) return;
    setSavingName(true);
    try {
      await update(ref(db, `users/${firebaseUser.uid}/profile`), { name: n.slice(0, 24) });
      setActiveModal(null);
    } catch {
      showToast('Update failed', 'Could not update the name. Please try again.');
    }
    setSavingName(false);
  };

  return (
    <div className="flex-1 flex flex-col px-4 pt-3 pb-28 space-y-4 select-none">
      {/* Top header: logo, greeting, bell, wallet chip */}
      <div className="flex items-center justify-between gap-2 -mx-1">
        <div className="flex items-center gap-2 min-w-0">
          <CrestLogo size="sm" onClick={() => navigateTo('home')} className="shrink-0" />
          <div className="min-w-0 leading-tight">
            <span className="text-[10px] tracking-widest text-slate-400 font-bold block">HI,</span>
            <span className="font-heading font-black text-sm text-slate-100 uppercase truncate block max-w-[90px]">{displayName}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={() => navigateTo('notifications')} aria-label="Notifications" className="relative p-2 text-slate-200 active:scale-90 transition-all">
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && <span className="absolute top-0 right-0 min-w-4 h-4 px-1 bg-red-600 text-white rounded-full text-[10px] font-bold flex items-center justify-center">{unreadCount}</span>}
          </button>
          <button onClick={() => navigateTo('wallet')} className="flex items-center gap-1.5 bg-[#0a1411] border border-slate-700 rounded-2xl px-3 py-1.5 active:scale-95 transition-all">
            <Coins className="w-4 h-4 text-yellow-400" />
            <span className="font-heading font-bold text-sm text-slate-100"><Coin />{totalBalance}</span>
          </button>
        </div>
      </div>

      <HomeBanners section="profile" className="" />

      {/* Avatar, name, email, code */}
      {user && (
        <div className="flex flex-col items-center text-center pt-2">
          <div className="relative">
            <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={(e) => onPhotoPicked(e.target.files?.[0])} />
            <button
              type="button"
              onClick={() => setActiveModal('avatar_picker')}
              disabled={uploadingPhoto}
              aria-label="Change profile avatar"
              className={`relative w-28 h-28 rounded-full flex items-center justify-center font-heading font-black text-4xl bg-[#0a1411] border-4 ${vipActive ? 'border-yellow-400 text-yellow-300' : 'border-indigo-400 text-cyan-400'} shadow-[0_0_25px_rgba(99,102,241,0.35)] overflow-hidden active:scale-95 transition-all`}
            >
              {user.avatarUrl ? <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" /> : initials}
              {uploadingPhoto && <span className="absolute inset-0 bg-black/60 flex items-center justify-center"><Loader2 className="w-7 h-7 text-cyan-300 animate-spin" /></span>}
            </button>
            <button
              onClick={() => { setNameDraft(displayName); setActiveModal('edit_name'); }}
              aria-label="Edit profile"
              className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-cyan-400 text-slate-950 flex items-center justify-center shadow-lg active:scale-90 transition-all"
            >
              <Pencil className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-1.5 mt-3">
            <h2 className="font-heading font-black text-2xl text-slate-100">{displayName}</h2>
            {vipActive && <Crown className="w-5 h-5 text-yellow-400" aria-label="VIP" />}
          </div>
          <span className="text-sm text-slate-400">{user.email || 'No Email'}</span>
          {(() => { const tier = tierForLevel(level); return (
            <div className="mt-2 flex items-center gap-2 px-3.5 py-1 rounded-full border bg-black/30 text-sm font-bold" style={{ borderColor: tier.ring, color: tier.ring }}>
              <TierBadge tier={tier} size={18} />
              <span>{tier.name}</span>
            </div>
          ); })()}
          {glTitles.cups > 0 && (
            <div className="mt-2 flex flex-col items-center gap-1 rounded-2xl border border-amber-400/70 bg-gradient-to-b from-[#2b200c] to-[#0b0804] px-4 py-2 shadow-[0_0_14px_rgba(245,197,66,.35)]">
              <div className="text-[11px] font-black tracking-wider text-amber-300">🏆 SAHENSHA GRAND LEAGUE CHAMPION</div>
              <div className="flex flex-wrap justify-center gap-1"><CupBadges cups={glTitles.cups} streak={glTitles.streak} /></div>
              {glTitles.lastWinAt && <div className="text-[10px] text-amber-100/70">Last win: {fmtDate(glTitles.lastWinAt)}</div>}
            </div>
          )}
          <button
            onClick={copyCode}
            className="mt-2 flex items-center gap-2 px-3 py-1.5 rounded-xl border border-cyan-400/70 bg-cyan-500/5 text-xs font-mono active:scale-95 transition-all"
          >
            <Gift className="w-4 h-4 text-cyan-300" />
            <span className="text-cyan-300">My Code:</span>
            <span className="font-bold text-slate-100">{myCode || 'N/A'}</span>
            {myCode && <Copy className="w-3 h-3 text-slate-400" />}
          </button>
        </div>
      )}

      {/* Level / XP */}
      <div className="px-1 space-y-1.5">
        <div className="flex justify-between items-center text-xs font-bold">
          <span className="px-1.5 py-0.5 rounded bg-indigo-500/30 text-indigo-200">LVL {level}</span>
          <span className="text-slate-400 font-mono">{xpInLevel} / {XP_PER_LEVEL} XP</span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-indigo-400 transition-all" style={{ width: `${Math.min(100, (xpInLevel / XP_PER_LEVEL) * 100)}%` }} />
        </div>
      </div>

      <button
        onClick={() => setActiveModal('level_rewards')}
        className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-indigo-400 text-slate-950 font-heading font-bold text-sm flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(99,102,241,0.3)] active:scale-[0.98] transition-all"
      >
        <Gift className="w-4 h-4" />
        Level Rewards
      </button>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-[#0a1411] border border-slate-800/80 rounded-2xl py-4 text-center">
          <span className="font-heading font-black text-3xl text-slate-100 block">{matchesPlayed}</span>
          <span className="text-[11px] font-bold tracking-wider text-slate-400">MATCHES</span>
        </div>
        <div className="bg-[#0a1411] border border-slate-800/80 rounded-2xl py-4 text-center">
          <span className="font-heading font-black text-3xl text-slate-100 block">{wins}</span>
          <span className="text-[11px] font-bold tracking-wider text-slate-400">WINS</span>
        </div>
        <div className="bg-[#0a1411] border border-slate-800/80 rounded-2xl py-4 text-center">
          <span className="font-heading font-black text-3xl text-yellow-400 block"><Coin />{Math.round(earned * 100) / 100}</span>
          <span className="text-[11px] font-bold tracking-wider text-slate-400">EARNED</span>
        </div>
      </div>

      {/* Match history */}
      <button
        onClick={() => setActiveModal('history')}
        className="w-full bg-[#0a1411] border border-slate-800/80 rounded-2xl px-4 py-4 flex items-center justify-between text-left active:scale-[0.99] transition-all"
      >
        <div className="flex items-center gap-3">
          <Clock className="w-6 h-6 text-cyan-400" />
          <span className="font-heading font-bold text-base text-slate-100">Match History</span>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-500" />
      </button>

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
            {vipActive ? (vipDaysLeft > 0 ? `${vipDaysLeft}d left` : 'ACTIVE') : 'VIP'}
          </div>
        </div>

        <button
          onClick={() => navigateTo('vip')}
          className="mt-4 w-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold py-3 px-4 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(16,229,165,0.4)] active:scale-95 transition-all"
        >
          <Sparkles className="w-4 h-4" />
          <span>{vipActive ? 'Manage / Extend VIP' : 'View VIP Benefits & Plans'}</span>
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

        {/* 5. Community & Help & Support (admin controlled) */}
        <SocialLinksSection />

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

        {/* Challenge Mode panel (admin + staff only) */}
        {(isAdmin || (isStaff && can('duels'))) && (
          <button
            onClick={() => navigateTo('challenge_admin')}
            className="w-full bg-[#08120f] hover:bg-[#0c1a16] border border-orange-500/50 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-orange-500/20 text-orange-400 flex items-center justify-center"><ShieldCheck className="w-4 h-4" /></div>
              <span className="text-sm font-semibold text-slate-200">Challenge {isAdmin ? 'Admin' : 'Staff'} Panel</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </button>
        )}

        {/* Sound ON / OFF */}
        <button
          onClick={toggleSound}
          className="w-full bg-[#08120f] border border-slate-800/80 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left active:scale-[.99] transition-all"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center text-base">{soundOn ? '🔊' : '🔇'}</div>
            <span className="text-sm font-semibold text-slate-200">Game Sounds</span>
          </div>
          <span className={`text-xs font-black px-2.5 py-1 rounded-full ${soundOn ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700/50 text-slate-400'}`}>{soundOn ? 'ON' : 'OFF'}</span>
        </button>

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
      {activeModal === 'avatar_picker' && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-cyan-500 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-heading font-bold text-lg text-slate-100">Choose Avatar</h3>
              <button onClick={() => setActiveModal(null)} className="text-slate-400 p-1">✕</button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {PRESET_AVATARS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => pickPreset(a.url)}
                  aria-label={a.name}
                  className={`relative aspect-square rounded-full overflow-hidden border-2 active:scale-95 transition-all disabled:opacity-60 ${user?.avatarUrl === a.url ? 'border-yellow-400' : 'border-slate-700'}`}
                >
                  <img src={a.url} alt={a.name} className="w-full h-full object-cover" />
                  {user?.avatarUrl === a.url && <span className="absolute bottom-0 inset-x-0 bg-yellow-400 text-slate-950 text-[9px] font-black py-0.5">✓</span>}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onUploadOwnClick}
              disabled={uploadingPhoto}
              className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-bold uppercase disabled:opacity-60 ${vipActive ? 'border-yellow-400/70 bg-yellow-500/10 text-yellow-300' : 'border-slate-700 bg-slate-800/40 text-slate-400'}`}
            >
              {uploadingPhoto ? <Loader2 className="w-4 h-4 animate-spin" /> : vipActive ? <Camera className="w-4 h-4" /> : <Lock className="w-4 h-4 text-yellow-400" />}
              {uploadingPhoto ? 'Uploading…' : vipActive ? 'Upload your own photo' : 'Upload own photo (VIP only)'}
            </button>
          </div>
        </div>
      )}

      {activeModal === 'edit_name' && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-cyan-500 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-heading font-bold text-lg text-slate-100">Edit Profile</h3>
              <button onClick={() => setActiveModal(null)} className="text-slate-400 p-1">✕</button>
            </div>
            <button
              type="button"
              onClick={() => setActiveModal('avatar_picker')}
              disabled={uploadingPhoto}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-cyan-400/60 bg-cyan-500/10 text-cyan-300 text-xs font-bold uppercase disabled:opacity-60"
            >
              <Camera className="w-4 h-4" />
              Change avatar
            </button>
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Display name</label>
              <input
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                maxLength={24}
                className="w-full bg-[#050c0a] border border-slate-700 rounded-xl px-3 py-2 text-slate-100"
              />
            </div>
            <button
              onClick={saveName}
              disabled={savingName}
              className="w-full bg-[#10e5a5] disabled:opacity-60 text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase"
            >
              {savingName ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {activeModal === 'level_rewards' && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-indigo-400 rounded-3xl p-5 shadow-2xl space-y-3 text-xs text-slate-300">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-heading font-bold text-lg text-slate-100">Level Rewards</h3>
              <button onClick={() => setActiveModal(null)} className="text-slate-400 p-1">✕</button>
            </div>
            <p className="text-sm text-slate-100 font-bold">You are Level {level} • {xpInLevel}/{XP_PER_LEVEL} XP</p>
            <ul className="list-disc list-inside space-y-1 text-[11px]">
              <li>Play a match: +10 XP</li>
              <li>Win prize money in a match: +20 XP extra</li>
              <li>Every {XP_PER_LEVEL} XP = 1 new level</li>
            </ul>
            <p className="text-[11px] text-slate-400">{XP_PER_LEVEL - xpInLevel} XP more to reach Level {level + 1}. Level rewards are announced by the admin in Notifications.</p>
            <button onClick={() => setActiveModal(null)} className="w-full bg-[#10e5a5] text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase">Close</button>
          </div>
        </div>
      )}

      {activeModal === 'history' && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-cyan-500 rounded-3xl p-5 shadow-2xl space-y-3 max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-heading font-bold text-lg text-slate-100">Match History</h3>
              <button onClick={() => setActiveModal(null)} className="text-slate-400 p-1">✕</button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {history.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-8">You have not played any match yet.</p>
              ) : (
                history.map((h) => {
                  const m = matches.find((x) => x.id === h.matchId);
                  const won = num(h.prize) > 0;
                  return (
                    <div key={h.matchId} className="p-3 rounded-xl bg-[#060e0c] border border-slate-800/80 flex justify-between items-center gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-100 block truncate">{m?.title || 'Match'}</span>
                        <span className="text-[10px] text-slate-400">{formatTs(num(h.joinedAt))} • Entry <Coin />{num(h.fee)}{h.kills != null ? ` • ${h.kills} kills` : ''}</span>
                      </div>
                      <span className={`text-xs font-bold font-mono shrink-0 ${won ? 'text-emerald-400' : h.status === 'settled' ? 'text-slate-400' : 'text-yellow-400'}`}>
                        {won ? `+${num(h.prize)} Coins` : h.status === 'settled' ? 'Played' : 'Joined'}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
            <button onClick={() => setActiveModal(null)} className="w-full bg-[#10e5a5] text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase">Close</button>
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
            {vipActive ? (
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
                <p className="text-yellow-300 font-semibold">🔒 Direct admin support is only for VIP members.</p>
                <p>
                  Meanwhile you can use the <strong>AI Help Assistant</strong> anytime for 24/7 instant answers.
                </p>
                <button
                  onClick={() => {
                    setActiveModal(null);
                    navigateTo('ai_help');
                  }}
                  className="w-full border border-cyan-400/60 text-cyan-300 font-bold py-2.5 rounded-xl text-xs uppercase"
                >
                  Ask AI Assistant
                </button>
                <button
                  onClick={() => {
                    setActiveModal(null);
                    navigateTo('vip');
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
                  <button
                    onClick={() => setTheme('default')}
                    className={`py-2 px-3 rounded-xl border font-semibold text-xs ${theme === 'default' ? 'border-emerald-400 bg-emerald-950/60 text-emerald-300' : 'border-slate-800 bg-[#050c0a] text-slate-400'}`}
                  >
                    Cyber Emerald (Default){theme === 'default' ? ' ✓' : ''}
                  </button>
                  <button
                    onClick={() => {
                      if (!vipActive) {
                        showToast('VIP only', 'Royal Gold theme is for VIP members. Buy a VIP pass to unlock it.');
                        setActiveModal(null);
                        navigateTo('vip');
                        return;
                      }
                      setTheme('gold');
                    }}
                    className={`py-2 px-3 rounded-xl border font-semibold text-xs flex items-center justify-center gap-1 ${theme === 'gold' ? 'border-yellow-400 bg-yellow-950/60 text-yellow-300' : 'border-slate-800 bg-[#050c0a] text-slate-400'}`}
                  >
                    {!vipActive && <Lock className="w-3 h-3 text-yellow-400" />}
                    Royal Gold (VIP){theme === 'gold' ? ' ✓' : ''}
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
