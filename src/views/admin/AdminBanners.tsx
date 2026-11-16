import React, { useState } from 'react';
import { Plus, ArrowUp, ArrowDown, Pencil, Trash2, Eye, EyeOff, Download } from 'lucide-react';
import { useApp, DEFAULT_BANNERS } from '../../context/AppContext';
import { useDbList } from '../../hooks/useDb';
import { BannerItem, BannerLinkType, BannerTheme, BannerSection, BANNER_SECTIONS } from '../../types';
import { adminSaveBanner, adminDeleteBanner, adminMoveOrdered } from '../../services/admin';
import { Card, Badge, Btn, Field, inputCls, Empty, Modal, useToast, askConfirm } from './ui';
import { ImageInput } from '../../components/ImageInput';

const THEMES: { id: BannerTheme; bg: string }[] = [
  { id: 'emerald', bg: 'linear-gradient(135deg,#052e22,#064e3b)' },
  { id: 'cyan', bg: 'linear-gradient(135deg,#082f49,#0c4a6e)' },
  { id: 'amber', bg: 'linear-gradient(135deg,#451a03,#78350f)' },
  { id: 'purple', bg: 'linear-gradient(135deg,#2e1065,#4c1d95)' },
  { id: 'rose', bg: 'linear-gradient(135deg,#4c0519,#881337)' },
];
const SCREENS: [string, string][] = [
  ['wallet', 'Wallet'],
  ['refer_earn', 'Refer & Earn'],
  ['challenge_mode', 'Challenge Mode'],
  ['spin_to_win', 'Spin to Win'],
  ['scratch_card', 'Scratch Card'],
  ['lucky_draw', 'Lucky Draw'],
  ['earn', 'Store'],
  ['hall_of_fame', 'Leaderboard'],
];

export const AdminBanners: React.FC = () => {
  const { matches, games } = useApp();
  const { list } = useDbList<BannerItem>('banners');
  const toast = useToast();
  const [edit, setEdit] = useState<Partial<BannerItem> | null>(null);
  const [busy, setBusy] = useState(false);
  const banners = [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const save = async () => {
    if (!edit) return;
    setBusy(true);
    const r = await adminSaveBanner({ type: 'image', ...edit } as any, banners.length);
    setBusy(false);
    if (r.ok) {
      toast.show('Banner saved – live on every player’s Home.');
      setEdit(null);
    } else toast.show(r.error || 'Failed', true);
  };
  const del = async (b: BannerItem) => {
    if (!(await askConfirm('Delete this banner?'))) return;
    const r = await adminDeleteBanner(b.id);
    toast.show(r.ok ? 'Banner deleted.' : r.error || 'Failed', !r.ok);
  };
  const loadDefaults = async () => {
    for (const b of DEFAULT_BANNERS) await adminSaveBanner({ ...b, id: undefined } as any, b.order);
    toast.show('Default banners saved – edit or delete them as you like.');
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-heading font-bold text-sm text-slate-100 uppercase tracking-wider">Home banners</h3>
          <p className="text-[11px] text-slate-400">{banners.length} banner(s) • slide every 3 seconds • live for all players</p>
        </div>
        <Btn small onClick={() => setEdit({ type: 'image', linkType: 'none', theme: 'emerald', section: 'home', active: true })}><Plus className="w-3.5 h-3.5" /> Add</Btn>
      </div>

      {banners.length === 0 ? (
        <>
          <Empty text="No banners saved. Players see the 2 built-in banners until you add your own." />
          <Btn full tone="ghost" onClick={loadDefaults}><Download className="w-4 h-4" /> Load the 2 default banners (to edit / delete)</Btn>
        </>
      ) : banners.map((b, i) => (
        <Card key={b.id} className="space-y-2.5 !p-3">
          <div className="relative h-24 rounded-xl overflow-hidden border border-[#1c2740]" style={{ background: THEMES.find((t) => t.id === (b.theme || 'emerald'))?.bg }}>
            {b.type === 'image' && b.image && <img src={b.image} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />}
            <div className="absolute inset-0 p-3 flex flex-col justify-end bg-gradient-to-t from-black/60 to-transparent">
              <span className="text-sm font-black text-white leading-tight">{b.title || (b.type === 'image' ? '(image banner)' : '')}</span>
              {b.subtitle && <span className="text-[10px] text-slate-200 line-clamp-1">{b.subtitle}</span>}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge color="slate">#{i + 1}</Badge>
              <Badge color="cyan">{b.type}</Badge>
              <Badge color="amber">{BANNER_SECTIONS.find(([v]) => v === (b.section || 'home'))?.[1] || 'Home'}</Badge>
              {b.linkType !== 'none' && <Badge color="purple">{b.linkType}: {(b.linkValue || '').slice(0, 18)}</Badge>}
              {!b.active && <Badge color="red">Hidden</Badge>}
            </div>
            <div className="flex gap-1 shrink-0">
              <button disabled={i === 0} onClick={() => adminMoveOrdered('banners', banners, i, -1)} className="w-8 h-8 rounded-lg border border-[#1c2740] text-slate-300 disabled:opacity-30 flex items-center justify-center"><ArrowUp className="w-4 h-4" /></button>
              <button disabled={i === banners.length - 1} onClick={() => adminMoveOrdered('banners', banners, i, 1)} className="w-8 h-8 rounded-lg border border-[#1c2740] text-slate-300 disabled:opacity-30 flex items-center justify-center"><ArrowDown className="w-4 h-4" /></button>
              <button onClick={() => adminSaveBanner({ ...b, active: !b.active }, i)} className="w-8 h-8 rounded-lg border border-[#1c2740] text-slate-300 flex items-center justify-center">{b.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}</button>
              <button onClick={() => setEdit(b)} className="w-8 h-8 rounded-lg border border-[#1c2740] text-slate-300 flex items-center justify-center"><Pencil className="w-4 h-4" /></button>
              <button onClick={() => del(b)} className="w-8 h-8 rounded-lg border border-red-500/40 text-red-400 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        </Card>
      ))}

      {edit && (
        <Modal title={edit.id ? 'Edit banner' : 'New banner'} onClose={() => setEdit(null)} wide>
          <div className="grid grid-cols-2 gap-2">
            {(['image', 'text'] as const).map((t) => (
              <button key={t} type="button" onClick={() => setEdit({ ...edit, type: t })} className={`py-2.5 rounded-xl border text-xs font-bold uppercase ${edit.type === t ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-[#080d1a] border-[#1c2740] text-slate-400'}`}>{t === 'image' ? 'Image banner' : 'Text banner'}</button>
            ))}
          </div>
          {edit.type === 'image' ? (
            <Field label="Banner image link" hint="Paste an image link or tap Upload. Best size 800 × 320.">
              <ImageInput kind="admin" className={inputCls} value={edit.image || ''} onChange={(v) => setEdit({ ...edit, image: v })} placeholder="https://…/banner.jpg" />
            </Field>
          ) : (
            <Field label="Colour">
              <div className="flex gap-2">{THEMES.map((t) => <button key={t.id} type="button" onClick={() => setEdit({ ...edit, theme: t.id })} style={{ background: t.bg }} className={`w-10 h-10 rounded-xl border-2 ${edit.theme === t.id ? 'border-white' : 'border-transparent'}`} />)}</div>
            </Field>
          )}
          <Field label={edit.type === 'image' ? 'Title (optional)' : 'Title'}><input className={inputCls} value={edit.title || ''} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="Mega Tournament Tonight" /></Field>
          <Field label="Subtitle (optional)"><input className={inputCls} value={edit.subtitle || ''} onChange={(e) => setEdit({ ...edit, subtitle: e.target.value })} placeholder="Prize pool 5000 Coins • Starts 9 PM" /></Field>
          {(edit.image || edit.type === 'image') && edit.image && <img src={edit.image} alt="preview" className="w-full h-28 object-cover rounded-xl border border-[#1c2740]" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />}

          <Field label="Show this banner on" hint="Pick the page. A page with no banner shows none.">
            <select className={inputCls} value={edit.section || 'home'} onChange={(e) => setEdit({ ...edit, section: e.target.value as BannerSection })}>
              {BANNER_SECTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="When a player taps the banner (optional)" hint="Leave as ‘Nothing’ for a banner without a link.">
            <select className={inputCls} value={edit.linkType || 'none'} onChange={(e) => setEdit({ ...edit, linkType: e.target.value as BannerLinkType, linkValue: '' })}>
              <option value="none">Nothing</option>
              <option value="url">Open a website / redirect link</option>
              <option value="match">Open a match</option>
              <option value="category">Open a game category</option>
              <option value="screen">Open an app page</option>
            </select>
          </Field>
          {edit.linkType === 'url' && <Field label="Redirect link"><input className={inputCls} value={edit.linkValue || ''} onChange={(e) => setEdit({ ...edit, linkValue: e.target.value })} placeholder="https://youtube.com/…" /></Field>}
          {edit.linkType === 'match' && (
            <Field label="Match"><select className={inputCls} value={edit.linkValue || ''} onChange={(e) => setEdit({ ...edit, linkValue: e.target.value })}><option value="">Select match…</option>{matches.filter((m) => m.status === 'upcoming' || m.status === 'ongoing').map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select></Field>
          )}
          {edit.linkType === 'category' && (
            <Field label="Category"><select className={inputCls} value={edit.linkValue || ''} onChange={(e) => setEdit({ ...edit, linkValue: e.target.value })}><option value="">Select category…</option>{games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
          )}
          {edit.linkType === 'screen' && (
            <Field label="App page"><select className={inputCls} value={edit.linkValue || ''} onChange={(e) => setEdit({ ...edit, linkValue: e.target.value })}><option value="">Select page…</option>{SCREENS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          )}
          <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Show banner</label>
          <div className="grid grid-cols-2 gap-2">
            <Btn tone="ghost" onClick={() => setEdit(null)}>Cancel</Btn>
            <Btn disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save banner'}</Btn>
          </div>
        </Modal>
      )}
      {toast.node}
    </div>
  );
};
