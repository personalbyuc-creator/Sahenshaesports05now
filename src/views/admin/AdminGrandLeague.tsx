import React, { useState } from 'react';
import { Plus, Trash2, Play, XCircle, ChevronUp, ChevronDown, UserMinus, Pencil, Crown, X } from 'lucide-react';
import { useDbValue } from '../../hooks/useDb';
import { Card, Badge, Btn, Field, inputCls, Empty, Modal, useToast, askConfirm } from './ui';
import {
  GrandLeague, GLMode, GLStage, GLSlot, TOTALS, DEFAULT_BONUS_XP, defaultStages, stagesOf, groupOf, GROUP_SIZE, glSave, glCancel, glDelete,
  glRemovePlayer, glMove, glDeclareFinale, entryText, prizeText, versus,
} from '../../services/grandLeague';

const fmt = (t?: number) => (t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : 'TBA');
const toLocalInput = (t?: number) => {
  const d = new Date(t || Date.now() + 3600_000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

interface Form {
  id: string | null;
  mode: GLMode;
  title: string;
  start: string;
  total: number;
  entryFee: number;
  prize1: number;
  prize2: number;
  bonusXp: number;
  stages: GLStage[];
}

/** Admin: create / edit / run SAHENSHA GRAND LEAGUE. Admin only. */
export const AdminGrandLeague: React.FC = () => {
  const all = useDbValue<Record<string, Omit<GrandLeague, 'id'>>>('crazyChampionships').data;
  const toast = useToast();
  const [form, setForm] = useState<Form | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [finale, setFinale] = useState<{ c: GrandLeague; first: string; second: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const list = Object.entries(all || {}).map(([id, c]) => ({ id, ...c }) as GrandLeague).sort((a, b) => (b.startAt || 0) - (a.startAt || 0));

  const run = async (fn: () => Promise<unknown>, ok: string | ((r: any) => string)) => {
    setBusy(true);
    try { const r = await fn(); toast.show(typeof ok === 'function' ? ok(r) : ok); } catch (e: any) { toast.show(e?.message || 'Failed', true); }
    setBusy(false);
  };

  const newForm = (): Form => ({ id: null, mode: 'solo', title: '', start: toLocalInput(), total: 48, entryFee: 0, prize1: 0, prize2: 0, bonusXp: DEFAULT_BONUS_XP, stages: defaultStages(48) });
  const editForm = (c: GrandLeague): Form => ({ id: c.id, mode: c.mode, title: c.title || '', start: toLocalInput(c.startAt), total: c.totalSlots || 48, entryFee: c.entryFee || 0, prize1: c.prize1 || 0, prize2: c.prize2 || 0, bonusXp: c.bonusXp ?? DEFAULT_BONUS_XP, stages: stagesOf(c).map((s) => ({ ...s })) });

  const save = async () => {
    if (!form) return;
    const start = new Date(form.start).getTime();
    if (!start || Number.isNaN(start)) return toast.show('Choose a start date & time.', true);
    if (form.total < 2 || form.total > 300) return toast.show('Total players must be between 2 and 300.', true);
    if (form.entryFee < 0 || form.prize1 < 0 || form.prize2 < 0 || form.bonusXp < 0) return toast.show('Amounts cannot be negative.', true);
    if (form.stages.length < 1) return toast.show('Add at least one stage.', true);
    for (const s of form.stages) if (!s.name.trim() || s.players < 1 || s.qualify < 1 || s.qualify > s.players) return toast.show(`Check stage “${s.name || '?'}”: qualify must be between 1 and its players.`, true);
    const cur = form.id ? list.find((x) => x.id === form.id) : null;
    if (cur && Object.keys(cur.slots || {}).length > form.total) return toast.show('Total is lower than the players already joined.', true);
    if (cur && Object.keys(cur.slots || {}).length > 0 && form.entryFee !== (cur.entryFee || 0)) return toast.show('Entry fee cannot change after players have joined.', true);
    await run(
      () => glSave(form.id, {
        mode: form.mode,
        title: form.title.trim() || `${form.mode.toUpperCase()} GRAND LEAGUE`,
        startAt: start,
        totalSlots: Math.floor(form.total),
        entryFee: form.entryFee,
        prize1: form.prize1,
        prize2: form.prize2,
        bonusXp: form.bonusXp,
        stages: form.stages.map((s) => ({ ...s, name: s.name.trim(), ...(s.groups ? { groups: s.groups, perGroup: s.perGroup } : {}) })),
      }),
      form.id ? 'Saved.' : 'Grand League created – players can join now.'
    );
    setForm(null);
  };

  const setStatus = (c: GrandLeague, status: string) => run(async () => { const { ref, update } = await import('firebase/database'); const { db } = await import('../../config/firebase'); await update(ref(db, `crazyChampionships/${c.id}`), { status }); }, `Status: ${status}`);
  const cancel = async (c: GrandLeague) => {
    if (!(await askConfirm(`Cancel “${c.title}”?${Number(c.entryFee) > 0 ? '\nEvery paid entry fee is refunded to the same wallets.' : ''}`))) return;
    await run(() => glCancel(c), (n) => `Cancelled${n ? ` • ${n} refunded` : ''}.`);
  };
  const del = async (c: GrandLeague) => {
    if (!(await askConfirm(`Delete “${c.title}” and all its slots?${c.status !== 'ended' && c.status !== 'cancelled' && Number(c.entryFee) > 0 ? '\nPaid entries are refunded first.' : ''}`))) return;
    await run(() => glDelete(c), 'Deleted.');
  };
  const kick = async (c: GrandLeague, n: string, s: GLSlot) => {
    if (!(await askConfirm(`Remove ${s.name} from slot ${n}?${Number(c.entryFee) > 0 ? '\nTheir entry fee is refunded.' : ''}`))) return;
    await run(() => glRemovePlayer(c, n, s), (r) => `Removed${r ? ` • ${r} refunded` : ''}.`);
  };

  const setStage = (i: number, patch: Partial<GLStage>) => form && setForm({ ...form, stages: form.stages.map((s, k) => (k === i ? { ...s, ...patch } : s)) });

  return (
    <div className="space-y-3">
      <Btn full onClick={() => setForm(newForm())}><Plus className="w-4 h-4" /> New Grand League</Btn>

      {list.length === 0 ? <Empty text="No Grand League yet. Create one – players see it on Home → SAHENSHA GRAND LEAGUE." /> : list.map((c) => {
        const stages = stagesOf(c);
        const slots = Object.entries(c.slots || {}).sort((a, b) => Number(a[0]) - Number(b[0]));
        const isOpen = open === c.id;
        const finalists = slots.filter(([, s]) => (s.round || 1) >= stages.length);
        return (
          <Card key={c.id} className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-sm text-slate-100 truncate">👑 {c.title}</p>
                <p className="text-[11px] text-slate-400">{fmt(c.startAt)} • {slots.length}/{c.totalSlots} joined • Entry {entryText(c)} • Prize {prizeText(c)}</p>
              </div>
              <div className="flex gap-1 shrink-0"><Badge color="cyan">{c.mode.toUpperCase()}</Badge><Badge color={c.status === 'open' ? 'green' : c.status === 'started' ? 'amber' : c.status === 'ended' ? 'purple' : 'red'}>{(c.status || 'open').toUpperCase()}</Badge></div>
            </div>
            {c.winner && <p className="text-[11px] text-amber-300">👑 Winner: <b>{c.winner}</b>{c.runnerUp ? ` • 🥈 ${c.runnerUp}` : ''}</p>}

            <div className="grid grid-cols-3 gap-1.5">
              <Btn small tone="ghost" disabled={busy || c.status === 'started' || c.status === 'ended' || c.status === 'cancelled'} onClick={() => setStatus(c, 'started')}><Play className="w-3.5 h-3.5" /> Start</Btn>
              <Btn small tone="ghost" disabled={busy || c.status === 'ended' || c.status === 'cancelled'} onClick={() => setForm(editForm(c))}><Pencil className="w-3.5 h-3.5" /> Edit</Btn>
              <Btn small tone="ghost" disabled={busy || c.status === 'ended' || c.status === 'cancelled'} onClick={() => cancel(c)}><XCircle className="w-3.5 h-3.5" /> Cancel</Btn>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Btn small tone="ghost" onClick={() => setOpen(isOpen ? null : c.id)}>{isOpen ? 'Hide players' : `Players (${slots.length})`}</Btn>
              <Btn small tone="danger" disabled={busy} onClick={() => del(c)}><Trash2 className="w-3.5 h-3.5" /> Delete</Btn>
            </div>
            {c.status !== 'ended' && c.status !== 'cancelled' && (
              <Btn small full tone="amber" disabled={busy || finalists.length < 1} onClick={() => setFinale({ c, first: finalists[0]?.[1].uid || '', second: finalists[1]?.[1].uid || '' })}><Crown className="w-3.5 h-3.5" /> Declare Grand Finale result{finalists.length < 1 ? ' (no finalist yet)' : ''}</Btn>
            )}

            {isOpen && (
              <div className="space-y-1.5 pt-1">
                {slots.length === 0 ? <p className="text-[11px] text-slate-500">Nobody joined yet.</p> : slots.map(([n, s]) => {
                  const r = Math.min(s.round || 1, stages.length);
                  return (
                    <div key={n} className="flex items-center gap-1.5 bg-[#080d1a] border border-[#1c2740] rounded-xl px-2.5 py-2">
                      <span className="w-6 text-[11px] text-slate-500">{n}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-100 truncate">{s.name}</p>
                        <p className="text-[10px] text-slate-500 truncate">Stage {r}: {stages[r - 1]?.name}{(c.totalSlots || 0) > GROUP_SIZE ? ` • Group ${groupOf(Number(n))}` : ''}{s.bonusXp ? ` • +${s.bonusXp} XP` : ''}{s.members ? ` • ${s.members}` : ''}</p>
                      </div>
                      <button disabled={busy || r <= 1} onClick={() => run(() => glMove(c, n, s, -1), (m) => m)} className="p-1.5 rounded-lg bg-slate-700/40 text-slate-300 disabled:opacity-30" aria-label="Back one stage"><ChevronDown className="w-4 h-4" /></button>
                      <button disabled={busy || r >= stages.length} onClick={() => run(() => glMove(c, n, s, 1), (m) => m)} className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 disabled:opacity-30" aria-label="Next stage"><ChevronUp className="w-4 h-4" /></button>
                      <button disabled={busy} onClick={() => kick(c, n, s)} className="p-1.5 rounded-lg bg-red-500/15 text-red-300" aria-label="Remove"><UserMinus className="w-4 h-4" /></button>
                    </div>
                  );
                })}
                <p className="text-[10px] text-slate-500">▲ moves to the next stage (+{c.bonusXp ?? DEFAULT_BONUS_XP} bonus XP, no cash). ▼ undoes it. Players in the last stage are finalists – then use “Declare Grand Finale result”.</p>
              </div>
            )}
          </Card>
        );
      })}

      {form && (
        <Modal title={form.id ? 'Edit Grand League' : 'New Grand League'} onClose={() => setForm(null)} wide>
          <Field label="Mode">
            <div className="grid grid-cols-3 gap-1.5">
              {(['solo', 'duo', 'squad'] as GLMode[]).map((m) => (
                <button key={m} onClick={() => setForm({ ...form, mode: m })} className={`py-2 rounded-xl text-xs font-bold border ${form.mode === m ? 'bg-[#00d4f0] text-slate-950 border-[#00d4f0]' : 'bg-[#080d1a] text-slate-300 border-[#1c2740]'}`}>{m.toUpperCase()}</button>
              ))}
            </div>
          </Field>
          <Field label="Title (optional)"><input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={`${form.mode.toUpperCase()} GRAND LEAGUE`} /></Field>
          <Field label="Start date & time"><input type="datetime-local" className={inputCls} value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></Field>

          <Field label={`Total ${form.mode === 'solo' ? 'players' : 'teams'}`} hint="48 = Quick Cup (4 stages). 96 / 144 = Mega League (5 stages, stage 1 in groups of 48). Picking a size loads the stages below – you can edit them.">
            <div className="grid grid-cols-3 gap-1.5">
              {TOTALS.map((t) => (
                <button key={t} onClick={() => setForm({ ...form, total: t, stages: defaultStages(t) })} className={`py-2 rounded-xl text-xs font-bold border ${form.total === t ? 'bg-[#ffb800] text-slate-950 border-[#ffb800]' : 'bg-[#080d1a] text-slate-300 border-[#1c2740]'}`}>{t}</button>
              ))}
            </div>
            <input type="number" className={`${inputCls} mt-1.5`} value={form.total} onChange={(e) => setForm({ ...form, total: Number(e.target.value) })} />
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Entry fee ₹ (0 = FREE)"><input type="number" min={0} className={inputCls} value={form.entryFee} onChange={(e) => setForm({ ...form, entryFee: Number(e.target.value) })} /></Field>
            <Field label="Bonus XP per stage"><input type="number" min={0} className={inputCls} value={form.bonusXp} onChange={(e) => setForm({ ...form, bonusXp: Number(e.target.value) })} /></Field>
            <Field label="Finale prize – 1st ₹"><input type="number" min={0} className={inputCls} value={form.prize1} onChange={(e) => setForm({ ...form, prize1: Number(e.target.value) })} /></Field>
            <Field label="Finale prize – 2nd ₹"><input type="number" min={0} className={inputCls} value={form.prize2} onChange={(e) => setForm({ ...form, prize2: Number(e.target.value) })} /></Field>
          </div>
          <p className="text-[10px] text-slate-500">Cash goes only to the Grand Finale 1st & 2nd. Earlier stages: next-stage free entry + bonus XP.</p>

          <div className="space-y-2">
            <div className="flex items-center justify-between"><span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Stages ({form.stages.length})</span>
              <button onClick={() => setForm({ ...form, stages: [...form.stages.slice(0, -1), { name: 'New Stage', players: 12, qualify: 6, game: 'BR Full Map' }, form.stages[form.stages.length - 1]].filter(Boolean) as GLStage[] })} className="text-[11px] font-bold text-cyan-300">+ Add stage</button></div>
            {form.stages.map((s, i) => {
              const last = i === form.stages.length - 1;
              return (
                <div key={i} className="rounded-xl border border-[#1c2740] bg-[#080d1a] p-2.5 space-y-1.5">
                  <div className="flex items-center gap-2"><span className="text-[11px] font-bold text-amber-300 shrink-0">{last ? 'FINALE' : `STAGE ${i + 1}`}</span>
                    <input className={`${inputCls} !py-1.5`} value={s.name} onChange={(e) => setStage(i, { name: e.target.value })} />
                    {form.stages.length > 1 && <button onClick={() => setForm({ ...form, stages: form.stages.filter((_, k) => k !== i) })} className="text-red-400 p-1" aria-label="Remove stage"><X className="w-4 h-4" /></button>}</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <label className="text-[9px] text-slate-500 uppercase">{form.mode === 'solo' ? 'Players' : 'Teams'}<input type="number" min={1} className={`${inputCls} !py-1.5 mt-0.5`} value={s.players} onChange={(e) => setStage(i, { players: Number(e.target.value) })} /></label>
                    <label className="text-[9px] text-slate-500 uppercase">{last ? 'Winners' : 'Qualify'}<input type="number" min={1} className={`${inputCls} !py-1.5 mt-0.5`} value={s.qualify} onChange={(e) => setStage(i, { qualify: Number(e.target.value) })} /></label>
                    <label className="text-[9px] text-slate-500 uppercase">{last ? 'Finale mode' : 'Game'}
                      <select className={`${inputCls} !py-1.5 mt-0.5`} value={s.game} onChange={(e) => setStage(i, { game: e.target.value as GLStage['game'] })}><option value="BR Full Map">BR Full Map</option><option value="Clash Squad">Clash Squad ({versus(form.mode)})</option></select></label>
                  </div>
                  {(s.groups || 0) > 1 && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="text-[9px] text-slate-500 uppercase">Groups of 48<input type="number" min={1} className={`${inputCls} !py-1.5 mt-0.5`} value={s.groups} onChange={(e) => setStage(i, { groups: Number(e.target.value), qualify: Number(e.target.value) * (s.perGroup || 0) })} /></label>
                      <label className="text-[9px] text-slate-500 uppercase">Top per group<input type="number" min={1} className={`${inputCls} !py-1.5 mt-0.5`} value={s.perGroup} onChange={(e) => setStage(i, { perGroup: Number(e.target.value), qualify: (s.groups || 1) * Number(e.target.value) })} /></label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <Btn full disabled={busy} onClick={save}>{form.id ? 'Save changes' : 'Create'}</Btn>
        </Modal>
      )}

      {finale && (() => {
        const stages = stagesOf(finale.c);
        const fin = Object.values<GLSlot>(finale.c.slots || {}).filter((s) => (s.round || 1) >= stages.length);
        return (
          <Modal title="Declare Grand Finale result" onClose={() => setFinale(null)}>
            <Field label={`🥇 1st – gets ₹${finale.c.prize1 || 0}`}>
              <select className={inputCls} value={finale.first} onChange={(e) => setFinale({ ...finale, first: e.target.value })}>{fin.map((s) => <option key={s.uid} value={s.uid}>{s.name}</option>)}</select>
            </Field>
            <Field label={`🥈 2nd – gets ₹${finale.c.prize2 || 0}`}>
              <select className={inputCls} value={finale.second} onChange={(e) => setFinale({ ...finale, second: e.target.value })}><option value="">— none —</option>{fin.filter((s) => s.uid !== finale.first).map((s) => <option key={s.uid} value={s.uid}>{s.name}</option>)}</select>
            </Field>
            <p className="text-[11px] text-slate-500">Prizes are credited to the Winnings wallet and the championship is closed. This cannot be done twice.</p>
            <Btn full disabled={busy || !finale.first} onClick={async () => {
              const f = fin.find((s) => s.uid === finale.first)!;
              const sc = fin.find((s) => s.uid === finale.second);
              if (!(await askConfirm(`Winner: ${f.name}${sc ? `\n2nd: ${sc.name}` : ''}\n\nPay the prizes now?`))) return;
              await run(() => glDeclareFinale(finale.c, { uid: f.uid, name: f.name }, sc ? { uid: sc.uid, name: sc.name } : undefined), 'Result declared & prizes paid 👑');
              setFinale(null);
            }}>Pay prizes & close</Btn>
          </Modal>
        );
      })()}
      {toast.node}
    </div>
  );
};
