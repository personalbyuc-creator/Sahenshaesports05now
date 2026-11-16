import React from 'react';
import { ChevronDown } from 'lucide-react';
import { Match } from '../types';
import { Coin } from './Coin';

const ordinal = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

/** What the admin actually filled in when creating the match: rank prizes and/or per-kill reward. */
export const prizeParts = (m: Pick<Match, 'rankPrizes' | 'perKill' | 'totalPrize'>) => {
  const ranks = (m.rankPrizes || []).map((v) => Number(v) || 0).filter((v) => v > 0);
  const perKill = Number(m.perKill) || 0;
  return { ranks, perKill, hasAny: ranks.length > 0 || perKill > 0 };
};

/** Text shown inside the Prize Pool box. Falls back to rank total / per-kill when no pool amount was typed. */
export const prizePoolText = (m: Pick<Match, 'rankPrizes' | 'perKill' | 'totalPrize'>): string => {
  if ((Number(m.totalPrize) || 0) > 0) return `${m.totalPrize} Coins`;
  const { ranks, perKill } = prizeParts(m);
  if (ranks.length > 0) return `${ranks.reduce((a, b) => a + b, 0)} Coins`;
  if (perKill > 0) return `${perKill} Coins/kill`;
  return '0 Coins';
};

/** Small arrow button placed next to the Prize Pool value. Renders nothing if there is nothing to explain. */
export const PrizeArrow: React.FC<{ match: Match; open: boolean; onToggle: () => void }> = ({ match, open, onToggle }) => {
  if (!prizeParts(match).hasAny) return null;
  return (
    <button
      type="button"
      aria-label="Prize details"
      aria-expanded={open}
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
      className="inline-flex items-center justify-center w-4 h-4 ml-0.5 align-middle rounded-full bg-amber-400/15 text-amber-300 active:scale-90"
    >
      <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
  );
};

/** The details panel opened by the arrow: only the things the admin filled in. */
export const PrizePanel: React.FC<{ match: Match }> = ({ match }) => {
  const { ranks, perKill } = prizeParts(match);
  return (
    <div className="mt-2 rounded-xl border border-amber-400/30 bg-amber-400/5 px-3 py-2 text-[11px] space-y-1.5" onClick={(e) => e.stopPropagation()}>
      {ranks.length > 0 && (
        <div>
          <p className="text-[9px] uppercase font-bold text-slate-400 tracking-wider mb-1">Rank prizes</p>
          <div className="flex flex-wrap gap-1.5">
            {ranks.map((v, i) => (
              <span key={i} className="px-2 py-0.5 rounded-lg bg-[#050c0a] border border-slate-800 font-bold text-amber-300">{ordinal(i + 1)} • <Coin />{v}</span>
            ))}
          </div>
        </div>
      )}
      {perKill > 0 && (
        <p className="font-bold text-emerald-400">Per kill • <Coin />{perKill} <span className="text-slate-500 font-medium">for every kill</span></p>
      )}
    </div>
  );
};
