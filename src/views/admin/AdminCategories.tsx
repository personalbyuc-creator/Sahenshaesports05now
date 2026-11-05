import React, { useState } from 'react';
import { Layers, Plus, ArrowUp, ArrowDown, Pencil, Trash2, Download } from 'lucide-react';
import { useApp, DEFAULT_GAMES } from '../../context/AppContext';
import { useDbList } from '../../hooks/useDb';
import { adminSaveGame, adminDeleteGame, adminMoveGame, GameDoc } from '../../services/admin';
import { Btn, Field, inputCls, Empty, Modal, useToast, askConfirm } from './ui';
import { ImageInput } from '../../components/ImageInput';

export const AdminCategories: React.FC = () => {
  const { matches } = useApp();
  const { list } = useDbList<GameDoc>('games');
  const toast = useToast();
  const [edit, setEdit] = useState<Partial<GameDoc> | null>(null);
  const [busy, setBusy] = useState(false);
  const games = [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const save = async () => {
    if (!edit) return;
    setBusy(true);
    const r = await adminSaveGame(edit as any, games.length);
    setBusy(false);
    if (r.ok) {
      toast.show(edit.id ? 'Category updated – live for all players.' : 'Category created – visible on every player’s Home now.');
      setEdit(null);
    } else toast.show(r.error || 'Failed', true);
  };

  const del = async (g: GameDoc) => {
    const active = matches.filter((m) => m.gameId === g.id && (m.status === 'upcoming' || m.status === 'ongoing')).length;
    if (!(await askConfirm(`Delete category “${g.name}”? Players will no longer see it.`))) return;
    const r = await adminDeleteGame(g, active);
    r.ok ? toast.show('Category deleted.') : toast.show(r.error || 'Failed', true);
  };

  const loadDefaults = async () => {
    for (const g of DEFAULT_GAMES) await adminSaveGame(g, g.order);
    toast.show('Default categories saved – you can now edit / delete them.');
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-heading font-bold text-sm text-slate-100 uppercase tracking-wider">Sub-categories management</h3>
          <p className="text-[11px] text-slate-400">{games.length} categories • synced live to all players</p>
        </div>
        <button onClick={() => setEdit({ name: '', image: '' })} className="bg-[#ffb800] text-slate-950 font-bold text-xs px-3 py-2.5 rounded-2xl flex items-center gap-1.5 shrink-0 active:scale-95">
          <Plus className="w-4 h-4" /> Add Category
        </button>
      </div>

      {games.length === 0 ? (
        <>
          <Empty text="No categories saved yet. Players currently see the built-in ones until you add your own. Tap “Add Category”, or load the defaults below to edit/delete them." />
          <Btn full tone="ghost" onClick={loadDefaults}><Download className="w-4 h-4" /> Load the default categories (to edit / delete)</Btn>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {games.map((g, i) => {
            const live = matches.filter((m) => m.gameId === g.id && (m.status === 'upcoming' || m.status === 'ongoing')).length;
            return (
              <div key={g.id} className="bg-[#0d1424] border border-[#1c2740] rounded-2xl overflow-hidden">
                <div className={`relative h-24 bg-gradient-to-br ${g.bannerColor}`}>
                  {g.image && <img src={g.image} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />}
                  <span className="absolute top-2 right-2 text-[10px] font-black text-cyan-300 bg-cyan-950/80 border border-cyan-500/50 px-1.5 py-0.5 rounded-lg">#{i + 1}</span>
                  {!g.image && <span className="absolute inset-0 flex items-center justify-center text-sm font-black text-white/80 px-2 text-center">{g.thumbnail}</span>}
                </div>
                <div className="p-3 space-y-2.5">
                  <h4 className="font-heading font-bold text-[13px] text-slate-100 uppercase leading-tight truncate">{g.name}</h4>
                  <p className="text-[10px] text-slate-500 -mt-1">{live} live match(es)</p>
                  <div className="flex items-center justify-between border-t border-[#1c2740] pt-2">
                    <div className="flex gap-1.5">
                      <button disabled={i === 0} onClick={() => adminMoveGame(games, i, -1)} className="w-8 h-8 rounded-lg border border-[#1c2740] text-slate-300 disabled:opacity-30 flex items-center justify-center"><ArrowUp className="w-4 h-4" /></button>
                      <button disabled={i === games.length - 1} onClick={() => adminMoveGame(games, i, 1)} className="w-8 h-8 rounded-lg border border-[#1c2740] text-slate-300 disabled:opacity-30 flex items-center justify-center"><ArrowDown className="w-4 h-4" /></button>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => setEdit(g)} className="text-slate-300 hover:text-cyan-300 p-1"><Pencil className="w-4 h-4" /></button>
                      <button onClick={() => del(g)} className="text-slate-300 hover:text-red-400 p-1"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {edit && (
        <Modal title={edit.id ? 'Edit category' : 'Create new category'} onClose={() => setEdit(null)}>
          <Field label="Category name"><input className={inputCls} value={edit.name || ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. Battle Royale Squad" /></Field>
          <Field label="Short tagline (optional)"><input className={inputCls} value={edit.tagline || ''} onChange={(e) => setEdit({ ...edit, tagline: e.target.value })} placeholder="Erangel / Miramar Classic" /></Field>
          <Field label="Cover / icon image URL" hint="Paste an image link or tap Upload. Leave empty to use a colour card.">
            <ImageInput kind="admin" className={inputCls} value={edit.image || ''} onChange={(v) => setEdit({ ...edit, image: v })} placeholder="https://images.unsplash.com/…" />
          </Field>
          {edit.image && <img src={edit.image} alt="preview" className="w-full h-28 object-cover rounded-xl border border-[#1c2740]" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />}
          <div className="grid grid-cols-2 gap-2">
            <Btn tone="ghost" onClick={() => setEdit(null)}>Cancel</Btn>
            <button disabled={busy} onClick={save} className="bg-[#ffb800] text-slate-950 font-bold text-xs uppercase rounded-xl py-2.5 active:scale-95 disabled:opacity-60">{busy ? 'Saving…' : 'Save category'}</button>
          </div>
        </Modal>
      )}
      {toast.node}
    </div>
  );
};
