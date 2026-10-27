import React from 'react';

/** Preset icons (brand colour tile + white glyph). All drawn here, nothing is downloaded. */
export const ICON_PRESETS: { id: string; label: string; bg: string; hosts: string[] }[] = [
  { id: 'youtube', label: 'YouTube', bg: '#ff0033', hosts: ['youtube.com', 'youtu.be'] },
  { id: 'instagram', label: 'Instagram', bg: 'linear-gradient(45deg,#f09433,#dc2743 55%,#bc1888)', hosts: ['instagram.com'] },
  { id: 'facebook', label: 'Facebook', bg: '#1877f2', hosts: ['facebook.com', 'fb.com', 'fb.me'] },
  { id: 'x', label: 'X / Twitter', bg: '#111111', hosts: ['twitter.com', 'x.com'] },
  { id: 'telegram', label: 'Telegram', bg: '#229ed9', hosts: ['t.me', 'telegram.me', 'telegram.org'] },
  { id: 'whatsapp', label: 'WhatsApp', bg: '#25d366', hosts: ['wa.me', 'whatsapp.com', 'chat.whatsapp.com'] },
  { id: 'discord', label: 'Discord', bg: '#5865f2', hosts: ['discord.gg', 'discord.com'] },
  { id: 'website', label: 'Website', bg: '#10b981', hosts: [] },
  { id: 'email', label: 'Email', bg: '#f59e0b', hosts: ['mailto'] },
  { id: 'phone', label: 'Call', bg: '#14b8a6', hosts: ['tel'] },
  { id: 'support', label: 'Support', bg: '#06b6d4', hosts: [] },
  { id: 'link', label: 'Link', bg: '#64748b', hosts: [] },
];

/** Picks the icon from the link (youtube.com → YouTube …). */
export const detectIcon = (url: string): string => {
  const u = url.trim().toLowerCase();
  if (u.startsWith('mailto:')) return 'email';
  if (u.startsWith('tel:')) return 'phone';
  for (const p of ICON_PRESETS) if (p.hosts.some((h) => h !== 'mailto' && h !== 'tel' && u.includes(h))) return p.id;
  return 'website';
};

const Glyph: React.FC<{ id: string }> = ({ id }) => {
  const w = { fill: '#fff' };
  const s = { fill: 'none', stroke: '#fff', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (id) {
    case 'youtube':
      return <path d="M9.4 7.4v9.2l7.8-4.6z" {...w} />;
    case 'instagram':
      return (
        <>
          <rect x="4.5" y="4.5" width="15" height="15" rx="4.5" {...s} />
          <circle cx="12" cy="12" r="3.4" {...s} />
          <circle cx="16.6" cy="7.4" r="1.1" {...w} />
        </>
      );
    case 'facebook':
      return <path d="M13.6 21v-8h2.7l.4-3.2h-3.1V7.9c0-.9.3-1.5 1.6-1.5h1.7V3.5c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.1H7.3V13h2.9v8z" {...w} />;
    case 'x':
      return <path d="M6 5l12 14M18 5L6 19" {...s} strokeWidth={2.4} />;
    case 'telegram':
      return <path d="M21 4L3 11.2l5.6 1.9L10 18.5l2.6-3 4.6 3.5z" {...w} />;
    case 'whatsapp':
      return (
        <>
          <path d="M12 4a8 8 0 0 0-6.9 12L4 20l4.2-1.1A8 8 0 1 0 12 4z" {...s} strokeWidth={1.8} />
          <path d="M9.3 8.9c.2 2.2 2.2 4.3 4.4 5.3l1.3-1.3-1.7-1-.9.6c-.8-.4-1.6-1.2-2-2l.6-.9-1-1.7z" {...w} />
        </>
      );
    case 'discord':
      return (
        <>
          <path d="M5 7.6c1.6-1 3.3-1.5 5-1.7l.4.9a9 9 0 0 1 3.2 0l.4-.9c1.7.2 3.4.7 5 1.7 1.5 3 2.2 6 2 9.2-1.6 1.2-3.2 1.9-4.8 2.3l-1-1.6c.5-.2 1-.4 1.4-.7l-.3-.3a9.5 9.5 0 0 1-9.4 0l-.3.3c.4.3.9.5 1.4.7l-1 1.6c-1.6-.4-3.2-1.1-4.8-2.3-.2-3.2.5-6.2 2-9.2z" {...w} />
          <circle cx="9.4" cy="12.6" r="1.3" fill="#5865f2" />
          <circle cx="14.6" cy="12.6" r="1.3" fill="#5865f2" />
        </>
      );
    case 'website':
      return (
        <>
          <circle cx="12" cy="12" r="8" {...s} strokeWidth={1.8} />
          <path d="M4 12h16M12 4c2.4 2.2 3.6 4.9 3.6 8s-1.2 5.8-3.6 8c-2.4-2.2-3.6-4.9-3.6-8S9.6 6.2 12 4z" {...s} strokeWidth={1.6} />
        </>
      );
    case 'email':
      return (
        <>
          <rect x="3.5" y="6" width="17" height="12" rx="2.5" {...s} strokeWidth={1.8} />
          <path d="M4.5 8l7.5 5.5L19.5 8" {...s} strokeWidth={1.8} />
        </>
      );
    case 'phone':
      return <path d="M7 4.5l2.6 3.2-1.5 2.1c1 2 2.6 3.6 4.6 4.6l2.1-1.5 3.2 2.6-1.2 2.6c-5.8.2-12.3-6.3-12-12z" {...w} />;
    case 'support':
      return (
        <>
          <path d="M5 13v-1a7 7 0 0 1 14 0v1" {...s} strokeWidth={1.8} />
          <rect x="3.5" y="12.5" width="4" height="6" rx="1.6" {...w} />
          <rect x="16.5" y="12.5" width="4" height="6" rx="1.6" {...w} />
          <path d="M18.5 18.5c0 1.6-1.6 2.5-4 2.5" {...s} strokeWidth={1.6} />
        </>
      );
    default:
      return <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" {...s} strokeWidth={1.9} />;
  }
};

/** Rounded tile with the icon. `iconUrl` (custom logo) wins over the preset. */
export const SocialIcon: React.FC<{ icon?: string; iconUrl?: string; size?: number; className?: string }> = ({ icon = 'link', iconUrl, size = 44, className = '' }) => {
  const preset = ICON_PRESETS.find((p) => p.id === icon) || ICON_PRESETS[ICON_PRESETS.length - 1];
  const radius = Math.round(size * 0.28);
  if (iconUrl) {
    return <img src={iconUrl} alt="" loading="lazy" style={{ width: size, height: size, borderRadius: radius }} className={`object-cover bg-slate-800 border border-white/10 ${className}`} onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} />;
  }
  return (
    <span style={{ width: size, height: size, borderRadius: radius, background: preset.bg }} className={`inline-flex items-center justify-center shadow-lg border border-white/10 shrink-0 ${className}`}>
      <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58}>
        <Glyph id={preset.id} />
      </svg>
    </span>
  );
};
