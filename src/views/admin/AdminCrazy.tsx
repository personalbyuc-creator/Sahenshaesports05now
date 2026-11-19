import React, { useState } from 'react';
import { Plus, Trash2, Play, Flag, XCircle, ChevronUp, UserMinus } from 'lucide-react';
import { ref, set, update, remove } from 'firebase/database';
import { db } from '../../config/firebase';
import { useDbValue } from '../../hooks/useDb';
import { Card, Badge, Btn, Field, inputCls, Empty, Modal, useToast, askConfirm } from './ui';

type Mode = 'solo' | 'duo' | 'squad';
interface Slot { uid: string; name: string; members?: string; round?: number }
interface Champ { id: string; mode: Mode; title?: string; startAt?: number; totalSlots?: number; prize?: string; status?: string; winner?: string; slots?: Record<string, Slot> }

const DEFAULT_SLOTS: Record<Mode, number> = { solo: 48, duo: 24, squad: 12 };
const ROUND_NAME = ['Qualifiers', 'Semi Final', 'Grand Final', 'CHAMPION'];

const toLocalInput = (t?: number) => {
  const d = new Date(t || Date.now() + 3600_000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const fmt = (t?: number) => (t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : 'TBA');

/** Admin: create / run Crazy Championship (Solo, Duo, Squad). Admin only (database rules allow only the admin to write). */
export const AdminCrazy: React.FC = () => {
  const all = useDbValue<Record<string, Omit<Champ, 'id'>>>('crazyChampionships').data;
  const toast = useToast();
  const [form, setForm] = useState<{ mode: Mode; title: string; start: string; slots: number; prize: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const list = Object.entries(all || {}).map(([id, c]) => ({ id, ...c }) as Champ).sort((a, b) => (b.startAt || 0) - (a.startAt || 0));

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast.show(ok); } catch (e: any) { toast.show(e?.message || 'Failed', true); }
    setBusy(false);
  };

  const create = async () => {
    if (!form) return;
    const start = new Date(form.start).getTime();
    if (!start || Number.isNaN(start)) return toast.show('Choose a start date & time.', true);
    if (form.slots < 2 || form.slots > 200) return toast.show('Slots must be between 2 and 200.', true);
    const id = `CC${Date.now().toString(36).toUpperCase()}`;
    await run(
      () => set(ref(db, `crazyChampionships/${id}`), { mode: form.mode, title: form.title.trim() || `${form.mode.toUpperCase()} CHAMPIONSHIP`, startAt: start, totalSlots: Math.floor(form.slots), prize: form.prize.trim() || 'Final round', entryFee: 0, status: 'open', createdAt: Date.now() }),
      'Championship created – players can join now.'
    );
    setForm(null);
  };

  const setStatus = (c: Champ, status: string, extra: Record<string, unknown> = {}) => run(() => update(ref(db, `crazyChampionships/${c.id}`), { status, ...extra }), `Status: ${status}`);
  const del = async (c: Champ) => {
    if (!(await askConfirm(`Delete “${c.title}” and all its slots?`))) return;
    await run(() => remove(ref(db, `crazyChampionships/${c.id}`)), 'Deleted.');
  };
  const kick = async (c: Champ, n: string, s: Slot) => {
    if (!(await askConfirm(`Remove ${s.name} from slot ${n}?`))) return;
    await run(() => remove(ref(db, `crazyChampionships/${c.id}/slots/${n}`)), 'Removed.');
  };
  const promote = (c: Champ, n: string, s: Slot) => {
    const next = Math.min(4, (s.round || 1) + 1);
    const extra = next === 4 ? { winner: s.name } : {};
    return run(async () => {
      await update(ref(db, `crazyChampionships/${c.id}/slots/${n}`), { round: next });
      if (next === 4) await update(ref(db, `crazyChampionships/${c.id}`), { ...extra, status: 'ended' });
    }, next === 4 ? `${s.name} is the CHAMPION 🏆` : `${s.name} → ${ROUND_NAME[next - 1]}`);
  };

  return (
    <div className="space-y-3">
      <Btn full onClick={() => setForm({ mode: 'solo', title: '', start: toLocalInput(), slots: DEFAULT_SLOTS.solo, prize: '' })}><Plus className="w-4 h-4" /> New Crazy Championship</Btn>

      {list.length === 0 ? <Empty text="No championship yet. Create one – it appears inside Crazy Championship on the player Home." /> : list.map((c) => {
        const slots = Object.entries(c.slots || {}).sort((a, b) => Number(a[0]) - Number(b[0]));
        const isOpen = open === c.id;
        return (
          <Card key={c.id} className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-sm text-slate-100 truncate">🏆 {c.title}</p>
                <p className="text-[11px] text-slate-400">{fmt(c.startAt)} • {slots.length}/{c.totalSlots} joined</p>
              </div>
              <div className="flex gap-1 shrink-0"><Badge color="cyan">{c.mode.toUpperCase()}</Badge><Badge color={c.status === 'open' ? 'green' : c.status === 'started' ? 'amber' : c.status === 'ended' ? 'purple' : 'red'}>{(c.status || 'open').toUpperCase()}</Badge></div>
            </div>
            {c.winner && <p className="text-[11px] text-amber-300">🏆 Champion: <b>{c.winner}</b></p>}

            <div className="grid grid-cols-3 gap-1.5">
              <Btn small tone="ghost" disabled={busy || c.status === 'started' || c.status === 'ended'} onClick={() => setStatus(c, 'started')}><Play className="w-3.5 h-3.5" /> Start</Btn>
              <Btn small tone="ghost" disabled={busy || c.status === 'ended'} onClick={() => setStatus(c, 'ended')}><Flag className="w-3.5 h-3.5" /> End</Btn>
              <Btn small tone="ghost" disabled={busy || c.status === 'cancelled'} onClick={() => setStatus(c, 'cancelled')}><XCircle className="w-3.5 h-3.5" /> Cancel</Btn>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Btn small tone="ghost" onClick={() => setOpen(isOpen ? null : c.id)}>{isOpen ? 'Hide players' : `Players (${slots.length})`}</Btn>
              <Btn small tone="danger" disabled={busy} onClick={() => del(c)}><Trash2 className="w-3.5 h-3.5" /> Delete</Btn>
            </div>

            {isOpen && (
              <div className="space-y-1.5 pt-1">
                {slots.length === 0 ? <p className="text-[11px] text-slate-500">Nobody joined yet.</p> : slots.map(([n, s]) => (
                  <div key={n} className="flex items-center gap-2 bg-[#080d1a] border border-[#1c2740] rounded-xl px-2.5 py-2">
                    <span className="w-6 text-[11px] text-slate-500">{n}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-100 truncate">{s.name}</p>
                      <p className="text-[10px] text-slate-500 truncate">{ROUND_NAME[(s.round || 1) - 1]}{s.members ? ` • ${s.members}` : ''}</p>
                    </div>
                    <button disabled={busy || (s.round || 1) >= 4} onClick={() => promote(c, n, s)} className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 disabled:opacity-30" aria-label="Move to next round"><ChevronUp className="w-4 h-4" /></button>
                    <button disabled={busy} onClick={() => kick(c, n, s)} className="p-1.5 rounded-lg bg-red-500/15 text-red-300" aria-label="Remove"><UserMinus className="w-4 h-4" /></button>
                  </div>
                ))}
                <p className="text-[10px] text-slate-500">▲ moves a player/team to the next round. Moving to CHAMPION ends the championship.</p>
              </div>
            )}
          </Card>
        );
      })}

      {form && (
        <Modal title="New Crazy Championship" onClose={() => setForm(null)}>
          <Field label="Mode">
            <div className="grid grid-cols-3 gap-1.5">
              {(['solo', 'duo', 'squad'] as Mode[]).map((m) => (
                <button key={m} onClick={() => setForm({ ...form, mode: m, slots: DEFAULT_SLOTS[m] })} className={`py-2 rounded-xl text-xs font-bold border ${form.mode === m ? 'bg-[#00d4f0] text-slate-950 border-[#00d4f0]' : 'bg-[#080d1a] text-slate-300 border-[#1c2740]'}`}>{m.toUpperCase()}</button>
              ))}
            </div>
          </Field>
          <Field label="Title (optional)"><input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={`${form.mode.toUpperCase()} CHAMPIONSHIP`} /></Field>
          <Field label="Start date & time"><input type="datetime-local" className={inputCls} value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></Field>
          <Field label={form.mode === 'solo' ? 'Total player slots' : 'Total team slots'}><input type="number" className={inputCls} value={form.slots} onChange={(e) => setForm({ ...form, slots: Number(e.target.value) })} /></Field>
          <Field label="Prize text" hint="Shown on the player card, e.g. “Final round”."><input className={inputCls} value={form.prize} onChange={(e) => setForm({ ...form, prize: e.target.value })} placeholder="Final round" /></Field>
          <p className="text-[11px] text-slate-500">Entry is FREE.</p>
          <Btn full disabled={busy} onClick={create}>Create</Btn>
        </Modal>
      )}
      {toast.node}
    </div>
  );
};
