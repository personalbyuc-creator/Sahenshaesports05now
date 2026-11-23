import React, { useMemo, useState } from 'react';
import { Loader2, CalendarClock } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { adminCreateMatchSeries, seriesTimes, seriesCountForWindow, seriesTitle, SERIES_MAX, MatchInput } from '../../services/matches';
import { toLocalInput, fromLocalInput, num } from '../../utils/format';
import { DEFAULT_RULES } from '../MatchDetailView';
import { Btn, Field, inputCls, Modal } from './ui';
import { NumInput } from '../../components/NumInput';
import { ImageInput } from '../../components/ImageInput';

const GAPS: [number, string][] = [[30, '30 min'], [60, '1 hour'], [90, '1.5 hours'], [120, '2 hours']];
const fmt = (t: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

/** Create many matches in one go: category → title → how many → gap between matches → Create. */
export const AutoMatchModal: React.FC<{ allowed?: string[]; onClose: () => void; onDone: (msg: string, err?: boolean) => void }> = ({ allowed, onClose, onDone }) => {
  const { games: allGames } = useApp();
  const games = allowed ? allGames.filter((g) => allowed.includes(g.id)) : allGames;
  const first = Math.ceil((Date.now() + 3600_000) / 1800_000) * 1800_000; // next half hour, at least 1 h from now
  const [f, setF] = useState({
    gameId: games[0]?.id || '', title: '', startNumber: 1, count: 6, gapMin: 30, customGap: '', useEnd: false,
    startText: toLocalInput(first), endText: toLocalInput(first + 5 * 1800_000),
    map: 'Bermuda', matchType: 'Solo' as MatchInput['matchType'], perspective: 'TPP' as MatchInput['perspective'],
    entryFee: 10, perKill: 0, totalPrize: 200, totalSlots: 48, rankText: '', rulesText: DEFAULT_RULES.join('\n'), image: '',
  });
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  const gap = f.customGap ? num(f.customGap) : f.gapMin;
  const firstAt = fromLocalInput(f.startText) || 0;
  const endAt = fromLocalInput(f.endText) || 0;
  const count = f.useEnd ? seriesCountForWindow(firstAt, endAt, gap) : Math.min(SERIES_MAX, Math.max(0, Math.floor(num(f.count))));
  const times = useMemo(() => (gap >= 5 ? seriesTimes(firstAt, gap, count) : []), [firstAt, gap, count]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await adminCreateMatchSeries({
      base: {
        gameId: f.gameId, title: f.title, map: f.map, matchType: f.matchType, perspective: f.perspective,
        entryFee: num(f.entryFee), perKill: num(f.perKill), totalPrize: num(f.totalPrize), totalSlots: num(f.totalSlots),
        rankPrizes: f.rankText.split(',').map((x) => num(x.trim())).filter((x) => x > 0), rules: f.rulesText, image: f.image,
      },
      firstAt, gapMin: gap, count, startNumber: num(f.startNumber) || 1,
    });
    setBusy(false);
    if (r.ok) { onDone(`${r.created} matches created${r.failed ? ` (${r.failed} failed)` : ''} ✅`, !!r.failed); onClose(); }
    else onDone(r.error || 'Error', true);
  };

  return (
    <Modal title="⏱ Auto Create Matches" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-3">
        <Field label="1. Category">
          <select className={inputCls} value={f.gameId} onChange={(e) => set({ gameId: e.target.value })}>{games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        </Field>
        <Field label="2. Match title" hint="Number is added automatically: “BR SURVIVE MATCH NUMBER” → #126, #127… (or write {n} where the number should go)">
          <input required className={inputCls} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="BR SURVIVE MATCH NUMBER" />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="First match number"><NumInput min="0" className={inputCls} value={f.startNumber} onChange={(e) => set({ startNumber: Number(e.target.value) })} /></Field>
          <Field label="3. Kitne match banane hain" hint={f.useEnd ? 'End time se auto' : `Max ${SERIES_MAX}`}>
            <NumInput min="1" disabled={f.useEnd} className={`${inputCls} ${f.useEnd ? 'opacity-50' : ''}`} value={f.useEnd ? count : f.count} onChange={(e) => set({ count: Number(e.target.value) })} />
          </Field>
        </div>

        <Field label="4. Kitne gap me (har match ke beech)">
          <div className="flex flex-wrap gap-1.5">
            {GAPS.map(([m, l]) => (
              <button type="button" key={m} onClick={() => set({ gapMin: m, customGap: '' })} className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${!f.customGap && f.gapMin === m ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-[#080d1a] text-slate-300 border-[#1c2740]'}`}>{l}</button>
            ))}
            <input type="number" min={5} placeholder="Custom min" value={f.customGap} onChange={(e) => set({ customGap: e.target.value })} className={`${inputCls} !w-28 !py-1.5`} />
          </div>
        </Field>

        <Field label="First match ka time">
          <input type="datetime-local" required className={inputCls} value={f.startText} onChange={(e) => set({ startText: e.target.value })} />
        </Field>
        <label className="flex items-center gap-2 text-xs text-slate-300">
          <input type="checkbox" checked={f.useEnd} onChange={(e) => set({ useEnd: e.target.checked })} /> Time window use karo (first time se is end time tak har gap par match)
        </label>
        {f.useEnd && <Field label="Last match ka time (is time tak)"><input type="datetime-local" className={inputCls} value={f.endText} onChange={(e) => set({ endText: e.target.value })} /></Field>}

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-2.5 space-y-1">
          <p className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5"><CalendarClock className="w-3.5 h-3.5" /> Preview: {times.length} match{times.length === 1 ? '' : 'es'}</p>
          <div className="max-h-32 overflow-y-auto space-y-0.5">
            {times.map((t, i) => <p key={i} className="text-[11px] text-slate-300 truncate">{f.title.trim() ? seriesTitle(f.title, (num(f.startNumber) || 1) + i) : `Match #${(num(f.startNumber) || 1) + i}`} — <span className="text-emerald-300">{fmt(t)}</span></p>)}
            {!times.length && <p className="text-[11px] text-amber-300">Gap (min 5 minutes), count aur time check karo.</p>}
          </div>
        </div>

        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pt-1">Har match ki settings</p>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Map"><input className={inputCls} value={f.map} onChange={(e) => set({ map: e.target.value })} /></Field>
          <Field label="Type"><select className={inputCls} value={f.matchType} onChange={(e) => set({ matchType: e.target.value as MatchInput['matchType'] })}><option>Solo</option><option>Duo</option><option>Squad</option></select></Field>
          <Field label="Perspective"><select className={inputCls} value={f.perspective} onChange={(e) => set({ perspective: e.target.value as MatchInput['perspective'] })}><option>TPP</option><option>FPP</option></select></Field>
          <Field label="Total slots"><NumInput min="1" className={inputCls} value={f.totalSlots} onChange={(e) => set({ totalSlots: Number(e.target.value) })} /></Field>
          <Field label="Entry fee (Coins)"><NumInput min="0" className={inputCls} value={f.entryFee} onChange={(e) => set({ entryFee: Number(e.target.value) })} /></Field>
          <Field label="Per kill (Coins)"><NumInput min="0" className={inputCls} value={f.perKill} onChange={(e) => set({ perKill: Number(e.target.value) })} /></Field>
          <Field label="Total prize pool (Coins)"><NumInput min="0" className={inputCls} value={f.totalPrize} onChange={(e) => set({ totalPrize: Number(e.target.value) })} /></Field>
          <Field label="Rank prizes"><input className={inputCls} value={f.rankText} onChange={(e) => set({ rankText: e.target.value })} placeholder="100,60,40" /></Field>
        </div>
        <Field label="Match image (upload ya link – card me time ke niche dikhegi)">
          <ImageInput kind="admin" className={inputCls} value={f.image} onChange={(v) => set({ image: v })} placeholder="https://…/match-banner.jpg" />
        </Field>
        {f.image && <img src={f.image} alt="" className="w-full h-28 object-cover rounded-xl border border-slate-700" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />}
        <Field label="Match rules (one rule per line)"><textarea rows={4} className={inputCls} value={f.rulesText} onChange={(e) => set({ rulesText: e.target.value })} /></Field>

        <Btn type="submit" full disabled={busy || games.length === 0 || times.length === 0}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}{busy ? 'Creating…' : `Create ${times.length} matches`}</Btn>
      </form>
    </Modal>
  );
};
