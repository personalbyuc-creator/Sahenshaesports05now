import React, { useState } from 'react';
import { Plus, Trash2, Play, XCircle, ChevronUp, ChevronDown, UserMinus, Pencil, Crown, X, Users } from 'lucide-react';
import { useDbValue } from '../../hooks/useDb';
import { Card, Badge, Btn, Field, inputCls, Empty, Modal, useToast, askConfirm } from './ui';
import {
  GrandLeague, GLMode, GLStage, GLSlot, GLRoom, totalsOf, groupSize, teamSize, DEFAULT_BONUS_XP, defaultStages, stagesOf, stageStart, groupOf, roomKey,
  glSave, normalizeStages, glCancel, glDelete, glRemovePlayer, glMove, glAdvance, glDeclareFinale, glSetStageTime, glSetStageStatus, glPublishRoom, glHideRoom, entryText, prizeText, versus,
  glSetPrediction, finalistsOf, predReward, PRED_REWARDS, GLVote,
} from '../../services/grandLeague';

const fmt = (t?: number) => (t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : 'TBA');
const toLocalInput = (t?: number) => {
  const d = new Date(t || Date.now() + 3600_000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

interface Form { id: string | null; mode: GLMode; title: string; start: string; total: number; entryFee: number; prize1: number; prize2: number; bonusXp: number; stages: GLStage[]; joined: number }

/* ------------------------------ one stage: time, status, rooms, qualifiers ------------------------------ */
/** Fan Prediction control (Super Admin): ON/OFF before the match + reward coins (10 / 20) + live vote count. */
const PredictionBox: React.FC<{ c: GrandLeague; busy: boolean; run: (fn: () => Promise<unknown>, ok: string | ((r: any) => string)) => Promise<void> }> = ({ c, busy, run }) => {
  const { data: votes } = useDbValue<Record<string, GLVote>>(`glVotes/${c.id}`);
  const fin = finalistsOf(c);
  const on = !!c.pred?.enabled;
  const reward = predReward(c);
  const locked = c.status === 'ended' || c.status === 'cancelled';
  const list = Object.values(votes || {});
  const total = list.length;
  return (
    <div className="rounded-xl border border-fuchsia-500/30 bg-fuchsia-950/10 p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-100">🎯 Fan Prediction & Free Vote</p>
          <p className="text-[10px] text-slate-400">{fin.length === 2 ? `${fin[0].name} vs ${fin[1].name}` : 'Finale ke 2 finalist abhi set nahi (voting tab khulegi jab dono finalist ho).'}</p>
        </div>
        <button
          type="button" role="switch" aria-checked={on} disabled={busy || locked}
          onClick={() => run(() => glSetPrediction(c, !on, reward), on ? 'Prediction OFF' : 'Prediction ON')}
          className={`relative w-12 h-7 rounded-full shrink-0 transition-colors ${on ? 'bg-fuchsia-500' : 'bg-slate-700'} disabled:opacity-50`}
        >
          <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
        </button>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] uppercase text-slate-400 mr-1">Reward</span>
        {PRED_REWARDS.map((r) => (
          <button key={r} type="button" disabled={busy || locked} onClick={() => run(() => glSetPrediction(c, on, r), `Reward = ${r} coins`)}
            className={`px-3 py-1 rounded-lg text-xs font-bold border ${reward === r ? 'bg-fuchsia-600 border-fuchsia-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-300'} disabled:opacity-50`}>
            {r} Coins
          </button>
        ))}
      </div>
      {fin.length === 2 && (
        <div className="text-[11px] text-slate-300 flex flex-wrap gap-x-3">
          <span>🗳 Votes: <b>{total}</b></span>
          {fin.map((f) => <span key={f.uid}>{f.name}: <b>{list.filter((v) => v?.pick === f.uid).length}</b></span>)}
        </div>
      )}
      {c.pred?.result && <p className="text-[11px] text-emerald-300">✅ Reward diya: {c.pred.result.rewarded} fans × {c.pred.result.reward} Coins</p>}
      <p className="text-[10px] text-slate-500">ON karne par jab Final (Top 2) ho, baaki users free vote kar sakte hain. Result declare hote hi sahi prediction walon ko auto +{reward} Bonus Coins.</p>
    </div>
  );
};

const StageBox: React.FC<{ c: GrandLeague; i: number; stage: GLStage; confirms: Record<string, number>; rooms: Record<string, GLRoom>; busy: boolean; run: (fn: () => Promise<unknown>, ok: string | ((r: any) => string)) => Promise<void>; onPick: () => void }> = ({ c, i, stage, confirms, rooms, busy, run, onPick }) => {
  const stages = stagesOf(c);
  const last = i === stages.length - 1;
  const at = stageStart(c, i);
  const [time, setTime] = useState(toLocalInput(at));
  const here = Object.entries<GLSlot>(c.slots || {}).filter(([, s]) => (s.round || 1) === i + 1);
  const confirmed = here.filter(([, s]) => Number(confirms[s.uid]) >= i + 1).length;
  const groups = i === 0 && (stage.groups || 0) > 1 ? Array.from({ length: stage.groups! }, (_, k) => String.fromCharCode(65 + k)) : [undefined];
  const [form, setForm] = useState<Record<string, { id: string; pass: string; live: string }>>({});
  const st = stage.status || 'scheduled';

  return (
    <div className="rounded-xl border border-[#1c2740] bg-[#080d1a] p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-amber-300 truncate">STAGE {i + 1} • {stage.name}</p>
        <Badge color={st === 'live' ? 'red' : st === 'done' ? 'purple' : 'cyan'}>{st.toUpperCase()}</Badge>
      </div>
      <p className="text-[10px] text-slate-500">{here.length} in this stage{i > 0 ? ` • ${confirmed} joined the stage` : ''} • {stage.game}{!last ? ` • top ${stage.qualify} advance` : ''}</p>

      <div className="flex gap-1.5">
        <input type="datetime-local" className={`${inputCls} !py-1.5`} value={time} onChange={(e) => setTime(e.target.value)} />
        <Btn small tone="ghost" disabled={busy} onClick={() => run(() => glSetStageTime(c, i, new Date(time).getTime()), 'Time saved • players notified')}>Set time</Btn>
      </div>
      <p className="text-[10px] text-slate-500">Now: {fmt(at)}{i === 0 ? ' (also the last moment to register)' : ''}</p>

      <div className="grid grid-cols-3 gap-1.5">
        {(['scheduled', 'live', 'done'] as const).map((k) => (
          <Btn key={k} small tone={st === k ? 'cyan' : 'ghost'} disabled={busy || st === k} onClick={() => run(() => glSetStageStatus(c, i, k), k === 'live' ? 'Stage is LIVE • players notified' : `Stage ${k}`)}>{k === 'scheduled' ? 'Scheduled' : k === 'live' ? '● Live' : 'Done'}</Btn>
        ))}
      </div>

      {groups.map((g) => {
        const key = roomKey(i + 1, g);
        const cur = rooms[key];
        const f = form[key] || { id: cur?.roomId || '', pass: cur?.roomPass || '', live: cur?.liveUrl || '' };
        const set = (patch: Partial<typeof f>) => setForm({ ...form, [key]: { ...f, ...patch } });
        return (
          <div key={key} className="rounded-lg border border-[#1c2740] p-2 space-y-1.5">
            <p className="text-[11px] font-bold text-slate-300">🔑 Room ID & Password{g ? ` – Room ${g}` : ''}{cur ? <span className="ml-1 text-emerald-400">• sent</span> : ''}</p>
            <div className="grid grid-cols-2 gap-1.5">
              <input className={`${inputCls} !py-1.5`} placeholder="Room ID" value={f.id} onChange={(e) => set({ id: e.target.value })} />
              <input className={`${inputCls} !py-1.5`} placeholder="Password" value={f.pass} onChange={(e) => set({ pass: e.target.value })} />
            </div>
            <input className={`${inputCls} !py-1.5`} placeholder="YouTube live link (optional)" value={f.live} onChange={(e) => set({ live: e.target.value })} />
            <div className="grid grid-cols-2 gap-1.5">
              <Btn small disabled={busy} onClick={() => run(() => glPublishRoom(c, i, g, f.id, f.pass, f.live), (n) => `Room sent to ${n} player${n === 1 ? '' : 's'}`)}>{cur ? 'Update & notify' : 'Send & notify'}</Btn>
              <Btn small tone="ghost" disabled={busy || !cur} onClick={() => run(() => glHideRoom(c, i, g), 'Room hidden')}>Hide room</Btn>
            </div>
          </div>
        );
      })}

      {!last && <Btn small full tone="amber" disabled={busy || here.length === 0} onClick={onPick}><Users className="w-3.5 h-3.5" /> Select qualifiers → Stage {i + 2}</Btn>}
    </div>
  );
};

/** Admin: create / edit / run SAHENSHA GRAND LEAGUE (stage by stage). Admin only. */
export const AdminGrandLeague: React.FC = () => {
  const all = useDbValue<Record<string, Omit<GrandLeague, 'id'>>>('crazyChampionships').data;
  const toast = useToast();
  const [form, setForm] = useState<Form | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [view, setView] = useState<'stages' | 'players'>('stages');
  const [finale, setFinale] = useState<{ c: GrandLeague; first: string; second: string } | null>(null);
  const [pick, setPick] = useState<{ c: GrandLeague; stage: number; sel: Record<string, boolean> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [plSel, setPlSel] = useState<Record<string, boolean>>({});

  const list = Object.entries(all || {}).map(([id, c]) => ({ id, ...c }) as GrandLeague).sort((a, b) => (b.startAt || 0) - (a.startAt || 0));
  const openC = open ? list.find((x) => x.id === open) : null;
  const confirms = useDbValue<Record<string, number>>(open ? `glConfirm/${open}` : null).data || {};
  const rooms = useDbValue<Record<string, GLRoom>>(open ? `glRooms/${open}` : null).data || {};

  const run = async (fn: () => Promise<unknown>, ok: string | ((r: any) => string)) => {
    setBusy(true);
    try { const r = await fn(); toast.show(typeof ok === 'function' ? ok(r) : ok); } catch (e: any) { toast.show(e?.message || 'Failed', true); }
    setBusy(false);
  };

  const newForm = (): Form => ({ id: null, mode: 'solo', title: '', start: toLocalInput(), total: 48, entryFee: 0, prize1: 0, prize2: 0, bonusXp: DEFAULT_BONUS_XP, stages: defaultStages(48, 'solo'), joined: 0 });
  const editForm = (c: GrandLeague): Form => ({ id: c.id, mode: c.mode, title: c.title || '', start: toLocalInput(c.startAt), total: c.totalSlots || 48, entryFee: c.entryFee || 0, prize1: c.prize1 || 0, prize2: c.prize2 || 0, bonusXp: c.bonusXp ?? DEFAULT_BONUS_XP, stages: stagesOf(c).map((s) => ({ ...s })), joined: Object.keys(c.slots || {}).length });

  const save = async () => {
    if (!form) return;
    const start = new Date(form.start).getTime();
    if (!start || Number.isNaN(start)) return toast.show('Choose a start date & time.', true);
    if (form.total < 2 || form.total > 300) return toast.show('Total must be between 2 and 300.', true);
    if (form.entryFee < 0 || form.prize1 < 0 || form.prize2 < 0 || form.bonusXp < 0) return toast.show('Amounts cannot be negative.', true);
    if (form.stages.length < 1) return toast.show('Add at least one stage.', true);
    const fixed = normalizeStages(form.stages); // last stage = Clash Squad Grand Finale (Top 2)
    for (const s of fixed) if (!s.name.trim() || s.players < 1 || s.qualify < 1 || s.qualify > s.players) return toast.show(`Check stage “${s.name || '?'}”: qualify must be between 1 and its players.`, true);
    for (let k = 1; k < fixed.length; k++) {
      const prev = fixed[k - 1], cur = fixed[k];
      if (cur.startAt && prev.startAt !== undefined && cur.startAt < (k === 1 ? start : prev.startAt || 0)) return toast.show(`Stage ${k + 1} cannot start before stage ${k}.`, true);
    }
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
        stages: fixed.map((s, k) => ({ ...s, name: s.name.trim(), startAt: k === 0 ? undefined : s.startAt, ...(s.groups ? { groups: s.groups, perGroup: s.perGroup } : {}) })),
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
    if (!(await askConfirm(`Delete “${c.title}” and all its data?${c.status !== 'ended' && c.status !== 'cancelled' && Number(c.entryFee) > 0 ? '\nPaid entries are refunded first.' : ''}`))) return;
    await run(() => glDelete(c), 'Deleted.');
  };
  const kick = async (c: GrandLeague, n: string, s: GLSlot) => {
    if (!(await askConfirm(`Remove ${s.name} from slot ${n}?${Number(c.entryFee) > 0 ? '\nTheir entry fee is refunded.' : ''}`))) return;
    await run(() => glRemovePlayer(c, n, s), (r) => `Removed${r ? ` • ${r} refunded` : ''}.`);
  };
  const setStage = (i: number, patch: Partial<GLStage>) => form && setForm({ ...form, stages: form.stages.map((s, k) => (k === i ? { ...s, ...patch } : s)) });
  const preset = (mode: GLMode, total: number) => {
    if (!form) return;
    if (form.id && form.joined > 0) return toast.show('Players have already joined – the stages cannot be rebuilt. Edit the stage rows instead.', true);
    setForm({ ...form, mode, total, stages: defaultStages(total, mode) });
  };

  return (
    <div className="space-y-3">
      <Btn full onClick={() => setForm(newForm())}><Plus className="w-4 h-4" /> New Grand League</Btn>

      {list.length === 0 ? <Empty text="No Grand League yet. Create one – players see it on Home → SAHENSHA GRAND LEAGUE." /> : list.map((c) => {
        const stages = stagesOf(c);
        const slots = Object.entries<GLSlot>(c.slots || {}).sort((a, b) => Number(a[0]) - Number(b[0]));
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
              <Btn small tone="ghost" disabled={busy || c.status !== 'open'} onClick={() => setStatus(c, 'started')}><Play className="w-3.5 h-3.5" /> Close join</Btn>
              <Btn small tone="ghost" disabled={busy || c.status === 'ended' || c.status === 'cancelled'} onClick={() => setForm(editForm(c))}><Pencil className="w-3.5 h-3.5" /> Edit</Btn>
              <Btn small tone="ghost" disabled={busy || c.status === 'ended' || c.status === 'cancelled'} onClick={() => cancel(c)}><XCircle className="w-3.5 h-3.5" /> Cancel</Btn>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Btn small tone="cyan" onClick={() => { setOpen(isOpen && view === 'stages' ? null : c.id); setView('stages'); }}>{isOpen && view === 'stages' ? 'Hide stages' : 'Stages & rooms'}</Btn>
              <Btn small tone="ghost" onClick={() => { setOpen(isOpen && view === 'players' ? null : c.id); setView('players'); }}>{isOpen && view === 'players' ? 'Hide players' : `Players (${slots.length})`}</Btn>
            </div>
            {c.status !== 'ended' && c.status !== 'cancelled' && (
              <Btn small full tone="amber" disabled={busy || finalists.length < 1} onClick={() => setFinale({ c, first: finalists[0]?.[1].uid || '', second: finalists[1]?.[1].uid || '' })}><Crown className="w-3.5 h-3.5" /> Declare Grand Finale result{finalists.length < 1 ? ' (no finalist yet)' : ''}</Btn>
            )}
            {c.status !== 'cancelled' && <PredictionBox c={c} busy={busy} run={run} />}
            <Btn small full tone="danger" disabled={busy} onClick={() => del(c)}><Trash2 className="w-3.5 h-3.5" /> Delete</Btn>

            {isOpen && view === 'stages' && openC && (
              <div className="space-y-2 pt-1">
                {stages.map((s, i) => <StageBox key={i} c={openC} i={i} stage={s} confirms={confirms} rooms={rooms} busy={busy} run={run} onPick={() => setPick({ c: openC, stage: i + 1, sel: {} })} />)}
                <p className="text-[10px] text-slate-500">Flow for every stage: set time → (players tap JOIN STAGE) → send Room ID/Password → ● Live → after the match select the qualifiers → Done. Notifications are sent automatically.</p>
              </div>
            )}

            {isOpen && view === 'players' && (
              <div className="space-y-1.5 pt-1">
                {slots.length > 0 && (() => {
                  const chosen = slots.filter(([n, s]) => plSel[n] && (s.round || 1) < stages.length);
                  return (
                    <div className="sticky top-0 z-10 rounded-xl border border-emerald-500/40 bg-[#07130f] p-2 space-y-1.5">
                      <div className="flex gap-1.5">
                        <Btn small tone="ghost" onClick={() => setPlSel(Object.fromEntries(slots.filter(([, s]) => (s.round || 1) < stages.length).map(([n]) => [n, true])))}>Select all</Btn>
                        <Btn small tone="ghost" onClick={() => setPlSel({})}>Clear</Btn>
                      </div>
                      <Btn small full disabled={busy || chosen.length === 0} onClick={async () => {
                        if (!(await askConfirm(`Qualify ${chosen.length} player(s) for their next stage?\nNo entry fee again • +${c.bonusXp ?? DEFAULT_BONUS_XP} XP each • they get a notification.`))) return;
                        const byRound: Record<number, string[]> = {};
                        chosen.forEach(([n, s]) => { const r = s.round || 1; (byRound[r] ||= []).push(n); });
                        await run(async () => { let t = 0; for (const [r, ns] of Object.entries(byRound)) t += await glAdvance(c, ns, Number(r)); return t; }, (t) => `${t} qualified for the next stage • XP added • notified`);
                        setPlSel({});
                      }}>✅ Qualify {chosen.length} for next stage & save</Btn>
                    </div>
                  );
                })()}
                {slots.length === 0 ? <p className="text-[11px] text-slate-500">Nobody joined yet.</p> : slots.map(([n, s]) => {
                  const r = Math.min(s.round || 1, stages.length);
                  return (
                    <div key={n} className="flex items-center gap-1.5 bg-[#080d1a] border border-[#1c2740] rounded-xl px-2.5 py-2">
                      <button disabled={busy || r >= stages.length} onClick={() => setPlSel({ ...plSel, [n]: !plSel[n] })} aria-label="Qualify for next stage" className={`w-5 h-5 shrink-0 rounded border flex items-center justify-center text-[11px] disabled:opacity-30 ${plSel[n] ? 'bg-emerald-500 border-emerald-500 text-slate-950' : 'border-slate-600'}`}>{plSel[n] ? '✓' : ''}</button>
                      <span className="w-6 text-[11px] text-slate-500">{n}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-100 truncate">{s.name}</p>
                        <p className="text-[10px] text-slate-500 truncate">Stage {r}: {stages[r - 1]?.name}{(c.totalSlots || 0) > groupSize(c.mode) ? ` • Room ${groupOf(Number(n), c.mode)}` : ''}{s.bonusXp ? ` • +${s.bonusXp} XP` : ''}</p>
                        {s.members ? <p className="text-[10px] text-cyan-300 break-words">👥 IGN: {s.members}</p> : c.mode === 'solo' ? <p className="text-[10px] text-cyan-300 break-words">🎮 IGN: {s.name}</p> : null}
                        <p className="text-[10px] text-slate-400 break-all select-text">🆔 UID: {s.uid}</p>
                      </div>
                      <button disabled={busy || r <= 1} onClick={() => run(() => glMove(c, n, s, -1), (m) => m)} className="p-1.5 rounded-lg bg-slate-700/40 text-slate-300 disabled:opacity-30" aria-label="Back one stage"><ChevronDown className="w-4 h-4" /></button>
                      <button disabled={busy || r >= stages.length} onClick={() => run(() => glMove(c, n, s, 1), (m) => m)} className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 disabled:opacity-30" aria-label="Next stage"><ChevronUp className="w-4 h-4" /></button>
                      <button disabled={busy} onClick={() => kick(c, n, s)} className="p-1.5 rounded-lg bg-red-500/15 text-red-300" aria-label="Remove"><UserMinus className="w-4 h-4" /></button>
                    </div>
                  );
                })}
                <p className="text-[10px] text-slate-500">▲ / ▼ are for corrections (one player). Tick many players and press “Qualify … for next stage” to move them in one go (no new entry fee, bonus XP added).</p>
              </div>
            )}
          </Card>
        );
      })}

      {/* qualifiers picker */}
      {pick && (() => {
        const live = list.find((x) => x.id === pick.c.id) || pick.c;
        const stages = stagesOf(live);
        const here = Object.entries<GLSlot>(live.slots || {}).filter(([, s]) => (s.round || 1) === pick.stage).sort((a, b) => Number(a[0]) - Number(b[0]));
        const chosen = here.filter(([n]) => pick.sel[n]).map(([n]) => n);
        const target = stages[pick.stage - 1].qualify;
        return (
          <Modal title={`Stage ${pick.stage} → Stage ${pick.stage + 1}`} onClose={() => setPick(null)} wide>
            <p className="text-[11px] text-slate-400">Tap the players / teams that qualified. Target: <b className="text-amber-300">{target}</b> • selected: <b className={chosen.length > target ? 'text-red-400' : 'text-emerald-400'}>{chosen.length}</b></p>
            <div className="flex gap-1.5">
              <Btn small tone="ghost" onClick={() => setPick({ ...pick, sel: Object.fromEntries(here.map(([n]) => [n, true])) })}>Select all</Btn>
              <Btn small tone="ghost" onClick={() => setPick({ ...pick, sel: {} })}>Clear</Btn>
            </div>
            <div className="space-y-1.5 max-h-[50vh] overflow-y-auto">
              {here.map(([n, s]) => (
                <button key={n} onClick={() => setPick({ ...pick, sel: { ...pick.sel, [n]: !pick.sel[n] } })} className={`w-full flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left ${pick.sel[n] ? 'border-emerald-400 bg-emerald-500/10' : 'border-[#1c2740] bg-[#080d1a]'}`}>
                  <span className={`w-5 h-5 rounded border flex items-center justify-center text-[11px] ${pick.sel[n] ? 'bg-emerald-500 border-emerald-500 text-slate-950' : 'border-slate-600'}`}>{pick.sel[n] ? '✓' : ''}</span>
                  <span className="w-6 text-[11px] text-slate-500">{n}</span>
                  <span className="flex-1 min-w-0"><span className="block text-xs font-bold text-slate-100 truncate">{s.name}</span><span className="block text-[10px] text-slate-500 truncate">{(live.totalSlots || 0) > groupSize(live.mode) && pick.stage === 1 ? `Room ${groupOf(Number(n), live.mode)} • ` : ''}{s.members || ''}</span></span>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500">They get +{live.bonusXp ?? DEFAULT_BONUS_XP} bonus XP, a notification and the “JOIN STAGE {pick.stage + 1}” button.</p>
            <Btn full disabled={busy || chosen.length === 0} onClick={async () => {
              if (chosen.length > target && !(await askConfirm(`You selected ${chosen.length} but only ${target} should qualify. Continue?`))) return;
              await run(() => glAdvance(live, chosen, pick.stage), (n) => `${n} moved to Stage ${pick.stage + 1} • notified`);
              setPick(null);
            }}>Advance {chosen.length} to Stage {pick.stage + 1}</Btn>
          </Modal>
        );
      })()}

      {form && (
        <Modal title={form.id ? 'Edit Grand League' : 'New Grand League'} onClose={() => setForm(null)} wide>
          <Field label="Mode">
            <div className="grid grid-cols-3 gap-1.5">
              {(['solo', 'duo', 'squad'] as GLMode[]).map((m) => (
                <button key={m} disabled={!!form.id} onClick={() => preset(m, totalsOf(m)[0])} className={`py-2 rounded-xl text-xs font-bold border disabled:opacity-60 ${form.mode === m ? 'bg-[#00d4f0] text-slate-950 border-[#00d4f0]' : 'bg-[#080d1a] text-slate-300 border-[#1c2740]'}`}>{m.toUpperCase()}</button>
              ))}
            </div>
          </Field>
          <Field label="Title (optional)"><input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={`${form.mode.toUpperCase()} GRAND LEAGUE`} /></Field>
          <Field label="Stage 1 start (last moment to register)"><input type="datetime-local" className={inputCls} value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></Field>

          <Field label={`Total ${form.mode === 'solo' ? 'Players' : 'Teams'} (${form.mode === 'solo' ? '48 solo' : form.mode === 'duo' ? '24 duo' : '12 squad'} = 1 room)`} hint={`One room = ${groupSize(form.mode)} ${form.mode === 'solo' ? 'players' : 'teams'} (${teamSize(form.mode)} per team). More than one room adds a “Mega Auditions” stage. Picking a size loads the stages below – you can edit them.`}>
            <div className="grid grid-cols-3 gap-1.5">
              {totalsOf(form.mode).map((t) => (
                <button key={t} onClick={() => preset(form.mode, t)} className={`py-2 rounded-xl text-xs font-bold border ${form.total === t ? 'bg-[#ffb800] text-slate-950 border-[#ffb800]' : 'bg-[#080d1a] text-slate-300 border-[#1c2740]'}`}>{t}</button>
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
          <p className="text-[10px] text-slate-500">The LAST stage is always the CLASH SQUAD GRAND FINALE – Top 2 (🥇 Champion + 🥈 Runner-up), whether you keep 3, 4 or 5 stages. Cash goes only to the Grand Finale 1st & 2nd. Earlier stages: free next-stage entry + bonus XP.</p>

          <div className="space-y-2">
            <div className="flex items-center justify-between"><span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Stages ({form.stages.length})</span>
              <button onClick={() => setForm({ ...form, stages: [...form.stages.slice(0, -1), { name: 'New Stage', players: 12, qualify: 6, game: 'BR Full Map' }, form.stages[form.stages.length - 1]] })} className="text-[11px] font-bold text-cyan-300">+ Add stage</button></div>
            {form.stages.map((s, i) => {
              const last = i === form.stages.length - 1;
              return (
                <div key={i} className="rounded-xl border border-[#1c2740] bg-[#080d1a] p-2.5 space-y-1.5">
                  <div className="flex items-center gap-2"><span className="text-[11px] font-bold text-amber-300 shrink-0">{last ? 'FINALE' : `STAGE ${i + 1}`}</span>
                    <input className={`${inputCls} !py-1.5 ${last && form.stages.length > 1 ? 'opacity-60' : ''}`} disabled={last && form.stages.length > 1} value={last && form.stages.length > 1 ? 'CLASH SQUAD GRAND FINALE' : s.name} onChange={(e) => setStage(i, { name: e.target.value })} />
                    {form.stages.length > 1 && <button onClick={() => setForm({ ...form, stages: form.stages.filter((_, k) => k !== i) })} className="text-red-400 p-1" aria-label="Remove stage"><X className="w-4 h-4" /></button>}</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <label className="text-[9px] text-slate-500 uppercase">{form.mode === 'solo' ? 'Players' : 'Teams'}<input type="number" min={1} className={`${inputCls} !py-1.5 mt-0.5`} disabled={last && form.stages.length > 1} value={last && form.stages.length > 1 ? 2 : s.players} onChange={(e) => setStage(i, { players: Number(e.target.value) })} /></label>
                    <label className="text-[9px] text-slate-500 uppercase">{last ? 'Winners' : 'Qualify'}<input type="number" min={1} className={`${inputCls} !py-1.5 mt-0.5`} disabled={last && form.stages.length > 1} value={last && form.stages.length > 1 ? 1 : s.qualify} onChange={(e) => setStage(i, { qualify: Number(e.target.value) })} /></label>
                    <label className="text-[9px] text-slate-500 uppercase">{last ? 'Finale mode' : 'Game'}
                      <select disabled={last && form.stages.length > 1} className={`${inputCls} !py-1.5 mt-0.5`} value={last && form.stages.length > 1 ? 'Clash Squad' : s.game} onChange={(e) => setStage(i, { game: e.target.value as GLStage['game'] })}><option value="BR Full Map">BR Full Map</option><option value="Clash Squad">Clash Squad ({versus(form.mode)})</option></select></label>
                  </div>
                  {i > 0 && (
                    <label className="block text-[9px] text-slate-500 uppercase">Stage time (optional – can also be set later)
                      <input type="datetime-local" className={`${inputCls} !py-1.5 mt-0.5`} value={s.startAt ? toLocalInput(s.startAt) : ''} onChange={(e) => setStage(i, { startAt: e.target.value ? new Date(e.target.value).getTime() : undefined })} /></label>
                  )}
                  {(s.groups || 0) > 1 && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="text-[9px] text-slate-500 uppercase">Rooms<input type="number" min={1} className={`${inputCls} !py-1.5 mt-0.5`} value={s.groups} onChange={(e) => setStage(i, { groups: Number(e.target.value), qualify: Number(e.target.value) * (s.perGroup || 0) })} /></label>
                      <label className="text-[9px] text-slate-500 uppercase">Top per room<input type="number" min={1} className={`${inputCls} !py-1.5 mt-0.5`} value={s.perGroup} onChange={(e) => setStage(i, { perGroup: Number(e.target.value), qualify: (s.groups || 1) * Number(e.target.value) })} /></label>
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
