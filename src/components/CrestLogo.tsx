import React from 'react';

interface CrestLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'crest' | 'minimal';
  className?: string;
  onClick?: () => void;
}

export const CrestLogo: React.FC<CrestLogoProps> = ({
  size = 'md',
  variant = 'crest',
  className = '',
  onClick,
}) => {
  if (variant === 'minimal') {
    const dim = size === 'sm' ? 'w-10 h-10 text-xs' : size === 'lg' ? 'w-24 h-24 text-base' : size === 'xl' ? 'w-28 h-28 text-lg' : 'w-16 h-16 text-sm';
    return (
      <div
        onClick={onClick}
        className={`${dim} bg-[#0c1613] border border-cyan-500/40 rounded-2xl flex items-center justify-center font-bold tracking-wider text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.25)] select-none ${className}`}
      >
        LOGO
      </div>
    );
  }

  const dimensions = {
    sm: 'w-9 h-9',
    md: 'w-12 h-12',
    lg: 'w-20 h-20',
    xl: 'w-28 h-28',
  }[size];

  return (
    <div
      onClick={onClick}
      className={`relative inline-flex items-center justify-center cursor-pointer select-none ${dimensions} ${className}`}
      title="Sahensha e-Sport"
    >
      {/* Outer ambient glow */}
      <div className="absolute inset-0 rounded-xl bg-gradient-to-t from-red-600/40 via-amber-500/20 to-yellow-400/40 blur-md opacity-75"></div>

      {/* SVG gaming crest */}
      <svg
        viewBox="0 0 120 120"
        className="w-full h-full relative z-10 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="crestGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="50%" stopColor="#eab308" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
          <linearGradient id="crestFire" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#7f1d1d" />
            <stop offset="50%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#f97316" />
          </linearGradient>
          <linearGradient id="shieldPlate" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1e1b4b" />
            <stop offset="50%" stopColor="#0f172a" />
            <stop offset="100%" stopColor="#020617" />
          </linearGradient>
        </defs>

        {/* Outer fiery wings / aura */}
        <path
          d="M60 5 C40 18 20 28 8 52 C22 48 35 55 42 68 C30 72 20 85 24 100 C36 94 48 88 60 115 C72 88 84 94 96 100 C100 85 90 72 78 68 C85 55 98 48 112 52 C100 28 80 18 60 5 Z"
          fill="url(#crestFire)"
        />

        {/* Golden outer crest border */}
        <path
          d="M60 12 C45 22 30 30 22 48 C30 46 40 50 45 60 C36 64 28 75 32 86 C42 82 50 78 60 98 C70 78 78 82 88 86 C92 75 84 64 75 60 C80 50 90 46 98 48 C90 30 75 22 60 12 Z"
          fill="url(#crestGold)"
          stroke="#78350f"
          strokeWidth="1.5"
        />

        {/* Center Shield plate */}
        <polygon
          points="60,25 86,38 82,72 60,92 38,72 34,38"
          fill="url(#shieldPlate)"
          stroke="url(#crestGold)"
          strokeWidth="2"
        />

        {/* Crown Helmet on top */}
        <path
          d="M48 42 L52 32 L60 38 L68 32 L72 42 L66 48 L54 48 Z"
          fill="url(#crestGold)"
          stroke="#78350f"
          strokeWidth="1"
        />
        {/* Helmet eye slits (glowing cyan) */}
        <rect x="52" y="44" width="6" height="2" rx="1" fill="#22d3ee" />
        <rect x="62" y="44" width="6" height="2" rx="1" fill="#22d3ee" />

        {/* Crossed Swords / Emblem detail */}
        <path d="M44 56 L76 76" stroke="url(#crestGold)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M76 56 L44 76" stroke="url(#crestGold)" strokeWidth="2.5" strokeLinecap="round" />

        {/* Banner with text "SAHENSHA E-SPORT" */}
        <rect x="14" y="80" width="92" height="18" rx="4" fill="#450a0a" stroke="url(#crestGold)" strokeWidth="1.5" />
        <text
          x="60"
          y="92"
          textAnchor="middle"
          fill="#fef08a"
          fontSize="7.5"
          fontWeight="bold"
          fontFamily="Impact, Rajdhani, sans-serif"
          letterSpacing="0.4"
        >
          SAHENSHA
        </text>
        <text
          x="60"
          y="97"
          textAnchor="middle"
          fill="#f87171"
          fontSize="5"
          fontWeight="900"
          fontFamily="Arial, sans-serif"
          letterSpacing="0.8"
        >
          E-SPORT
        </text>
      </svg>
    </div>
  );
};
