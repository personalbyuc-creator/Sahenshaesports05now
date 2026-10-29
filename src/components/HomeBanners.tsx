import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CrestLogo } from './CrestLogo';
import { BannerItem, BannerSection, BannerTheme, ScreenType } from '../types';

const THEMES: Record<BannerTheme, { bg: string; glow: string; chip: string }> = {
  emerald: { bg: 'from-[#052e22] via-[#064e3b] to-[#022c22]', glow: 'bg-emerald-400/25', chip: 'bg-emerald-400 text-slate-950' },
  cyan: { bg: 'from-[#082f49] via-[#0c4a6e] to-[#083344]', glow: 'bg-cyan-400/25', chip: 'bg-cyan-400 text-slate-950' },
  amber: { bg: 'from-[#451a03] via-[#78350f] to-[#422006]', glow: 'bg-amber-400/25', chip: 'bg-amber-400 text-slate-950' },
  purple: { bg: 'from-[#2e1065] via-[#4c1d95] to-[#1e1b4b]', glow: 'bg-purple-400/25', chip: 'bg-purple-300 text-slate-950' },
  rose: { bg: 'from-[#4c0519] via-[#881337] to-[#3f0d1d]', glow: 'bg-rose-400/25', chip: 'bg-rose-300 text-slate-950' },
};

/** Home carousel: slides every 3 seconds, swipe to change, tap to open the banner's link. */
export const HomeBanners: React.FC<{ section?: BannerSection; className?: string }> = ({ section = 'home', className = '' }) => {
  const { banners: allBanners, navigateTo, openMatch } = useApp();
  // each page shows only the banners the admin set for that page – nothing set = nothing shown
  const banners = React.useMemo(() => allBanners.filter((b) => (b.section || 'home') === section), [allBanners, section]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const moved = useRef(false);
  const count = banners.length;

  useEffect(() => {
    if (index >= count) setIndex(0);
  }, [count, index]);

  useEffect(() => {
    if (count < 2 || paused) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % count), 3000);
    return () => clearInterval(t);
  }, [count, paused]);

  if (count === 0) return null;

  const open = (b: BannerItem) => {
    const v = (b.linkValue || '').trim();
    if (b.linkType === 'url' && v) {
      const url = /^https?:\/\//i.test(v) ? v : `https://${v}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    } else if (b.linkType === 'match' && v) openMatch(v);
    else if (b.linkType === 'category' && v) navigateTo('matches', v);
    else if (b.linkType === 'screen' && v && v !== 'home') navigateTo(v as ScreenType);
  };

  const onTouchStart = (e: React.TouchEvent) => {
    touchX.current = e.touches[0].clientX;
    moved.current = false;
    setPaused(true);
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchX.current;
    touchX.current = null;
    setPaused(false);
    if (start === null) return;
    const dx = e.changedTouches[0].clientX - start;
    if (Math.abs(dx) > 40) {
      moved.current = true;
      setIndex((i) => (dx < 0 ? (i + 1) % count : (i - 1 + count) % count));
    }
  };

  return (
    <div className={`relative select-none ${className}`} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="overflow-hidden rounded-3xl border border-emerald-900/60 shadow-[0_8px_30px_rgba(0,0,0,0.45)]" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div className="flex transition-transform duration-500 ease-out" style={{ transform: `translateX(-${index * 100}%)` }}>
          {banners.map((b) => {
            const th = THEMES[b.theme || 'emerald'] || THEMES.emerald;
            const clickable = b.linkType !== 'none' && !(b.linkType === 'screen' && b.linkValue === 'home');
            return (
              <div
                key={b.id}
                onClick={() => {
                  if (moved.current) return;
                  open(b);
                }}
                className={`relative w-full shrink-0 h-40 ${clickable ? 'cursor-pointer' : ''}`}
              >
                {b.type === 'image' && b.image ? (
                  <>
                    <img src={b.image} alt={b.title || 'Banner'} loading="lazy" draggable={false} className="absolute inset-0 w-full h-full object-cover" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                    {(b.title || b.subtitle) && (
                      <div className="absolute left-4 right-4 bottom-3">
                        {b.title && <h3 className="font-heading font-black text-lg text-white leading-tight drop-shadow">{b.title}</h3>}
                        {b.subtitle && <p className="text-[11px] text-slate-200 drop-shadow line-clamp-1">{b.subtitle}</p>}
                      </div>
                    )}
                  </>
                ) : (
                  <div className={`absolute inset-0 bg-gradient-to-br ${th.bg} px-5 py-4 flex items-center`}>
                    <div className={`absolute -right-10 -top-10 w-44 h-44 rounded-full blur-3xl ${th.glow}`} />
                    <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(135deg,#fff 0 1px,transparent 1px 14px)' }} />
                    <div className="relative z-10 flex-1 min-w-0 pr-2">
                      <span className={`inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${th.chip}`}>
                        <Sparkles className="w-3 h-3" /> Sahensha
                      </span>
                      <h3 className="font-heading font-black text-xl text-white leading-tight mt-2 uppercase tracking-wide">{b.title}</h3>
                      {b.subtitle && <p className="text-[11px] text-slate-200/90 mt-1 leading-snug line-clamp-2">{b.subtitle}</p>}
                      {clickable && (
                        <span className="inline-flex items-center gap-1 mt-2.5 text-[11px] font-bold text-white/90">
                          Tap to open <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <div className="relative z-10 shrink-0 scale-[0.8] origin-right opacity-95 drop-shadow-[0_0_18px_rgba(255,255,255,0.25)]">
                      <CrestLogo size="lg" />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {count > 1 && (
        <div className="flex justify-center gap-1.5 mt-2.5">
          {banners.map((b, i) => (
            <button key={b.id} onClick={() => setIndex(i)} aria-label={`Banner ${i + 1}`} className={`h-1.5 rounded-full transition-all ${i === index ? 'w-6 bg-emerald-400' : 'w-1.5 bg-slate-600'}`} />
          ))}
        </div>
      )}
    </div>
  );
};
