import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useDbValue } from '../hooks/useDb';
import { num } from '../utils/format';
import { sound } from '../utils/sound';
import { HallOfChampions, CupBadges } from '../components/ChampionsHall';
import { useGlTitleMap } from '../hooks/useGlChampions';
import {
  GrandLeague, GLMode, GLSlot, GLRoom, defaultStages, stagesOf, stageStart, stageSub, stageChip, unitOf, winnerLabel, teamSize, entryText, prizeText, fmtMoney,
  groupOf, groupSize, roomKey, DEFAULT_BONUS_XP, joinGrandLeague, confirmStage,
  finalistsOf, predictionOpen, predReward, glVote, GLVote,
} from '../services/grandLeague';

const MODES: GLMode[] = ['solo', 'duo', 'squad'];
const GOLD_BTN = 'bg-gradient-to-b from-[#ffe58a] via-[#f5c542] to-[#c8921a] text-[#2a1a02]';
const GOLD_TXT = 'bg-gradient-to-b from-[#fff1b8] via-[#f5c542] to-[#b8860b] bg-clip-text text-transparent';

const Crown: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 120 70" className={className} aria-hidden>
    <defs><linearGradient id="glCrown" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff1b8" /><stop offset=".55" stopColor="#f5c542" /><stop offset="1" stopColor="#8a5a06" /></linearGradient></defs>
    <path d="M8 60 L2 18 L30 38 L45 6 L60 34 L75 6 L90 38 L118 18 L112 60 Z" fill="url(#glCrown)" stroke="#5a3a04" strokeWidth="3" strokeLinejoin="round" />
    <rect x="8" y="58" width="104" height="9" rx="3" fill="url(#glCrown)" stroke="#5a3a04" strokeWidth="3" />
  </svg>
);

/** Winged shield with a trophy (above the Grand Finale card). */
const WingTrophy: React.FC = () => (
  <svg viewBox="0 0 220 120" className="w-44 mx-auto -mb-5 relative z-10 drop-shadow-[0_0_18px_rgba(245,197,66,.55)]" aria-hidden>
    <defs>
      <linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff1b8" /><stop offset=".5" stopColor="#f5c542" /><stop offset="1" stopColor="#8a5a06" /></linearGradient>
      <linearGradient id="sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2a2418" /><stop offset="1" stopColor="#0b0905" /></linearGradient>
    </defs>
    <path d="M92 40 C60 20 30 22 6 34 C26 38 34 48 40 62 C50 52 62 52 74 60 C70 70 80 76 92 78 Z" fill="url(#wg)" stroke="#5a3a04" strokeWidth="2" />
    <path d="M128 40 C160 20 190 22 214 34 C194 38 186 48 180 62 C170 52 158 52 146 60 C150 70 140 76 128 78 Z" fill="url(#wg)" stroke="#5a3a04" strokeWidth="2" />
    <path d="M110 20 L146 32 V66 C146 86 130 100 110 108 C90 100 74 86 74 66 V32 Z" fill="url(#sh)" stroke="url(#wg)" strokeWidth="5" strokeLinejoin="round" />
    <g transform="translate(110 62)" fill="url(#wg)" stroke="#5a3a04" strokeWidth="1.2">
      <path d="M-14 -22 H14 V-8 C14 4 6 10 0 11 C-6 10 -14 4 -14 -8 Z" />
      <path d="M-14 -18 H-22 C-22 -6 -16 -2 -12 -2 M14 -18 H22 C22 -6 16 -2 12 -2" fill="none" strokeWidth="3" />
      <rect x="-3" y="10" width="6" height="8" /><rect x="-10" y="18" width="20" height="5" rx="1.5" />
    </g>
    <path d="M92 14 L100 24 L110 8 L120 24 L128 14 L126 28 H94 Z" fill="url(#wg)" stroke="#5a3a04" strokeWidth="1.5" />
  </svg>
);

const useNow = () => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  return now;
};
const p2 = (n: number) => String(n).padStart(2, '0');
/** "Starts in 02h 15m" */
const countdown = (t: number | undefined, now: number) => {
  if (!t) return { text: 'Time TBA', over: false };
  const ms = t - now;
  if (ms <= 0) return { text: 'Started', over: true };
  const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000);
  return { text: `Starts in ${d > 0 ? `${d}d ` : ''}${p2(h)}h ${p2(m)}m${d === 0 && h === 0 ? ` ${p2(s)}s` : ''}`, over: false };
};
const when = (t?: number) => (t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }) : 'Time TBA');

const CopyRow: React.FC<{ label: string; value: string }> = ({ label, value }) => {
  const [ok, setOk] = useState(false);
  return (
    <button onClick={() => { try { void navigator.clipboard?.writeText(value); setOk(true); setTimeout(() => setOk(false), 1500); } catch { /* ignore */ } }} className="flex w-full items-center justify-between rounded-lg border border-amber-600/50 bg-black/50 px-3 py-2 text-left active:scale-[.98]">
      <span className="text-[11px] tracking-wider text-amber-200/70">{label}</span>
      <span className="font-mono font-bold text-amber-200">{value} <span className="ml-1 text-[10px] text-amber-400">{ok ? 'Copied ✓' : 'Tap to copy'}</span></span>
    </button>
  );
};

/** 🎯 Fan Prediction & Free Vote – Grand Finale (Player A vs Player B). Free, one vote, correct prediction = auto bonus coins. */
const FanPrediction: React.FC<{ champ: GrandLeague; myUid: string; onToast: (t: string, m: string) => void }> = ({ champ, myUid, onToast }) => {
  const votes = useDbValue<Record<string, GLVote>>(champ.pred?.enabled ? `glVotes/${champ.id}` : null).data || {};
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fin = finalistsOf(champ);
  const ended = champ.status === 'ended';
  if (!champ.pred?.enabled || fin.length !== 2) return null;
  const reward = predReward(champ);
  const isFinalist = fin.some((f) => f.uid === myUid);
  const myPick = votes[myUid]?.pick;
  const list = Object.values(votes);
  const total = list.length;
  const count = (uid: string) => list.filter((v) => v?.pick === uid).length;
  const canVote = predictionOpen(champ, myUid) && !myPick && !!myUid;
  const vote = async (pick: string) => {
    if (busy) return;
    setBusy(true); setErr('');
    const r = await glVote(champ, myUid, pick);
    setBusy(false);
    if (r.ok) { sound.playLock(); onToast('Vote lag gaya 🗳️', `Prediction sahi nikli to +${reward} Bonus Coins milenge.`); }
    else setErr(r.error || 'Vote failed.');
  };
  const won = ended && myPick && myPick === champ.winnerUid;
  return (
    <div className="mt-5 rounded-2xl border border-fuchsia-500/60 bg-gradient-to-b from-[#1d0f24] to-[#0d0610] p-3.5 shadow-[0_0_20px_rgba(217,70,239,.18)]">
      <div className="text-center">
        <div className="font-black text-base tracking-wide text-fuchsia-200">🎯 FAN PREDICTION • FREE VOTE</div>
        <div className="text-[11px] text-fuchsia-100/70">{ended ? 'Grand Finale khatam' : `Kaun jeetega? Sahi predict karo, +${reward} Bonus Coins jeeto!`}</div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {fin.map((f, i) => {
          const n = count(f.uid);
          const pct = total ? Math.round((n / total) * 100) : 0;
          const picked = myPick === f.uid;
          const isWin = ended && champ.winnerUid === f.uid;
          return (
            <div key={f.uid} className={`rounded-xl border p-2.5 text-center ${isWin ? 'border-amber-300 bg-amber-500/10' : picked ? 'border-fuchsia-300 bg-fuchsia-500/15' : 'border-fuchsia-900/60 bg-black/40'}`}>
              <div className="text-[10px] font-black tracking-widest text-fuchsia-300">PLAYER {i === 0 ? 'A' : 'B'}</div>
              <div className="font-black text-sm truncate">{f.name}</div>
              {f.members && <div className="text-[9.5px] text-fuchsia-100/60 break-words">{f.members}</div>}
              <div className="mt-1 text-lg font-black text-white">{pct}%</div>
              <div className="text-[10px] text-fuchsia-100/60">{n} vote{n === 1 ? '' : 's'}</div>
              {isWin && <div className="mt-1 text-[10px] font-black text-amber-300">👑 WINNER</div>}
              {picked && !isWin && <div className="mt-1 text-[10px] font-black text-fuchsia-200">✓ Your pick</div>}
              {canVote && <button onClick={() => vote(f.uid)} disabled={busy} className="mt-2 w-full rounded-lg bg-fuchsia-600 py-1.5 text-xs font-black text-white active:scale-95 disabled:opacity-60">VOTE FREE</button>}
            </div>
          );
        })}
      </div>
      <div className="mt-2 text-center text-[11px] text-fuchsia-100/70">🗳 {total} fan{total === 1 ? '' : 's'} voted</div>
      {isFinalist && !ended && <div className="mt-2 rounded-lg bg-black/40 py-1.5 text-center text-[11px] text-fuchsia-100/80">Tum finalist ho – voting sirf fans ke liye hai.</div>}
      {!isFinalist && !myPick && !canVote && !ended && <div className="mt-2 rounded-lg bg-black/40 py-1.5 text-center text-[11px] text-fuchsia-100/80">Voting abhi band hai.</div>}
      {myPick && !ended && <div className="mt-2 rounded-lg bg-fuchsia-900/30 border border-fuchsia-500/40 py-1.5 text-center text-[11px] text-fuchsia-100">✅ Tumne vote de diya. Result ka wait karo!</div>}
      {won && <div className="mt-2 rounded-lg bg-emerald-900/30 border border-emerald-500/50 py-2 text-center text-sm font-black text-emerald-300">🎉 Sahi prediction! +{champ.pred?.result?.reward ?? reward} Bonus Coins mil gaye</div>}
      {ended && myPick && !won && champ.winnerUid && <div className="mt-2 rounded-lg bg-black/40 py-1.5 text-center text-[11px] text-fuchsia-100/80">Is baar prediction galat rahi. Agle Finale me try karo!</div>}
      {err && <p className="mt-2 text-center text-sm text-red-300">{err}</p>}
    </div>
  );
};

const inputCls = 'w-full rounded-xl bg-black/60 border border-amber-600/60 px-3 py-2.5 text-base text-white placeholder-amber-100/40 focus:outline-none focus:border-amber-300';

export const GrandLeagueView: React.FC = () => {
  const { goBack, firebaseUser, user, showToast } = useApp();
  const [mode, setMode] = useState<GLMode>('solo');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [team, setTeam] = useState('');
  const [names, setNames] = useState<string[]>(['', '', '', '']);
  const all = useDbValue<Record<string, Omit<GrandLeague, 'id'>>>('crazyChampionships').data;
  const now = useNow();
  const gl = useGlTitleMap();

  const champ = useMemo<GrandLeague | null>(() => {
    const list = Object.entries(all || {}).map(([id, c]) => ({ id, ...c }) as GrandLeague).filter((c) => c.mode === mode && c.status !== 'cancelled').sort((a, b) => (b.startAt || 0) - (a.startAt || 0));
    return list.find((c) => c.status !== 'ended') || list[0] || null;
  }, [all, mode]);

  const stages = champ ? stagesOf(champ) : defaultStages(48, mode);
  const need = teamSize(mode);
  const total = champ?.totalSlots || (mode === 'solo' ? 48 : groupSize(mode));
  const slots: Record<string, GLSlot> = champ?.slots || {};
  const joined = Object.keys(slots).length;
  const myUid = firebaseUser?.uid || '';
  const mine = Object.entries(slots).find(([, s]) => s?.uid === myUid);
  const myNo = mine ? Number(mine[0]) : 0;
  const myRound = mine ? Math.min(mine[1].round || 1, stages.length) : 0;
  const myStage = mine ? stages[myRound - 1] : undefined;
  const ended = champ?.status === 'ended';
  const fee = num(champ?.entryFee);
  const bonus = num(champ?.bonusXp ?? DEFAULT_BONUS_XP);
  const cd = countdown(champ?.startAt, now);
  const registrationOpen = !!champ && champ.status === 'open' && !cd.over;
  const full = joined >= total;
  const canJoin = registrationOpen && !mine && !full && !busy;

  // my confirmation for the current stage + the room of that stage
  const confirmed = num(useDbValue<number>(champ && myUid && mine ? `glConfirm/${champ.id}/${myUid}` : null).data);
  const hasGroups = (stages[0]?.groups || 0) > 1;
  const group = myRound === 1 && hasGroups && champ ? groupOf(myNo, champ.mode) : undefined;
  const room = useDbValue<GLRoom>(champ && mine && confirmed >= myRound && myStage?.status !== 'done' ? `glRooms/${champ.id}/${roomKey(myRound, group)}` : null).data;

  const out = !!mine && !!myStage && myStage.status === 'done' && myRound < stages.length; // played the stage and did not advance
  const eliminated = (out || (!!mine && ended && myRound < stages.length));
  const needConfirm = !!mine && !ended && !out && myRound >= 2 && confirmed < myRound;
  const stageOpenForConfirm = !!myStage && myStage.status !== 'live' && myStage.status !== 'done';
  const myStart = stageStart(champ || {}, myRound - 1);
  const stageCd = countdown(myStart, now);

  const label = ended ? 'ENDED' : champ && !registrationOpen && !mine ? 'REGISTRATION CLOSED' : mine ? `JOINED • SLOT ${mine[0]}` : full ? 'FULL' : busy ? 'JOINING…' : fee > 0 ? `JOIN TOURNAMENT • ${fmtMoney(fee)}` : 'JOIN TOURNAMENT';

  const setName = (i: number, v: string) => setNames((a) => a.map((x, k) => (k === i ? v : x)));
  const myName = user?.name || '';

  const join = async () => {
    if (!champ || !canJoin || !myUid) return;
    const list = names.slice(0, need).map((n, i) => (i === 0 && !n.trim() ? myName : n));
    setBusy(true);
    setMsg('');
    const r = await joinGrandLeague(champ, myUid, { team, players: list });
    setBusy(false);
    if (r.ok) { sound.playLock(); showToast('Joined ✅', `Your slot is ${r.slot}.`, 'match'); }
    else setMsg(r.error || 'Could not join. Please try again.');
  };

  const joinStage = async () => {
    if (!champ || !myUid || busy) return;
    setBusy(true);
    setMsg('');
    const r = await confirmStage(champ, myUid, myRound);
    setBusy(false);
    if (r.ok) showToast('Stage joined ✅', `You are registered for Stage ${myRound}.`, 'match');
    else setMsg(r.error || 'Could not join the stage.');
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#080808] text-white pb-32 select-none">
      {/* gold header */}
      <header className="sticky top-0 z-30 rounded-b-[28px] bg-gradient-to-b from-[#ffe58a] via-[#f5c542] to-[#d9a21c] shadow-[0_6px_24px_rgba(245,197,66,.35)] px-4 pt-3 pb-3.5 flex items-center">
        <button onClick={goBack} aria-label="Go Back" className="w-9 h-9 flex items-center justify-center text-[#2a1a02] active:scale-90"><ArrowLeft className="w-6 h-6" /></button>
        <div className="flex-1 flex items-center justify-center gap-2 pr-9">
          <Crown className="w-9 h-6" />
          <div className="leading-tight text-[#2a1a02]">
            <div className="font-black text-xl tracking-wide">SAHENSHA</div>
            <div className="font-bold text-sm tracking-wider -mt-0.5">GRAND LEAGUE</div>
          </div>
        </div>
      </header>

      <div className="px-3.5 pt-4">
        {/* tabs */}
        <div className="rounded-full border border-amber-500/70 p-1 grid grid-cols-3 bg-black/60">
          {MODES.map((m) => (
            <button key={m} onClick={() => { setMode(m); setMsg(''); }} className={`py-2 rounded-full font-black text-sm tracking-wider ${mode === m ? `${GOLD_BTN} shadow-[0_0_14px_rgba(245,197,66,.55)]` : 'text-amber-100/90'}`}>{m.toUpperCase()}</button>
          ))}
        </div>

        {/* stage bracket */}
        <div className="mt-4">
          {stages.map((s, i) => {
            const last = i === stages.length - 1;
            const here = !!mine && myRound === i + 1;
            const tag = s.status === 'live' ? <span className="ml-1.5 rounded bg-red-600 px-1.5 py-px text-[9px] font-black">LIVE</span> : s.status === 'done' ? <span className="ml-1.5 rounded bg-amber-900/70 px-1.5 py-px text-[9px] font-black text-amber-200">DONE</span> : null;
            const at = stageStart(champ || {}, i);
            if (last) {
              return (
                <div key={i} className="pt-1">
                  <div className="pl-12 text-center text-amber-400 text-lg leading-none pb-1">↓</div>
                  <WingTrophy />
                  <div className={`rounded-2xl border bg-gradient-to-b from-[#1a1409] to-[#0c0905] px-3 pt-7 pb-3 text-center shadow-[0_0_22px_rgba(245,197,66,.2)] ${here ? 'border-amber-300 ring-2 ring-amber-400/60' : 'border-amber-500/80'}`}>
                    <div className="text-[11px] font-black tracking-widest text-amber-300">STAGE {i + 1}{tag}</div>
                    <div className="font-black text-lg tracking-wide">{s.name.toUpperCase()}</div>
                    <div className="text-xs text-amber-100/80">{stageSub(s, mode, true)}</div>
                    {at && <div className="text-[11px] text-amber-200/70">⏰ {when(at)}</div>}
                    <div className="mt-1.5 text-sm font-black text-amber-300">👑 1 ULTIMATE SAHENSHA WINNER</div>
                    <div className="text-[11px] text-amber-100/60">{winnerLabel(mode)}</div>
                  </div>
                </div>
              );
            }
            const [c1, c2] = stageChip(s, i === stages.length - 2).split('\n');
            return (
              <React.Fragment key={i}>
                <div className="flex gap-2 items-stretch">
                  <div className="w-10 shrink-0 text-center pt-3"><div className="text-[8px] tracking-wider text-amber-200/70">STAGE</div><div className="text-sm font-black text-amber-300 leading-none">{i + 1}</div></div>
                  <div className={`flex-1 flex items-center justify-between gap-2 rounded-xl border bg-[#0e0b06] px-3 py-2.5 ${here ? 'border-amber-300 ring-2 ring-amber-400/60' : 'border-amber-500/70'}`}>
                    <div className="min-w-0">
                      <div className="font-black text-[15px] tracking-wide truncate">{s.name.toUpperCase()}{tag}</div>
                      <div className="text-[11px] text-amber-100/75">• {stageSub(s, mode, false)}</div>
                      {at && <div className="text-[10.5px] text-amber-200/70">⏰ {when(at)}</div>}
                    </div>
                    <div className={`shrink-0 rounded-md px-2 py-1 text-center leading-tight ${GOLD_BTN}`}><div className="text-[11px] font-black">{c1}</div><div className="text-[9px] font-bold">{c2}</div></div>
                  </div>
                </div>
                <div className="pl-12 text-center text-amber-400 text-lg leading-none py-1">↓</div>
              </React.Fragment>
            );
          })}
        </div>

        {/* match join */}
        <div className="mt-5 rounded-2xl border border-amber-500/70 bg-gradient-to-b from-[#241b0b] to-[#0d0905] p-3.5 shadow-[0_0_20px_rgba(245,197,66,.18)]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full border border-amber-500/70 bg-black/50 flex items-center justify-center text-2xl">🏆</div>
            <div className="flex-1 min-w-0">
              <div className="font-black text-lg leading-tight">Match Join</div>
              <div className="text-[11px] tracking-wide text-amber-100/70">{mode.toUpperCase()} GRAND LEAGUE</div>
            </div>
            {champ && <div className="shrink-0 rounded-full border border-amber-500/50 bg-black/40 px-2.5 py-1 text-[11px] font-bold text-amber-200">⏳ {cd.text}</div>}
          </div>

          {!champ ? (
            <div className="mt-3 rounded-xl border border-dashed border-amber-600/60 py-8 text-center text-amber-100/80">Abhi koi {mode.toUpperCase()} Grand League open nahi hai.</div>
          ) : (
            <>
              <div className="mt-3 flex items-end justify-between text-sm">
                <div>
                  <div>Prize <b className="text-amber-300">{prizeText(champ)}</b></div>
                  <div>Entry: <b>{entryText(champ)}</b></div>
                </div>
                <div className="text-right"><b>{joined}/{total}</b> {unitOf(mode)} Joined</div>
              </div>
              <div className="mt-2 h-2.5 rounded-full bg-black/70 border border-amber-700/60 overflow-hidden"><div className="h-full bg-gradient-to-r from-[#c8921a] to-[#ffe58a] transition-all" style={{ width: `${Math.min(100, (joined / total) * 100)}%` }} /></div>
              <p className="mt-2 text-[10.5px] leading-snug text-amber-100/65">Cash prize only in the Grand Finale{num(champ.prize2) > 0 ? ` (1st ${fmtMoney(champ.prize1)} • 2nd ${fmtMoney(champ.prize2)})` : ''}. Qualify in a stage → FREE entry to the next stage + {bonus} bonus XP.</p>

              {ended && champ.winner && <div className="mt-3 rounded-xl bg-gradient-to-r from-[#8a5a06] to-[#c8921a] py-2.5 text-center font-black">👑 WINNER: {champ.winner}{champ.runnerUp ? <span className="block text-xs font-bold text-amber-100/90">🥈 {champ.runnerUp}</span> : null}</div>}

              {/* status badge */}
              {mine && eliminated && <div className="mt-3 rounded-xl border border-red-500/60 bg-red-600/20 py-2.5 text-center text-sm font-black tracking-wide text-red-300">❌ ELIMINATED<span className="block text-[11px] font-medium text-red-200/80">Stage {myRound} {ended ? 'was' : 'is'} finished and you did not qualify. Room ID & password of the next stage are hidden.</span></div>}
              {mine && !eliminated && myRound >= 2 && (
                <div className="mt-3 rounded-xl border border-emerald-400/60 bg-emerald-600/20 py-2.5 text-center text-sm font-black tracking-wide text-emerald-300">{myRound >= stages.length && ended ? '🏁 FINALIST' : `🎉 QUALIFIED FOR STAGE ${myRound}`}</div>
              )}

              {/* my stage */}
              {mine && !ended && !eliminated && myStage && (
                <div className="mt-3 rounded-xl border border-amber-500/50 bg-black/40 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm">You are in <b className="text-amber-300">Stage {myRound}</b>: {myStage.name}</div>
                    {myStart ? <div className="shrink-0 text-[11px] font-bold text-amber-200">⏳ {stageCd.text}</div> : null}
                  </div>
                  {mine[1].members && <div className="text-[11px] text-amber-100/60">Team: {mine[1].name} ({mine[1].members})</div>}
                  {myStart && <div className="text-[11px] text-amber-100/60">⏰ {when(myStart)}</div>}


                  {needConfirm && stageOpenForConfirm && (
                    <button onClick={joinStage} disabled={busy} className={`w-full py-3 rounded-xl font-black tracking-wide ${GOLD_BTN} shadow-[0_0_14px_rgba(245,197,66,.45)] active:scale-[.98] disabled:opacity-70`}>{busy ? 'JOINING…' : `JOIN STAGE ${myRound} • FREE`}</button>
                  )}
                  {needConfirm && !stageOpenForConfirm && !out && <div className="rounded-lg bg-black/50 border border-amber-700/40 px-3 py-2 text-sm text-amber-100/80">Stage {myRound} has already started, so registration is closed.</div>}

                  {!needConfirm && !out && (
                    <>
                      <div className="rounded-lg bg-emerald-900/30 border border-emerald-500/40 px-3 py-1.5 text-sm text-emerald-100">✅ You are registered for Stage {myRound}</div>
                      {room ? (
                        <div className="space-y-1.5">
                          <CopyRow label="ROOM ID" value={room.roomId} />
                          <CopyRow label="PASSWORD" value={room.roomPass} />
                          {room.liveUrl && <a href={room.liveUrl} target="_blank" rel="noreferrer" className="block rounded-lg border border-red-500/50 bg-red-900/30 px-3 py-2 text-center text-sm font-bold text-red-100">▶ Watch LIVE</a>}
                        </div>
                      ) : (
                        <div className="rounded-lg bg-black/50 border border-amber-700/40 px-3 py-2 text-[12px] text-amber-100/75">Room ID & Password will appear here before the match{group ? ` (Room ${group})` : ''}. You will also get a notification.</div>
                      )}
                    </>
                  )}
                </div>
              )}

              {mine && ended && <div className="mt-3 rounded-xl border border-amber-500/40 bg-black/40 py-2 text-center text-sm">{champ.winnerUid === myUid ? '👑 You are the CHAMPION!' : champ.runnerUpUid === myUid ? '🥈 You finished 2nd!' : 'This Grand League is finished.'}</div>}

              {/* join form */}
              {canJoin && (
                <div className="mt-3 space-y-2">
                  {need > 1 && <input value={team} onChange={(e) => setTeam(e.target.value)} placeholder="Enter team name" maxLength={30} className={inputCls} />}
                  {Array.from({ length: need }, (_, i) => (
                    <input key={i} value={i === 0 && !names[0] ? '' : names[i]} onChange={(e) => setName(i, e.target.value)} maxLength={30}
                      placeholder={need === 1 ? `Your in-game name${myName ? ` (${myName})` : ''}` : `Player ${i + 1} in-game name${i === 0 ? ' (you)' : ''}`} className={inputCls} />
                  ))}
                </div>
              )}
              {!mine && <button onClick={join} disabled={!canJoin} className={`mt-3 w-full py-3.5 rounded-xl font-black text-lg tracking-wide ${GOLD_BTN} shadow-[0_0_16px_rgba(245,197,66,.45)] active:scale-[.98] transition-transform disabled:opacity-80`}>{label}</button>}
              {msg && <p className="mt-2 text-center text-sm text-red-300">{msg}</p>}
            </>
          )}
        </div>

        {/* 🎯 Fan Prediction (Grand Finale) */}
        {champ && myUid && <FanPrediction champ={champ} myUid={myUid} onToast={(t, m) => showToast(t, m, 'match')} />}

        {/* 🏆 permanent Hall of Champions (all tournaments, all modes) */}
        <HallOfChampions />

        {/* slots */}
        {champ && (
          <div className="mt-6">
            <h2 className={`font-black text-xl ${GOLD_TXT}`}>Slots</h2>
            <p className="text-sm text-amber-100/70 pb-2">{joined} / {total} {unitOf(mode).toLowerCase()} joined</p>
            <div className="grid grid-cols-2 gap-x-2.5 gap-y-2">
              {Array.from({ length: total }, (_, i) => i + 1).map((n) => {
                const s = slots[String(n)];
                const r = s?.round || 1;
                return (
                  <React.Fragment key={n}>
                    {total > groupSize(mode) && (n - 1) % groupSize(mode) === 0 && <div className="col-span-2 mt-2 text-xs font-black tracking-widest text-amber-300">ROOM {groupOf(n, mode)}</div>}
                    <div className="flex items-stretch rounded-lg bg-[#120e07] border border-amber-900/50 overflow-hidden">
                      <div className="w-9 flex items-center justify-center text-sm text-amber-200/70">{n}</div>
                      <div className={`flex-1 min-w-0 m-1 rounded-md px-2.5 py-1.5 ${s ? 'bg-gradient-to-r from-[#7a5a14] to-[#a8802a] text-white' : 'bg-[#1b150b]'}`}>
                        {s ? <>
                          <div className="font-bold text-[13px] truncate">{s.name}{r > 1 && <span className="ml-1.5 text-[10px] text-amber-100">{`S${r}`}</span>}</div>
                          {gl.of(s.uid).cups > 0 && <div className="mt-0.5 flex flex-wrap gap-1"><CupBadges cups={gl.of(s.uid).cups} streak={gl.of(s.uid).streak} /></div>}
                          {s.members && <div className="text-[9.5px] leading-tight text-amber-50/80 break-words">{s.members}</div>}
                        </> : '\u00A0'}
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
