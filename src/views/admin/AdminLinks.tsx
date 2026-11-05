import React, { useRef, useState } from 'react';
import { Plus, ArrowUp, ArrowDown, Pencil, Trash2, Eye, EyeOff, Upload } from 'lucide-react';
import { useDbList } from '../../hooks/useDb';
import { SocialLink } from '../../types';
import { adminSaveLink, adminDeleteLink, adminMoveOrdered } from '../../services/admin';
import { SocialIcon, ICON_PRESETS, detectIcon } from '../../components/SocialIcon';
import { uploadImage } from '../../services/upload';
import { Card, Badge, Btn, Field, inputCls, Empty, Modal, useToast, askConfirm } from './ui';

/** Picks an image file and shrinks it to a small square PNG (data URL) – no storage bucket needed. */
const fileToIcon = (file: File, size = 96): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('This is not a valid image.'));
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        if (!ctx) return reject(new Error('Image tools are not available.'));
        const side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        resolve(c.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

export const AdminLinks: React.FC = () => {
  const { list } = useDbList<SocialLink>('socialLinks');
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [edit, setEdit] = useState<Partial<SocialLink> | null>(null);
  const [busy, setBusy] = useState(false);
  const links = [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const save = async () => {
    if (!edit) return;
    setBusy(true);
    const r = await adminSaveLink(edit as any, links.length);
    setBusy(false);
    if (r.ok) {
      toast.show('Saved – visible in every player’s Profile.');
      setEdit(null);
    } else toast.show(r.error || 'Failed', true);
  };
  const del = async (l: SocialLink) => {
    if (!(await askConfirm(`Delete “${l.title}”?`))) return;
    const r = await adminDeleteLink(l.id, l.title);
    toast.show(r.ok ? 'Deleted.' : r.error || 'Failed', !r.ok);
  };
  const toggle = (l: SocialLink) => adminSaveLink({ ...l, active: !l.active }, l.order);

  const onUrl = (url: string) => {
    // choose the icon automatically while typing, unless the admin picked a custom logo
    setEdit((p) => (p ? { ...p, url, ...(p.iconUrl ? {} : { icon: detectIcon(url) }) } : p));
  };

  const onFile = async (f?: File | null) => {
    if (!f) return;
    try {
      const data = await uploadImage(f, 'admin');
      setEdit((p) => (p ? { ...p, iconUrl: data } : p));
    } catch (e: any) {
      toast.show(e?.message || 'Upload failed', true);
    }
  };

  const group = (kind: 'channel' | 'support', title: string) => {
    const items = links.filter((l) => l.kind === kind);
    return (
      <div className="space-y-2">
        <h4 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">{title} ({items.length})</h4>
        {items.length === 0 ? <Empty text={kind === 'channel' ? 'No channels yet.' : 'No support links yet – players see the default Telegram support until you add one.'} /> : items.map((l) => {
          const i = links.indexOf(l);
          return (
            <Card key={l.id} className="!p-3 flex items-center gap-3">
              <SocialIcon icon={l.icon} iconUrl={l.iconUrl} size={42} />
              <div className="min-w-0 flex-1">
                <span className="text-sm font-bold text-slate-100 block truncate">{l.title} {!l.active && <Badge color="red">Off</Badge>}</span>
                <span className="text-[10px] text-slate-500 block truncate">{l.url}</span>
              </div>
              <div className="flex gap-1 shrink-0">
                <button disabled={i === 0} onClick={() => adminMoveOrdered('socialLinks', links, i, -1)} className="w-7 h-7 rounded-lg border border-[#1c2740] text-slate-300 disabled:opacity-30 flex items-center justify-center"><ArrowUp className="w-3.5 h-3.5" /></button>
                <button disabled={i === links.length - 1} onClick={() => adminMoveOrdered('socialLinks', links, i, 1)} className="w-7 h-7 rounded-lg border border-[#1c2740] text-slate-300 disabled:opacity-30 flex items-center justify-center"><ArrowDown className="w-3.5 h-3.5" /></button>
                <button onClick={() => toggle(l)} className="w-7 h-7 rounded-lg border border-[#1c2740] text-slate-300 flex items-center justify-center">{l.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}</button>
                <button onClick={() => setEdit(l)} className="w-7 h-7 rounded-lg border border-[#1c2740] text-slate-300 flex items-center justify-center"><Pencil className="w-3.5 h-3.5" /></button>
                <button onClick={() => del(l)} className="w-7 h-7 rounded-lg border border-red-500/40 text-red-400 flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </Card>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-heading font-bold text-sm text-slate-100 uppercase tracking-wider">Social & support links</h3>
          <p className="text-[11px] text-slate-400">Shown in every player’s Profile. Switch any link on / off anytime.</p>
        </div>
        <Btn small onClick={() => setEdit({ kind: 'channel', icon: 'link', active: true })}><Plus className="w-3.5 h-3.5" /> Add</Btn>
      </div>
      {group('channel', 'Community channels (Join us)')}
      {group('support', 'Help & support')}

      {edit && (
        <Modal title={edit.id ? 'Edit link' : 'Add link'} onClose={() => setEdit(null)} wide>
          <div className="grid grid-cols-2 gap-2">
            {(['channel', 'support'] as const).map((k) => (
              <button key={k} type="button" onClick={() => setEdit({ ...edit, kind: k })} className={`py-2.5 rounded-xl border text-xs font-bold uppercase ${edit.kind === k ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-[#080d1a] border-[#1c2740] text-slate-400'}`}>{k === 'channel' ? 'Community channel' : 'Help & support'}</button>
            ))}
          </div>
          <Field label="Link (paste the URL)" hint="YouTube, Instagram, Telegram, WhatsApp, Discord… the icon is picked automatically.">
            <input className={inputCls} value={edit.url || ''} onChange={(e) => onUrl(e.target.value)} placeholder="https://youtube.com/@yourchannel" />
          </Field>
          <Field label="Name shown to players"><input className={inputCls} value={edit.title || ''} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="Join our YouTube" /></Field>
          {edit.kind === 'support' && <Field label="Small text (optional)"><input className={inputCls} value={edit.note || ''} onChange={(e) => setEdit({ ...edit, note: e.target.value })} placeholder="Replies within 1 hour" /></Field>}

          <Field label="Logo">
            <div className="flex flex-wrap gap-2">
              {ICON_PRESETS.map((p) => (
                <button key={p.id} type="button" title={p.label} onClick={() => setEdit({ ...edit, icon: p.id, iconUrl: undefined })} className={`rounded-xl p-0.5 border-2 ${!edit.iconUrl && edit.icon === p.id ? 'border-white' : 'border-transparent'}`}>
                  <SocialIcon icon={p.id} size={38} />
                </button>
              ))}
            </div>
          </Field>
          <div className="flex items-center gap-2">
            <SocialIcon icon={edit.icon} iconUrl={edit.iconUrl} size={46} />
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            <Btn small tone="ghost" onClick={() => fileRef.current?.click()}><Upload className="w-3.5 h-3.5" /> Upload own logo</Btn>
            {edit.iconUrl && <Btn small tone="danger" onClick={() => setEdit({ ...edit, iconUrl: undefined })}>Remove</Btn>}
          </div>
          <Field label="…or logo image link (optional)">
            <input className={inputCls} value={edit.iconUrl && !edit.iconUrl.startsWith('data:') ? edit.iconUrl : ''} onChange={(e) => setEdit({ ...edit, iconUrl: e.target.value || undefined })} placeholder="https://…/logo.png" />
          </Field>
          <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active (visible to players)</label>
          <div className="grid grid-cols-2 gap-2">
            <Btn tone="ghost" onClick={() => setEdit(null)}>Cancel</Btn>
            <Btn disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Btn>
          </div>
        </Modal>
      )}
      {toast.node}
    </div>
  );
};
