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
      {/* Soft golden glow behind the logo */}
      <div className="absolute inset-0 rounded-xl bg-amber-500/25 blur-md" />
      <img
        src="/sahensha-logo.png"
        alt="Sahensha e-Sport"
        draggable={false}
        className="relative z-10 w-full h-full object-cover rounded-xl border border-amber-500/40"
      />
    </div>
  );
};
