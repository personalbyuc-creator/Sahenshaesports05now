import React from 'react';
import { ChevronRight, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SocialIcon } from './SocialIcon';

/** Profile: community channels (grid) + help & support (list). Everything is editable in Admin → Links. */
export const SocialLinksSection: React.FC = () => {
  const { socialLinks, vipActive } = useApp();
  const active = socialLinks.filter((l) => l.active !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const channels = active.filter((l) => l.kind === 'channel');
  const support = active.filter((l) => l.kind === 'support');
  // before the admin adds any support link the old Telegram support keeps working
  // Admin support is a VIP-only benefit: normal players do not see these links.
  const supportList = !vipActive ? [] : support.length > 0 ? support : [{ id: 'tg-default', title: 'Help & Support', url: 'https://t.me/sahenshaesports05', icon: 'telegram', kind: 'support' as const, note: 'Telegram: @sahenshaesports05', active: true, order: 0 }];

  return (
    <>
      {channels.length > 0 && (
        <div className="bg-[#08120f] border border-slate-800/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-400" />
            <h3 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Join our community</h3>
          </div>
          <div className="grid grid-cols-4 gap-3">
            {channels.map((l) => (
              <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-1.5 active:scale-95 transition-transform">
                <SocialIcon icon={l.icon} iconUrl={l.iconUrl} size={48} />
                <span className="text-[10px] font-semibold text-slate-300 text-center leading-tight line-clamp-2">{l.title}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {supportList.map((l) => (
        <a
          key={l.id}
          href={l.url}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full bg-[#08120f] hover:bg-[#0c1a16] border border-slate-800/80 rounded-2xl px-4 py-3.5 flex items-center justify-between text-left transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <SocialIcon icon={l.icon} iconUrl={l.iconUrl} size={34} />
            <div className="min-w-0">
              <span className="text-sm font-semibold text-slate-200 block truncate">{l.title}</span>
              {l.note && <span className="text-[10px] text-emerald-400/90 block truncate">{l.note}</span>}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
        </a>
      ))}
    </>
  );
};
