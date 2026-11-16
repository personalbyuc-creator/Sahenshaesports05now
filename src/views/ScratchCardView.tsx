import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { Gift, Sparkles, Award } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TopBar } from '../components/TopBar';
import { sound } from '../utils/sound';
import { Coin } from '../components/Coin';

export const ScratchCardView: React.FC = () => {
  const {
    scratchCards,
    scratchEarnedCoins,
    scratchMatchProgress,
    executeScratch,
  } = useApp();

  const [isRevealing, setIsRevealing] = useState(false);
  const [revealedPrize, setRevealedPrize] = useState<number | null>(null);
  const [showWinModal, setShowWinModal] = useState(false);

  const handleUseCard = async () => {
    if (isRevealing || scratchCards <= 0) return;

    try {
      setIsRevealing(true);
      sound.playScratch();

      const result = await executeScratch();
      setRevealedPrize(result.amount);

      setTimeout(() => {
        sound.playCoin();
        confetti({
          particleCount: 75,
          spread: 60,
          origin: { y: 0.6 },
          colors: ['#f97316', '#10e5a5', '#06b6d4', '#eab308'],
        });
        setIsRevealing(false);
        setShowWinModal(true);
      }, 900);
    } catch (err: unknown) {
      setIsRevealing(false);
      const message = err instanceof Error ? err.message : 'Action failed.';
      alert(message);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#060b09] pb-24 select-none">
      <TopBar title="SCRATCH CARD" showBack />

      <div className="flex-1 px-4 py-3 flex flex-col items-center max-w-md mx-auto w-full space-y-4">
        {/* Title & Description matching Page 13 */}
        <div className="text-center space-y-1">
          <h1 className="font-heading font-black text-2xl text-slate-100 tracking-wide">
            Scratch Card
          </h1>
          <p className="text-[11px] leading-relaxed text-slate-300 max-w-xs mx-auto">
            Earn 1 free scratch card for every 7 matches (5 Coins or more entry fee) you play whose results are declared. Just joining a match doesn't count — the match result must be declared. Cancelled matches don't count. Coins you win are credited to your Bonus Balance!
          </p>
        </div>

        {/* 2 Stat Cards: Cards and Earned Coins */}
        <div className="w-full grid grid-cols-2 gap-3">
          {/* Cards */}
          <div className="bg-[#091512] border border-slate-800 rounded-2xl p-3 flex flex-col items-center justify-center">
            <span className="text-xs text-slate-400 font-medium">Cards</span>
            <div className="flex items-center gap-1.5 mt-1">
              <Sparkles className="w-5 h-5 text-amber-400" />
              <span className="font-cyber font-bold text-lg text-slate-100">
                {scratchCards}
              </span>
            </div>
          </div>

          {/* Earned Coins */}
          <div className="bg-[#091512] border border-slate-800 rounded-2xl p-3 flex flex-col items-center justify-center">
            <span className="text-xs text-slate-400 font-medium">Earned Coins</span>
            <div className="flex items-center gap-1.5 mt-1">
              <div className="w-5 h-5 rounded-full bg-cyan-500/20 border border-cyan-400/80 flex items-center justify-center text-cyan-400 text-xs font-bold">
                $
              </div>
              <span className="font-cyber font-bold text-lg text-slate-100">
                {scratchEarnedCoins}
              </span>
            </div>
          </div>
        </div>

        {/* Progress to next card: 0/7 matches */}
        <div className="w-full bg-[#091512] border border-slate-800/80 rounded-2xl p-3">
          <div className="flex justify-between items-center text-xs text-slate-300 mb-1.5 font-medium">
            <span>Progress to next card</span>
            <span className="font-mono text-emerald-400">{scratchMatchProgress} / 7 matches</span>
          </div>
          <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-orange-500 to-amber-400 rounded-full transition-all duration-300"
              style={{ width: `${(scratchMatchProgress / 7) * 100}%` }}
            ></div>
          </div>
        </div>

        {/* Scratch Card Surface Container matching Page 13 */}
        <div className="w-full aspect-[4/3] max-w-xs bg-[#091512] border border-slate-800 rounded-3xl p-6 flex flex-col items-center justify-center text-center relative overflow-hidden shadow-2xl">
          {revealedPrize && !isRevealing ? (
            <div className="animate-in fade-in zoom-in duration-300 flex flex-col items-center">
              <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center mb-2">
                <span className="text-2xl font-black text-emerald-400"><Coin />{revealedPrize}</span>
              </div>
              <span className="font-heading font-bold text-lg text-slate-100">
                Congratulations!
              </span>
              <p className="text-xs text-emerald-400 mt-1">
                Won <Coin />{revealedPrize} Deposit Cash!
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center">
              <div className="w-20 h-20 rounded-2xl bg-slate-800/60 flex items-center justify-center mb-4 text-slate-300">
                <Gift className="w-12 h-12" />
              </div>
              <p className="text-xs text-slate-300 font-medium">
                Tap "Use Card" below to reveal a prize
              </p>
            </div>
          )}

          {isRevealing && (
            <div className="absolute inset-0 bg-black/70 backdrop-blur-xs flex flex-col items-center justify-center z-10">
              <Sparkles className="w-10 h-10 text-amber-400 animate-spin" />
              <span className="text-xs font-cyber font-bold text-emerald-400 mt-2">
                SCRATCHING...
              </span>
            </div>
          )}
        </div>

        {/* Action Button: USE CARD (X CARDS) */}
        <div className="w-full pt-2 space-y-2">
          <button
            onClick={handleUseCard}
            disabled={isRevealing || scratchCards <= 0}
            className={`w-full py-3.5 px-4 rounded-2xl font-cyber font-bold text-sm tracking-wider uppercase flex items-center justify-center gap-2 transition-all ${
              scratchCards > 0 && !isRevealing
                ? 'bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 shadow-[0_0_25px_rgba(16,229,165,0.5)] active:scale-[0.98]'
                : 'bg-emerald-950/60 border border-emerald-900/60 text-emerald-400/60 cursor-not-allowed'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>USE CARD ({scratchCards} CARDS)</span>
          </button>
        </div>
      </div>

      {/* Win Celebration Modal */}
      {showWinModal && revealedPrize && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-[#091512] border-2 border-orange-400 rounded-3xl p-6 text-center shadow-[0_0_30px_rgba(249,115,22,0.4)] space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-orange-500/20 border border-orange-400/80 flex items-center justify-center">
              <Award className="w-10 h-10 text-orange-400" />
            </div>

            <div>
              <span className="text-[10px] text-orange-400 font-bold tracking-widest uppercase">
                Lucky Winner!
              </span>
              <h3 className="font-heading font-black text-2xl text-slate-100 mt-1">
                Won <Coin />{revealedPrize} Cash!
              </h3>
              <p className="text-xs text-slate-300 mt-1">
                Credited to your Bonus wallet. It pays part of your tournament entry fee!
              </p>
            </div>

            <button
              onClick={() => {
                setShowWinModal(false);
                setRevealedPrize(null);
              }}
              className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold py-3 rounded-xl text-xs uppercase tracking-wider"
            >
              Collect Prize
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
