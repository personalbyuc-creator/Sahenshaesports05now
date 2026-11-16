import React, { useId } from 'react';

/**
 * Hand-drawn gold coin used everywhere instead of a currency symbol.
 * 1 Coin = 1 unit. Size follows the surrounding text (1em) unless `size` is given.
 */
export function Coin({ size, className = '', title }: { size?: number | string; className?: string; title?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const s = size ?? '1em';
  return (
    <svg
      viewBox="0 0 32 32"
      width={s}
      height={s}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      className={`inline-block align-[-0.15em] mr-[0.2em] shrink-0 ${className}`}
      style={{ filter: 'drop-shadow(0 1px 1.5px rgba(0,0,0,0.45))' }}
    >
      <defs>
        <linearGradient id={`cr${uid}`} x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff3a8" />
          <stop offset="0.45" stopColor="#f5b50a" />
          <stop offset="1" stopColor="#a65f00" />
        </linearGradient>
        <radialGradient id={`cf${uid}`} cx="0.35" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#ffe36b" />
          <stop offset="0.55" stopColor="#f2a900" />
          <stop offset="1" stopColor="#c97a00" />
        </radialGradient>
        <linearGradient id={`cg${uid}`} x1="10" y1="8" x2="22" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fffbe0" />
          <stop offset="1" stopColor="#e39a00" />
        </linearGradient>
      </defs>
      {/* outer rim */}
      <circle cx="16" cy="16" r="15" fill={`url(#cr${uid})`} />
      {/* milled edge */}
      <circle cx="16" cy="16" r="13.4" fill="none" stroke="#8a4f00" strokeOpacity="0.55" strokeWidth="0.8" strokeDasharray="1.1 1.1" />
      {/* face */}
      <circle cx="16" cy="16" r="12" fill={`url(#cf${uid})`} />
      <circle cx="16" cy="16" r="10.2" fill="none" stroke="#fff1a0" strokeOpacity="0.75" strokeWidth="0.9" />
      {/* embossed star */}
      <path
        d="M16 7.6l2.45 5.02 5.55.78-4.02 3.9.95 5.5L16 20.2l-4.93 2.6.95-5.5-4.02-3.9 5.55-.78z"
        fill="#9a5a00"
        opacity="0.45"
        transform="translate(0 0.8)"
      />
      <path
        d="M16 7.6l2.45 5.02 5.55.78-4.02 3.9.95 5.5L16 20.2l-4.93 2.6.95-5.5-4.02-3.9 5.55-.78z"
        fill={`url(#cg${uid})`}
      />
      {/* shine */}
      <path d="M6.2 11.2A11 11 0 0 1 14.5 5" fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export default Coin;
