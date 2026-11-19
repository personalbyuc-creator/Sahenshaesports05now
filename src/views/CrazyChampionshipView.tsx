import React, { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { ref, runTransaction } from 'firebase/database';
import { db } from '../config/firebase';
import { useApp } from '../context/AppContext';
import { useDbValue } from '../hooks/useDb';

type Mode = 'solo' | 'duo' | 'squad';
interface Slot { uid: string; name: string; members?: string; round?: number }
const MATES: Record<Mode, number> = { solo: 0, duo: 1, squad: 3 };

interface Championship {
  id: string;
  mode: Mode;
  title?: string;
  /** epoch ms of the start */
  startAt?: number;
  totalSlots?: number;
  prize?: string;
  entryFee?: number;
  status?: 'open' | 'started' | 'ended' | 'cancelled';
  winner?: string;
  slots?: Record<string, Slot>;
}

const MODES: Mode[] = ['solo', 'duo', 'squad'];
// players (solo) / teams (duo, squad) in every round
const ROUNDS: Record<Mode, { unit: string; counts: [number, number, number]; winner: string }> = {
  solo: { unit: 'Players', counts: [48, 24, 12], winner: '1 Winner' },
  duo: { unit: 'Teams', counts: [24, 14, 8], winner: '1 Team Winner' },
  squad: { unit: 'Teams', counts: [12, 6, 3], winner: '1 Team Winner' },
};
const TITLE: Record<Mode, string> = { solo: 'SOLO CHAMPIONSHIP', duo: 'DUO CHAMPIONSHIP', squad: 'SQUAD CHAMPIONSHIP' };

const fmtDate = (t?: number) =>
  t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).replace(' at ', ', ') : 'TBA';

export const CrazyChampionshipView: React.FC = () => {
  const { goBack, firebaseUser, user } = useApp();
  const [mode, setMode] = useState<Mode>('solo');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [team, setTeam] = useState('');
  const [mates, setMates] = useState('');
  const all = useDbValue<Record<string, Omit<Championship, 'id'>>>('crazyChampionships').data;

  // newest open (or running) championship of the chosen mode
  const champ = useMemo<Championship | null>(() => {
    const list = Object.entries(all || {})
      .map(([id, c]) => ({ id, ...c }) as Championship)
      .filter((c) => c.mode === mode && c.status !== 'cancelled')
      .sort((a, b) => (b.startAt || 0) - (a.startAt || 0));
    // a running / open championship first, otherwise the latest finished one (shows the champion)
    return list.find((c) => c.status !== 'ended') || list[0] || null;
  }, [all, mode]);

  const cfg = ROUNDS[mode];
  const total = champ?.totalSlots || cfg.counts[0];
  const slots: Record<string, Slot> = champ?.slots || {};
  const joined = Object.keys(slots).length;
  const myUid = firebaseUser?.uid || '';
  const mySlot = Object.entries(slots).find(([, s]) => s?.uid === myUid)?.[0];
  const ended = champ?.status === 'ended';
  const started = !!champ && (ended || champ.status === 'started' || (!!champ.startAt && champ.startAt <= Date.now()));
  const full = joined >= total;

  const label = ended ? 'ENDED' : started ? 'STARTED' : mySlot ? `JOINED • SLOT ${mySlot}` : full ? 'FULL' : 'JOIN NOW';
  const canJoin = !!champ && !started && !mySlot && !full && !busy;

  const join = async () => {
    if (!champ || !canJoin || !myUid) return;
    const need = MATES[mode];
    const mateList = mates.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
    if (need > 0 && (team.trim().length < 2 || mateList.length < need)) {
      setMsg(`Enter your team name and ${need} teammate name${need > 1 ? 's' : ''} (comma separated).`);
      return;
    }
    const entry: Slot = need > 0 ? { uid: myUid, name: team.trim().slice(0, 40), members: [user?.name || 'Player', ...mateList.slice(0, need)].join(', ').slice(0, 150), round: 1 } : { uid: myUid, name: (user?.name || 'Player').slice(0, 40), round: 1 };
    setBusy(true);
    setMsg('');
    try {
      // take the first empty slot; the database rules make sure a slot can only be taken once
      for (let n = 1; n <= total; n++) {
        if (slots[String(n)]) continue;
        const res = await runTransaction(ref(db, `crazyChampionships/${champ.id}/slots/${n}`), (cur) => (cur ? undefined : entry));
        if (res.committed) return;
      }
      setMsg('Slots are full.');
    } catch {
      setMsg('Could not join. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const Round: React.FC<{ head: string; big: string; sub: string; bg: string }> = ({ head, big, sub, bg }) => (
    <div className={`${bg} rounded-3xl py-5 px-4 text-center`}>
      <div className="text-[13px] font-bold text-white tracking-wide">{head}</div>
      <div className="text-[34px] leading-tight font-black text-white">{big}</div>
      <div className="text-[15px] text-blue-100/90">{sub}</div>
    </div>
  );
  const Arrow = () => <div className="text-center text-slate-300 text-xl leading-none py-1.5">↓</div>;

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#0a1124] text-white pb-32 select-none">
      <header className="sticky top-0 z-30 bg-[#0d1426] border-b border-slate-800 px-4 py-4 flex items-center gap-3">
        <button onClick={goBack} aria-label="Go Back" className="active:scale-90"><ArrowLeft className="w-6 h-6" /></button>
        <h1 className="font-black text-xl tracking-wide">CRAZY CHAMPIONSHIP</h1>
      </header>

      <div className="px-3.5 pt-4 space-y-0">
        <div className="grid grid-cols-3 gap-3 mb-3">
          {MODES.map((m) => (
            <button key={m} onClick={() => { setMode(m); setMsg(''); }} className={`py-4 rounded-2xl font-black text-lg tracking-wide transition-colors ${mode === m ? 'bg-[#2f5db0] text-white' : 'bg-[#14234a] text-[#3b82f6]'}`}>
              {m.toUpperCase()}
            </button>
          ))}
        </div>

        <Round head="ROUND 1 - QUALIFIERS" big={`${cfg.counts[0]} ${cfg.unit}`} sub={mode === 'solo' ? '1 Match · All players' : 'All teams'} bg="bg-[#1f4a85]" />
        <Arrow />
        <Round head="ROUND 2 - SEMI FINAL" big={`${cfg.counts[1]} ${cfg.unit}`} sub={`Top ${cfg.counts[1]} qualify`} bg="bg-[#2a5b9e]" />
        <Arrow />
        <Round head="ROUND 3 - GRAND FINAL" big={`${cfg.counts[2]} ${cfg.unit}`} sub={`Top ${cfg.counts[2]} qualify`} bg="bg-[#3b71ad]" />
        <Arrow />
        <div className="bg-[#966d1e] rounded-3xl py-5 px-4 text-center">
          <div className="text-[13px] font-bold tracking-wide">INDIA CHAMPION</div>
          <div className="text-[32px] leading-tight font-black">{cfg.winner} 🏆</div>
        </div>

        <h2 className="font-black text-2xl pt-8 pb-3">Match Join</h2>

        {!champ ? (
          <div className="border-2 border-dashed border-[#2f5db0] rounded-3xl py-12 px-4 text-center text-lg text-slate-300">
            Abhi koi {mode.toUpperCase()} championship open nahi hai.
          </div>
        ) : (
          <div className="rounded-3xl border-2 border-[#f5b82e] bg-[#12275a] p-4 shadow-[0_0_18px_rgba(245,184,46,.25)]">
            <div className="flex items-start justify-between gap-2">
              <div className="font-black text-xl text-[#f5b82e] flex items-center gap-1.5">🏆 {champ.title || TITLE[mode]}</div>
              <div className="text-sm text-slate-200 text-right shrink-0">{fmtDate(champ.startAt)}</div>
            </div>
            <div className="grid grid-cols-3 gap-2.5 mt-4">
              {[
                ['Prize', champ.prize || 'Final round'],
                ['Entry', champ.entryFee ? `${champ.entryFee} Coins` : 'FREE'],
                ['Spots', `${Math.max(0, total - joined)} left`],
              ].map(([k, v]) => (
                <div key={k} className="bg-[#26407a] rounded-2xl py-3 text-center">
                  <div className="font-black text-lg">{k}</div>
                  <div className="text-slate-200 text-base">{v}</div>
                </div>
              ))}
            </div>
            {champ.winner && <div className="mt-4 rounded-2xl bg-[#966d1e] py-3 text-center font-black text-lg">🏆 CHAMPION: {champ.winner}</div>}
            {canJoin && MATES[mode] > 0 && (
              <div className="mt-4 space-y-2">
                <input value={team} onChange={(e) => setTeam(e.target.value)} placeholder="Team name" maxLength={40} className="w-full rounded-xl bg-[#0a1124] border border-[#2f5db0] px-3 py-3 text-base text-white placeholder-slate-500 focus:outline-none" />
                <input value={mates} onChange={(e) => setMates(e.target.value)} placeholder={`${MATES[mode]} teammate name${MATES[mode] > 1 ? 's' : ''} (comma separated)`} className="w-full rounded-xl bg-[#0a1124] border border-[#2f5db0] px-3 py-3 text-base text-white placeholder-slate-500 focus:outline-none" />
              </div>
            )}
            <button onClick={join} disabled={!canJoin} className="mt-4 w-full py-4 rounded-2xl font-black text-2xl tracking-wide text-[#1a1203] bg-gradient-to-r from-[#f7ae27] to-[#ff8a00] disabled:opacity-90 active:scale-[.98] transition-transform">
              {busy ? 'JOINING…' : label}
            </button>
            {msg && <p className="mt-2 text-center text-sm text-red-300">{msg}</p>}
          </div>
        )}

        {champ && (
          <>
            <h2 className="font-black text-2xl pt-7">Slots</h2>
            <p className="text-lg text-slate-300 pb-3">{joined} / {total} {cfg.unit.toLowerCase()} joined</p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
              {Array.from({ length: total }, (_, i) => i + 1).map((n) => {
                const s = slots[String(n)];
                return (
                  <div key={n} className="flex items-stretch rounded-lg bg-[#141c33] overflow-hidden">
                    <div className="w-12 flex items-center justify-center text-lg text-slate-300 bg-[#181f36]">{n}</div>
                    <div className={`flex-1 m-1 rounded-md px-3 py-2 font-black text-[15px] truncate ${s ? 'bg-[#8a6a22] text-white' : 'bg-[#262c40]'}`}>{s ? <>{s.name}{(s.round || 1) > 1 && <span className="ml-1.5 text-[10px] text-amber-200">{s.round === 4 ? '🏆' : `R${s.round}`}</span>}</> : '\u00A0'}</div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
