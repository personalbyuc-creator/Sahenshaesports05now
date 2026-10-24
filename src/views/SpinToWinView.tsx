import React, { useState, useRef } from 'react';
import confetti from 'canvas-confetti';
import { Ticket, DollarSign, Sparkles, Award } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TopBar } from '../components/TopBar';
import { WHEEL_SEGMENTS, WheelSegment } from '../utils/rewards';
import { sound } from '../utils/sound';

export const SpinToWinView: React.FC = () => {
  const {
    spinTickets,
    spinEarnedCoins,
    spinMatchProgress,
    executeSpin,
  } = useApp();

  const [isSpinning, setIsSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [winResult, setWinResult] = useState<WheelSegment | null>(null);

  const wheelRef = useRef<HTMLDivElement>(null);

  const handleSpinClick = async () => {
    if (isSpinning || spinTickets <= 0) return;

    try {
      setIsSpinning(true);
      setWinResult(null);

      // Execute logic to pick winning segment
      const targetSegment = await executeSpin();
      const segmentIndex = WHEEL_SEGMENTS.findIndex((s) => s.id === targetSegment.id);

      // Segments are 60 degrees each.
      // Index 0 is at top (-30 to +30 deg).
      // To land on index i at the top pointer (0 deg / 12 o'clock):
      // Target rotation angle = 360 - (i * 60) + random jitter between -15 and +15
      const sliceAngle = 360 / WHEEL_SEGMENTS.length;
      const targetAngle = 360 - segmentIndex * sliceAngle;
      const fullRotations = 5 * 360; // 5 full turns
      const totalNewRotation = rotation + fullRotations + targetAngle - (rotation % 360);

      // Sound ticks during spin
      let tickInterval = 60;
      const tickTimer = setInterval(() => {
        sound.playTick();
      }, tickInterval);

      setRotation(totalNewRotation);

      // Animation finishes after 4.5 seconds
      setTimeout(() => {
        clearInterval(tickTimer);
        setIsSpinning(false);
        setWinResult(targetSegment);

        if (targetSegment.type === 'mega_jackpot' || targetSegment.type === 'mini_jackpot') {
          sound.playJackpot();
        } else {
          sound.playCoin();
        }

        // Trigger victory confetti
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#00e599', '#00f2fe', '#f59e0b', '#ec4899'],
        });
      }, 4500);
    } catch (err: unknown) {
      setIsSpinning(false);
      const message = err instanceof Error ? err.message : 'Spin failed.';
      alert(message);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#060b09] pb-24 select-none">
      <TopBar title="SPIN TO WIN" showBack />

      <div className="flex-1 px-4 py-3 flex flex-col items-center max-w-md mx-auto w-full space-y-4">
        {/* Title & Description matching Page 11 & 12 */}
        <div className="text-center space-y-1">
          <h1 className="font-heading font-black text-2xl text-slate-100 tracking-wide">
            Spin to Win
          </h1>
          <p className="text-[11px] leading-relaxed text-slate-300 max-w-xs mx-auto">
            Earn 1 free spin for every 5 matches (₹10 or more entry fee) you play whose results are declared. Cancelled matches don't count. Coins you win are credited to your Bonus Balance!
          </p>
        </div>

        {/* 2 Stat Cards: Tickets and Earned Coins */}
        <div className="w-full grid grid-cols-2 gap-3">
          {/* Tickets */}
          <div className="bg-[#091512] border border-slate-800 rounded-2xl p-3 flex flex-col items-center justify-center">
            <span className="text-xs text-slate-400 font-medium">Tickets</span>
            <div className="flex items-center gap-1.5 mt-1">
              <Ticket className="w-5 h-5 text-amber-400" />
              <span className="font-cyber font-bold text-lg text-slate-100">
                {spinTickets}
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
                {spinEarnedCoins}
              </span>
            </div>
          </div>
        </div>

        {/* Progress to next ticket: 0/5 matches */}
        <div className="w-full bg-[#091512] border border-slate-800/80 rounded-2xl p-3">
          <div className="flex justify-between items-center text-xs text-slate-300 mb-1.5 font-medium">
            <span>Progress to next ticket</span>
            <span className="font-mono text-emerald-400">{spinMatchProgress} / 5 matches</span>
          </div>
          <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 rounded-full transition-all duration-300"
              style={{ width: `${(spinMatchProgress / 5) * 100}%` }}
            ></div>
          </div>
        </div>

        {/* Interactive Spin Wheel matching Page 11 & 12 */}
        <div className="relative w-64 h-64 sm:w-72 sm:h-72 my-2 flex items-center justify-center">
          {/* Top Indicator Arrow (Pointer) */}
          <div className="absolute -top-3 z-30 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            <div className="w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[20px] border-t-white"></div>
          </div>

          {/* Wheel Disc */}
          <div
            ref={wheelRef}
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: isSpinning
                ? 'transform 4.5s cubic-bezier(0.15, 0.9, 0.25, 1)'
                : 'none',
            }}
            className="w-full h-full rounded-full relative overflow-hidden shadow-[0_0_35px_rgba(0,0,0,0.9)] border-4 border-slate-800"
          >
            {/* 6 Conic Slices matching Page 11 & 12 */}
            <svg viewBox="0 0 100 100" className="w-full h-full">
              {/* Slices:
                  0: 500 MEGA JACKPOT (pink #ec4899)
                  1: 1 (slate #64748b)
                  2: 2 (cyan #06b6d4)
                  3: 5 (emerald #10b981)
                  4: 10 (orange #f97316)
                  5: 50 MINI JACKPOT (yellow #eab308)
              */}
              {/* Segment 0: 300 to 360 (or -30 to 30) */}
              <path d="M50 50 L50 0 A50 50 0 0 1 93.3 25 Z" fill="#ec4899" />
              {/* Segment 1: 30 to 90 */}
              <path d="M50 50 L93.3 25 A50 50 0 0 1 93.3 75 Z" fill="#64748b" />
              {/* Segment 2: 90 to 150 */}
              <path d="M50 50 L93.3 75 A50 50 0 0 1 50 100 Z" fill="#06b6d4" />
              {/* Segment 3: 150 to 210 */}
              <path d="M50 50 L50 100 A50 50 0 0 1 6.7 75 Z" fill="#10b981" />
              {/* Segment 4: 210 to 270 */}
              <path d="M50 50 L6.7 75 A50 50 0 0 1 6.7 25 Z" fill="#f97316" />
              {/* Segment 5: 270 to 330 */}
              <path d="M50 50 L6.7 25 A50 50 0 0 1 50 0 Z" fill="#eab308" />

              {/* Segment Labels */}
              {/* 500 MEGA JACKPOT */}
              <g transform="translate(68, 20) rotate(30)">
                <text x="0" y="-3" fill="#ffffff" fontSize="4" fontWeight="900" textAnchor="middle">500</text>
                <text x="0" y="2" fill="#ffffff" fontSize="3" fontWeight="bold" textAnchor="middle">MEGA</text>
                <text x="0" y="6" fill="#ffffff" fontSize="3" fontWeight="bold" textAnchor="middle">JACKPOT</text>
              </g>

              {/* 1 */}
              <g transform="translate(80, 50) rotate(90)">
                <text x="0" y="2" fill="#ffffff" fontSize="8" fontWeight="bold" textAnchor="middle">1</text>
              </g>

              {/* 2 */}
              <g transform="translate(68, 80) rotate(150)">
                <text x="0" y="2" fill="#ffffff" fontSize="8" fontWeight="bold" textAnchor="middle">2</text>
              </g>

              {/* 5 */}
              <g transform="translate(32, 80) rotate(210)">
                <text x="0" y="2" fill="#ffffff" fontSize="8" fontWeight="bold" textAnchor="middle">5</text>
              </g>

              {/* 10 */}
              <g transform="translate(20, 50) rotate(270)">
                <text x="0" y="2" fill="#ffffff" fontSize="8" fontWeight="bold" textAnchor="middle">10</text>
              </g>

              {/* 50 MINI JACKPOT */}
              <g transform="translate(32, 20) rotate(330)">
                <text x="0" y="-3" fill="#1e1b4b" fontSize="4" fontWeight="900" textAnchor="middle">50</text>
                <text x="0" y="2" fill="#1e1b4b" fontSize="3" fontWeight="bold" textAnchor="middle">MINI</text>
                <text x="0" y="6" fill="#1e1b4b" fontSize="3" fontWeight="bold" textAnchor="middle">JACKPOT</text>
              </g>
            </svg>
          </div>

          {/* Center Hub with glowing cyan sparkles matching screenshot */}
          <div className="absolute z-20 w-16 h-16 rounded-full bg-[#10e5a5] border-4 border-[#060b09] shadow-[0_0_20px_rgba(16,229,165,0.8)] flex items-center justify-center">
            <Sparkles className="w-8 h-8 text-white fill-white" />
          </div>
        </div>

        {/* Spin Now Button matching Page 12 */}
        <div className="w-full pt-1 space-y-2">
          <button
            onClick={handleSpinClick}
            disabled={isSpinning || spinTickets <= 0}
            className={`w-full py-3.5 px-4 rounded-2xl font-cyber font-bold text-sm tracking-wider uppercase flex items-center justify-center gap-2 transition-all ${
              spinTickets > 0 && !isSpinning
                ? 'bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 shadow-[0_0_25px_rgba(16,229,165,0.5)] active:scale-[0.98]'
                : 'bg-emerald-950/60 border border-emerald-900/60 text-emerald-400/60 cursor-not-allowed'
            }`}
          >
            <span>🔄</span>
            <span>SPIN NOW ({spinTickets} TICKETS)</span>
          </button>
        </div>
      </div>

      {/* Win Modal Celebration */}
      {winResult && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-[#091512] border-2 border-emerald-400 rounded-3xl p-6 text-center shadow-[0_0_30px_rgba(16,229,165,0.4)] space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/20 border border-emerald-400/80 flex items-center justify-center">
              <Award className="w-10 h-10 text-emerald-400" />
            </div>

            <div>
              <span className="text-[10px] text-emerald-400 font-bold tracking-widest uppercase">
                Congratulations!
              </span>
              <h3 className="font-heading font-black text-2xl text-slate-100 mt-1">
                You Won {winResult.value} Coins!
              </h3>
              <p className="text-xs text-slate-300 mt-1">
                ₹{winResult.value} has been credited to your Bonus Balance.
              </p>
            </div>

            <button
              onClick={() => setWinResult(null)}
              className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold py-3 rounded-xl text-xs uppercase tracking-wider"
            >
              Collect & Continue
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
