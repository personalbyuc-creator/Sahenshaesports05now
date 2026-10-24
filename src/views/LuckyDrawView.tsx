import React, { useState } from 'react';
import { Ticket, Frown, Sparkles, Award } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TopBar } from '../components/TopBar';

export const LuckyDrawView: React.FC = () => {
  const { luckyDraws, buyLuckyDraw } = useApp();
  const [tab, setTab] = useState<'Upcoming' | 'Resulted'>('Upcoming');
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const statusKey = tab.toLowerCase() as 'upcoming' | 'resulted';
  const list = luckyDraws.filter((d) => d.status === statusKey);

  const handleBuy = async (id: string) => {
    const res = await buyLuckyDraw(id);
    setMsg({ text: res.message, error: !res.success });
    setTimeout(() => setMsg(null), 3000);
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#060b09] pb-24 select-none">
      <TopBar title="LUCKY DRAW" showBack />

      {/* Header Badge matching Page 15: Ticket icon & LUCKY DRAW */}
      <div className="flex items-center justify-center gap-2 pt-4 pb-2">
        <Ticket className="w-5 h-5 text-amber-400" />
        <h1 className="font-heading font-black text-xl text-slate-100 uppercase tracking-widest">
          LUCKY DRAW
        </h1>
      </div>

      {/* Tabs: Upcoming & Resulted matching Page 15 */}
      <div className="px-4 py-2">
        <div className="flex bg-[#0a1411] border border-slate-800 rounded-2xl p-1 gap-1">
          {(['Upcoming', 'Resulted'] as const).map((t) => {
            const isActive = tab === t;
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all ${
                  isActive
                    ? 'bg-[#10e5a5] text-slate-950 shadow-[0_0_12px_rgba(16,229,165,0.4)]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t}
              </button>
            );
          })}
        </div>
      </div>

      {/* Notification Toast */}
      {msg && (
        <div className="px-4 pt-2">
          <div
            className={`text-xs p-2.5 rounded-xl border text-center ${
              msg.error
                ? 'bg-red-950/60 border-red-500/50 text-red-300'
                : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
            }`}
          >
            {msg.text}
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 px-4 py-4 flex flex-col justify-start">
        {list.length === 0 ? (
          /* Exact Empty State matching Page 15 */
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-center">
            {/* Sad Face Icon matching screenshot */}
            <div className="w-20 h-20 rounded-full border-2 border-slate-500/80 flex items-center justify-center text-slate-400 mb-6">
              <Frown className="w-12 h-12 stroke-[1.8]" />
            </div>

            <p className="text-slate-300 font-medium text-sm tracking-wide">
              No upcoming lotteries found.
            </p>

            <button
              onClick={() => setTab(tab === 'Upcoming' ? 'Resulted' : 'Upcoming')}
              className="mt-6 text-xs text-emerald-400 font-semibold px-4 py-2 rounded-xl bg-emerald-950/40 border border-emerald-500/30 hover:border-emerald-400"
            >
              View Previous Results
            </button>
          </div>
        ) : (
          /* Lottery Draw Cards */
          <div className="space-y-4">
            {list.map((draw) => (
              <div
                key={draw.id}
                className="bg-[#091512] border border-amber-900/50 hover:border-amber-500/50 rounded-2xl p-4 space-y-3 shadow-md transition-all"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 uppercase">
                    {draw.endTime}
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-400">
                    Ticket: <span className="rupee font-sans">₹</span>{draw.ticketPrice}
                  </span>
                </div>

                <h3 className="font-heading font-bold text-base text-slate-100">
                  {draw.title}
                </h3>

                <div className="flex items-center justify-between bg-[#050c0a] p-3 rounded-xl border border-slate-800 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block">Grand Prize Pool</span>
                    <span className="text-base font-bold text-amber-400">
                      <span className="rupee font-sans">₹</span>{draw.prizePool.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-emerald-400 font-medium block mt-0.5">
                      🏆 {draw.winnersCount || 1} Winners (₹{(draw.prizePerWinner || draw.prizePool).toLocaleString()} each)
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 uppercase block">Tickets Sold</span>
                    <span className="text-sm font-bold text-slate-200 font-mono">
                      {draw.soldTickets} / {draw.totalTickets}
                    </span>
                  </div>
                </div>

                {draw.status === 'upcoming' ? (
                  <button
                    onClick={() => handleBuy(draw.id)}
                    className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase tracking-wider shadow-[0_0_15px_rgba(16,229,165,0.4)] active:scale-95 transition-all"
                  >
                    Buy Ticket (<span className="font-sans">₹</span>{draw.ticketPrice})
                  </button>
                ) : (
                  <div className="bg-amber-950/40 border border-amber-500/40 p-2.5 rounded-xl flex items-center justify-between text-xs">
                    <span className="text-slate-300">Winner:</span>
                    <span className="font-bold text-amber-300 flex items-center gap-1">
                      <Award className="w-4 h-4 text-amber-400" />
                      {draw.winnerName || 'Announced'}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
