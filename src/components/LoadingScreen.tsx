import React from 'react';

export const LoadingScreen: React.FC = () => {
  return (
    <div className="fixed inset-0 bg-[#040706] z-50 flex flex-col items-center justify-center select-none">
      {/* Animated Glowing Infinity Loop */}
      <div className="relative w-36 h-20 flex items-center justify-center">
        <svg
          viewBox="0 0 100 50"
          className="w-full h-full animate-infinity-glow"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="infGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="50%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#10e5a5" />
            </linearGradient>
          </defs>
          <path
            d="M25 25 C12 12 5 38 25 38 C40 38 45 12 50 25 C55 38 60 12 75 12 C95 12 88 38 75 38 C60 38 55 12 50 25 C45 38 40 12 25 12 C5 12 12 38 25 38"
            stroke="url(#infGrad)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* Loading Text */}
      <p className="mt-6 text-[#10e5a5] font-cyber font-bold tracking-[0.3em] text-sm animate-pulse">
        LOADING...
      </p>
    </div>
  );
};
