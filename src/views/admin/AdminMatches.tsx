import React, { useMemo, useState } from 'react';
import { Plus, Key, Play, Youtube, Trophy, Ban, Users, Pencil, Trash2, RotateCcw, Eye, EyeOff, Loader2, Swords, ChevronDown, MoreVertical, Check, Copy } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useDbValue } from '../../hooks/useDb';
import { Match, MatchParticipant, MatchResultRow, MatchRoom } from '../../types';
import {
  adminCreateMatch,
  adminUpdateMatch,
  adminSetRoom,
  adminHideRoom,
  adminStartMatch,
  adminCancelMatch,
  adminDeclareResults,
  adminRemovePlayer,
  adminDeleteMatch,
  adminDeleteMatchesByStatus,
  adminRestoreHallOfFame,
  adminEditResults,
  diffResults,
  suggestPrize,
  MatchInput,
  BulkResult,
} from '../../services/matches';
import { scheduleLabel, toLocalInput, fromLocalInput, r2, num, toList } from '../../utils/format';
import { DEFAULT_RULES } from '../MatchDetailView';
import { Card, Badge, Btn, Field, inputCls, Empty, Modal, useToast, askConfirm, askPrompt, SearchBox, matchesQuery } from './ui';
import { NumInput } from '../../components/NumInput';
import { Coin } from '../../components/Coin';
import { ImageInput } from '../../components/ImageInput';
import { AutoMatchModal } from './AdminAutoMatches';

const statusBadge = (m: Match) => {
  if ((m as any).cancelling) return <Badge color="red">Refunding…</Badge>;
  if ((m as any).settling) return <Badge color="amber">Paying…</Badge>;
  switch (m.status) {
    case 'upcoming': return <Badge color="cyan">Upcoming</Badge>;
    case 'ongoing': return <Badge color="green">Live</Badge>;
    case 'results': return <Badge color="purple">Results</Badge>;
    case 'cancelled': return <Badge color="red">Cancelled</Badge>;
  }
};

const emptyForm = (gameId: string): MatchInput & { rankText: string; startText: string; rulesText: string; image: string } => ({
  gameId,
  title: '',
  map: 'Bermuda',
  matchType: 'Solo',
  perspective: 'TPP',
  entryFee: 10,
  perKill: 7,
  totalPrize: 500,
  totalSlots: 48,
  startAt: Date.now() + 3600_000,
  rankText: '',
  rulesText: DEFAULT_RULES.join('\n'),
  startText: toLocalInput(Date.now() + 3600_000),
  image: '',
});

/* ---------------------------- create / edit ---------------------------- */
/** Copy ka time: purane match ka same time, agle din (aur agar wo bhi nikal gaya to aur aage) – hamesha future me, phir bhi edit ho sakta hai. */
const nextCopySlot = (startAt?: number): number => {
  const DAY = 86400000;
  const min = Date.now() + 30 * 60000;
  let t = (startAt || Date.now()) + DAY;
  if (t < min) t += Math.ceil((min - t) / DAY) * DAY;
  return t;
};

const MatchForm: React.FC<{ match?: Match; copyOf?: Match; allowed?: string[]; onClose: () => void; onDone: (msg: string, err?: boolean) => void }> = ({ match, allowed, onClose, onDone, copyOf }) => {
  const { games: allGames } = useApp();
  const games = allowed ? allGames.filter((g) => allowed.includes(g.id)) : allGames;
  const [f, setF] = useState(() => {
    if (copyOf) {
      const t = nextCopySlot(copyOf.startAt);
      return {
        gameId: copyOf.gameId, title: `${copyOf.title} (Copy)`, map: copyOf.map, matchType: copyOf.matchType, perspective: copyOf.perspective,
        entryFee: copyOf.entryFee, perKill: copyOf.perKill, totalPrize: copyOf.totalPrize, totalSlots: copyOf.totalSlots,
        startAt: t, rankText: (copyOf.rankPrizes || []).join(','), rulesText: copyOf.rules ?? DEFAULT_RULES.join('\n'), startText: toLocalInput(t), image: copyOf.image || '',
      };
    }
    return match
      ? {
          gameId: match.gameId, title: match.title, map: match.map, matchType: match.matchType, perspective: match.perspective,
          entryFee: match.entryFee, perKill: match.perKill, totalPrize: match.totalPrize, totalSlots: match.totalSlots,
          startAt: match.startAt || Date.now(), rankText: (match.rankPrizes || []).join(','), rulesText: match.rules ?? DEFAULT_RULES.join('\n'), startText: toLocalInput(match.startAt || Date.now()), image: match.image || '',
        }
      : emptyForm(games[0]?.id || '');
  });
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof f>) => setF((p) => ({ ...p, ...patch }));
  const locked = !!match && match.filledSlots > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const input: MatchInput = {
      gameId: f.gameId, title: f.title, map: f.map, matchType: f.matchType, perspective: f.perspective,
      entryFee: num(f.entryFee), perKill: num(f.perKill), totalPrize: num(f.totalPrize), totalSlots: num(f.totalSlots),
      startAt: fromLocalInput(f.startText) || f.startAt,
      rankPrizes: f.rankText.split(',').map((x) => num(x.trim())).filter((x) => x > 0),
      rules: f.rulesText,
      image: f.image,
    };
    const r = match ? await adminUpdateMatch(match, input) : await adminCreateMatch(input);
    setBusy(false);
    if (r.ok) {
      onDone(match ? 'Match updated.' : 'Match created and live for players!');
      onClose();
    } else onDone(r.error || 'Error', true);
  };

  return (
    <Modal title={match ? `Edit • ${match.title}` : copyOf ? `Copy • ${copyOf.title}` : 'Create New Match'} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Match title">
          <input required className={inputCls} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="Daily Evening Pro Series #101" />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Game">
            <select className={inputCls} value={f.gameId} onChange={(e) => set({ gameId: e.target.value })}>
              {games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </Field>
          <Field label="Map"><input className={inputCls} value={f.map} onChange={(e) => set({ map: e.target.value })} /></Field>
          <Field label="Type">
            <select className={inputCls} value={f.matchType} onChange={(e) => set({ matchType: e.target.value as any })}>
              <option>Solo</option><option>Duo</option><option>Squad</option>
            </select>
          </Field>
          <Field label="Perspective">
            <select className={inputCls} value={f.perspective} onChange={(e) => set({ perspective: e.target.value as any })}>
              <option>TPP</option><option>FPP</option>
            </select>
          </Field>
          <Field label="Entry fee (Coins)" hint={locked ? 'Locked: players already joined' : undefined}>
            <NumInput  min="0" disabled={locked} className={inputCls} value={f.entryFee} onChange={(e) => set({ entryFee: Number(e.target.value) })} />
          </Field>
          <Field label="Per kill (Coins)"><NumInput  min="0" className={inputCls} value={f.perKill} onChange={(e) => set({ perKill: Number(e.target.value) })} /></Field>
          <Field label="Total prize pool (Coins)"><NumInput  min="0" className={inputCls} value={f.totalPrize} onChange={(e) => set({ totalPrize: Number(e.target.value) })} /></Field>
          <Field label="Total slots"><NumInput  min="1" className={inputCls} value={f.totalSlots} onChange={(e) => set({ totalSlots: Number(e.target.value) })} /></Field>
        </div>
        <Field label="Start date & time">
          <input type="datetime-local" required className={inputCls} value={f.startText} onChange={(e) => set({ startText: e.target.value })} />
        </Field>
        <Field label="Rank prizes (Coins) (1st, 2nd, 3rd…)" hint="Comma separated, e.g. 200,100,50. Used to auto-fill the result sheet.">
          <input className={inputCls} value={f.rankText} onChange={(e) => set({ rankText: e.target.value })} placeholder="200,100,50" />
        </Field>
        {games.length === 0 && <p className="text-[11px] text-amber-300">No category available – create one in the Categories tab first.</p>}
        <Field label="Match image (optional)" hint="Upload a photo or paste a link. It shows in the match card under the time line (e.g. under “Today 7:00 PM”). Empty = normal card.">
          <ImageInput kind="admin" className={inputCls} value={f.image} onChange={(v) => set({ image: v })} placeholder="https://…/match-banner.jpg" />
        </Field>
        {f.image && <img src={f.image} alt="" className="w-full h-28 object-cover rounded-xl border border-slate-700" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />}
        <Field label="Match rules (one rule per line)" hint="Shown to players when they open this match.">
          <textarea rows={5} className={inputCls} value={f.rulesText} onChange={(e) => set({ rulesText: e.target.value })} placeholder={'POV mandatory\nNo hacks'} />
        </Field>
        <Btn type="submit" full disabled={busy || games.length === 0}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}{match ? 'Save changes' : copyOf ? 'Create copy' : 'Create match'}</Btn>
      </form>
    </Modal>
  );
};

/* ---------------------------- result sheet ---------------------------- */
interface SheetRow { p: MatchParticipant; rank: number; kills: number; prizeText: string; auto: boolean }

const ResultSheet: React.FC<{ match: Match; players: MatchParticipant[]; onClose: () => void; onDone: (msg: string, err?: boolean) => void }> = ({ match, players, onClose, onDone }) => {
  const editMode = match.status === 'results';
  const saved: MatchResultRow[] | null = match.results ? (Array.isArray(match.results) ? match.results : Object.values(match.results)) : null;
  const locked = !!saved && !editMode;
  const [rows, setRows] = useState<SheetRow[]>(() =>
    players.map((p, i) => {
      const s = saved?.find((r) => r.uid === p.uid);
      return { p, rank: s?.rank ?? 0, kills: s?.kills ?? 0, prizeText: s ? String(s.prize) : '0', auto: !s && !editMode };
    })
  );
  const [busy, setBusy] = useState(false);

  const update = (i: number, patch: Partial<SheetRow>) =>
    setRows((prev) => prev.map((r, idx) => {
      if (idx !== i) return r;
      const n = { ...r, ...patch };
      if (n.auto && ('rank' in patch || 'kills' in patch)) n.prizeText = String(suggestPrize(match, n.kills, n.rank).prize);
      return n;
    }));

  const total = rows.reduce((s, r) => s + num(r.prizeText), 0);
  const over = total > match.totalPrize + 0.001;

  const buildPayload = (): MatchResultRow[] =>
    rows.map((r) => {
      const sp = suggestPrize(match, r.kills, r.rank);
      return { uid: r.p.uid, inGameName: r.p.inGameName, rank: r.rank, kills: r.kills, killPrize: sp.killPrize, rankPrize: sp.rankPrize, prize: r2(num(r.prizeText)) };
    });

  const submit = async () => {
    const payload = buildPayload();
    if (editMode) {
      const changes = diffResults(saved || [], payload);
      if (changes.length === 0) return onDone('Nothing changed in the prizes.', true);
      const lines = changes.map((c) => `• ${c.name}: ${c.oldPrize} Coins → ${c.newPrize} Coins (${c.delta > 0 ? '+' : ''}${c.delta} Coins)`).join('\n');
      if (!(await askConfirm(`Correct the result?\n\n${lines}\n\nOld prize is taken out and the new prize is put in – nobody gets paid twice.`))) return;
      setBusy(true);
      const res = await adminEditResults(match, payload);
      setBusy(false);
      if (res.ok) {
        onDone(`Result corrected for ${changes.length} player(s).${res.shortfalls.length ? `\nNote:\n${res.shortfalls.join('\n')}` : ''}`, res.shortfalls.length > 0);
        onClose();
      } else onDone(`Some corrections failed – press again to retry (no one is changed twice):\n${res.errors.join('\n')}`, true);
      return;
    }
    if (!(await askConfirm(`Pay ${r2(total)} Coins to ${rows.filter((r) => num(r.prizeText) > 0).length} player(s) and close this match?`))) return;
    setBusy(true);
    const res: BulkResult = await adminDeclareResults(match, payload);
    setBusy(false);
    if (res.ok) {
      onDone(`Results declared. ${res.amount} Coins credited to winners. Spin/Scratch progress counted.`);
      onClose();
    } else onDone(`Some payouts failed – press "Declare" again to retry (no one is paid twice):\n${res.errors.join('\n')}`, true);
  };

  return (
    <Modal title={`${editMode ? 'Edit Results' : 'Declare Results'} • ${match.title}`} onClose={onClose} wide>
      {editMode && <p className="text-[11px] text-cyan-300 bg-cyan-950/30 border border-cyan-500/30 rounded-xl p-2">Fixing a mistake? Change rank / kills / prize. For every changed player the OLD prize is removed and the NEW prize added, so the final balance is exactly right.</p>}
      {locked && <p className="text-[11px] text-amber-300 bg-amber-950/30 border border-amber-500/30 rounded-xl p-2">A prize sheet was already saved – retrying will use exactly that sheet, so nobody is paid twice.</p>}
      <p className="text-[11px] text-slate-400">Enter each player's rank and kills. Prize = kills × <Coin />{match.perKill} + rank prize (editable). Credited to the <b>Winnings</b> wallet.</p>
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={r.p.uid} className="bg-[#050c0a] border border-slate-800 rounded-xl p-2.5 space-y-2">
            <div className="flex justify-between text-xs"><span className="font-bold text-slate-100 truncate">{r.p.inGameName}</span><span className="font-mono text-slate-500">{r.p.inGameId || ''}</span></div>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Rank"><NumInput  min="0" disabled={locked} className={inputCls} value={r.rank || ''} onChange={(e) => update(i, { rank: num(e.target.value) })} /></Field>
              <Field label="Kills"><NumInput  min="0" disabled={locked} className={inputCls} value={r.kills || ''} onChange={(e) => update(i, { kills: num(e.target.value) })} /></Field>
              <Field label="Prize (Coins)"><NumInput  min="0" disabled={locked} className={`${inputCls} text-emerald-300 font-bold`} value={r.prizeText} onChange={(e) => update(i, { prizeText: e.target.value, auto: false })} /></Field>
            </div>
          </div>
        ))}
      </div>
      <div className={`flex justify-between text-xs font-bold px-1 ${over ? 'text-red-400' : 'text-slate-300'}`}>
        <span>Total payout</span><span className="font-mono"><Coin />{r2(total)} / pool <Coin />{match.totalPrize}</span>
      </div>
      {over && <p className="text-[11px] text-red-300">Payout is higher than the prize pool – double check before paying.</p>}
      <Btn full onClick={submit} disabled={busy || rows.length === 0}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}<Trophy className="w-4 h-4" /> {editMode ? 'Save corrected result' : 'Declare & Pay Winners'}</Btn>
    </Modal>
  );
};

/* ------------------------------ manage ------------------------------ */
const MatchManager: React.FC<{ matchId: string; onClose: () => void; notify: (m: string, e?: boolean) => void }> = ({ matchId, onClose, notify }) => {
  const { data: m } = useDbValue<Match>(`matches/${matchId}`);
  const { data: parts } = useDbValue<Record<string, MatchParticipant>>(`matchParticipants/${matchId}`);
  const { data: room } = useDbValue<MatchRoom>(`matchRooms/${matchId}`);
  const [rid, setRid] = useState('');
  const [rpw, setRpw] = useState('');
  const [live, setLive] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const match = useMemo(() => (m ? ({ ...m, id: matchId } as Match) : null), [m, matchId]);
  const players = useMemo(() => toList<any>(parts).map((p) => ({ ...p, uid: p.uid || p.id })) as MatchParticipant[], [parts]);
  const active = players.filter((p) => p.status === 'joined' || p.status === 'joining' || p.status === 'settled');
  const joined = players.filter((p) => p.status === 'joined' || p.status === 'settled');

  React.useEffect(() => {
    if (room) { setRid(room.roomId); setRpw(room.roomPassword); setLive(room.liveUrl || ''); }
  }, [room?.roomId, room?.roomPassword, room?.liveUrl]);

  if (!match) return <Modal title="Loading…" onClose={onClose}><p className="text-xs text-slate-400">Loading match…</p></Modal>;

  const open = match.status === 'upcoming' || match.status === 'ongoing';
  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); try { await fn(); } finally { setBusy(null); } };

  const release = () => run('room', async () => {
    const r = await adminSetRoom(match, rid, rpw, live);
    r.ok ? notify(`Room released. ${r.notified} joined player(s) notified privately.`) : notify(r.error || 'Error', true);
  });
  const start = () => run('start', async () => { const r = await adminStartMatch(match); r.ok ? notify('Match is now LIVE.') : notify(r.error || 'Error', true); });
  const cancel = async () => {
    if (!await askConfirm(`Cancel "${match.title}" and refund ${active.filter((p) => p.status !== 'settled').length} player(s)? Each player gets back exactly what they paid, into the same wallets.`)) return;
    run('cancel', async () => {
      const r = await adminCancelMatch(match, reason);
      r.ok ? notify(`Match cancelled. ${r.refunded}/${r.total} players refunded (${r.amount} Coins total).`) : notify(`Refund incomplete (${r.refunded}/${r.total}). Press Cancel again to retry – nobody is refunded twice.\n${r.errors.join('\n')}`, true);
    });
  };
  const removePlayer = async (p: MatchParticipant) => {
    if (!await askConfirm(`Refund ${(p as any).fee ?? match.entryFee} Coins to ${p.inGameName} and remove them from the match?`)) return;
    run(`rm-${p.uid}`, async () => { const r = await adminRemovePlayer(match, p, reason || 'Removed by admin'); r.ok ? notify(`${p.inGameName} refunded ${r.amount} Coins.`) : notify(r.error || 'Error', true); });
  };
  const del = async () => {
    if (!await askConfirm('Delete this match permanently?')) return;
    run('del', async () => { const r = await adminDeleteMatch(match); if (r.ok) { notify('Match deleted.'); onClose(); } else notify(r.error || 'Error', true); });
  };

  return (
    <Modal title={match.title} onClose={onClose} wide>
      <div className="flex flex-wrap gap-1.5 items-center">
        {statusBadge(match)}
        <Badge color="slate">{match.map} • {match.matchType} • {match.perspective}</Badge>
        <Badge color="slate">{scheduleLabel(match.startAt, match.scheduleTime)}</Badge>
      </div>
      <div className="grid grid-cols-4 gap-1.5 text-center">
        {[['Entry', `${match.entryFee} Coins`], ['Slots', `${match.filledSlots}/${match.totalSlots}`], ['Pool', `${match.totalPrize} Coins`], ['Collected', `${r2(joined.length * match.entryFee)} Coins`]].map(([a, b]) => (
          <div key={a} className="bg-[#050c0a] border border-slate-800 rounded-xl py-1.5"><span className="text-[9px] text-slate-400 uppercase block">{a}</span><span className="text-xs font-black font-mono text-slate-100">{b}</span></div>
        ))}
      </div>

      {(match as any).cancelling && <Card tone="bad"><p className="text-xs text-red-300">Refunds are still running / some failed. Press <b>Cancel & Refund</b> again to finish – safe to repeat.</p></Card>}
      {(match as any).settling && <Card tone="warn"><p className="text-xs text-amber-300">Prize payout was interrupted. Open <b>Declare Results</b> and press Declare again – it continues with the saved sheet.</p></Card>}

      {open && (
        <Card>
          <h4 className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5 mb-2"><Key className="w-3.5 h-3.5" /> Room ID & Password</h4>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Room ID"><input className={`${inputCls} font-mono`} value={rid} onChange={(e) => setRid(e.target.value)} placeholder="8829410" /></Field>
            <Field label="Password">
              <div className="relative">
                <input type={showPass ? 'text' : 'password'} className={`${inputCls} font-mono pr-9`} value={rpw} onChange={(e) => setRpw(e.target.value)} placeholder="772" />
                <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500">{showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
              </div>
            </Field>
          </div>
          <div className="mt-2">
            <Field label="YouTube live link (optional)">
              <div className="flex items-center gap-2">
                <input className={`${inputCls} font-mono`} value={live} onChange={(e) => setLive(e.target.value)} placeholder="https://youtube.com/live/..." inputMode="url" autoCapitalize="none" autoCorrect="off" />
                {live.trim() && <a href={live.trim().startsWith('http') ? live.trim() : `https://${live.trim()}`} target="_blank" rel="noopener noreferrer" aria-label="Test link" className="shrink-0 p-2 rounded-lg bg-red-500/15 border border-red-500/40 text-red-400"><Youtube className="w-4 h-4" /></a>}
              </div>
            </Field>
          </div>
          <div className="flex gap-2 mt-2.5">
            <Btn full onClick={release} disabled={busy === 'room' || !rid || !rpw}>{busy === 'room' && <Loader2 className="w-4 h-4 animate-spin" />}{match.roomReleased ? 'Update & re-notify' : 'Release to players'}</Btn>
            {match.roomReleased && <Btn tone="ghost" onClick={() => run('hide', async () => { await adminHideRoom(match); notify('Room hidden from players.'); })}>Hide</Btn>}
          </div>
          <p className="text-[10px] text-slate-500 mt-1.5">Only players who joined can see it (stored in a protected database node + private notification). It is never broadcast to everyone. ⏱ Release it within 20 minutes of the match time – otherwise the match is cancelled automatically and all players are refunded. If you add a YouTube live link, it appears next to the Room ID / Password and opens YouTube when tapped.</p>
        </Card>
      )}

      {open && (
        <div className="grid grid-cols-2 gap-2">
          {match.status === 'upcoming' && <Btn tone="cyan" onClick={start} disabled={busy === 'start'}><Play className="w-4 h-4" /> Start match</Btn>}
          <Btn tone="primary" onClick={() => setSheet(true)} disabled={joined.length === 0}><Trophy className="w-4 h-4" /> Declare results</Btn>
        </div>
      )}

      {match.status === 'results' && (
        <Btn full tone="cyan" onClick={() => setSheet(true)}><Pencil className="w-4 h-4" /> Edit / correct results</Btn>
      )}

      {(open || (match as any).cancelling) && (
        <Card tone="bad">
          <h4 className="text-[11px] font-bold text-red-300 uppercase tracking-wider flex items-center gap-1.5 mb-2"><Ban className="w-3.5 h-3.5" /> Cancel match & refund everyone</h4>
          <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason shown to players (e.g. Not enough players)" />
          <Btn tone="danger" full className="mt-2" onClick={cancel} disabled={busy === 'cancel'}>{busy === 'cancel' && <Loader2 className="w-4 h-4 animate-spin" />}<RotateCcw className="w-4 h-4" /> Cancel & refund all</Btn>
        </Card>
      )}

      <div>
        <h4 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5 mb-2"><Users className="w-3.5 h-3.5" /> Players ({active.length})</h4>
        {players.length === 0 ? <Empty text="No players yet." /> : (
          <div className="space-y-1.5">
            {players.sort((a, b) => a.joinedAt - b.joinedAt).map((p) => (
              <div key={p.uid} className="bg-[#050c0a] border border-slate-800 rounded-xl px-3 py-2 flex items-center gap-2 text-xs">
                <div className="flex-1 min-w-0">
                  <span className="font-bold text-slate-100 block truncate">{(p as any).slots?.length || (p as any).slot ? <span className="text-emerald-300 mr-1.5">[S{((p as any).slots?.length ? (p as any).slots : [(p as any).slot]).join(',')}]</span> : null}{p.inGameName}</span>
                  {(p as any).slotNames && Object.keys((p as any).slotNames).length > 1 && <span className="text-[10px] text-cyan-300 block break-words">{((p as any).slots || []).map((n: number) => `S${n}: ${(p as any).slotNames[`s${n}`] || '-'}`).join(' • ')}</span>}
                  <span className="text-[10px] text-slate-500 block truncate">{p.name}{p.paid ? ` • paid ${[p.paid.deposit && `${p.paid.deposit} Coins deposit`, p.paid.winnings && `${p.paid.winnings} Coins winnings`, p.paid.bonus && `${p.paid.bonus} Coins old bonus`].filter(Boolean).join(' + ')}` : ''}</span>
                </div>
                {p.status === 'settled' ? <Badge color="purple">{p.prize ? `${p.prize} Coins` : 'done'}</Badge>
                  : p.status === 'refunded' ? <Badge color="slate">Refunded</Badge>
                  : p.status === 'joining' ? <Badge color="amber">Unpaid?</Badge>
                  : <Badge color="green">Joined</Badge>}
                {open && (p.status === 'joined' || p.status === 'joining') && (
                  <button onClick={() => removePlayer(p)} disabled={busy === `rm-${p.uid}`} className="text-[10px] font-bold text-red-300 bg-red-500/10 border border-red-500/40 rounded-lg px-2 py-1 shrink-0">Refund</button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {(match.status === 'cancelled' || (match.status === 'upcoming' && match.filledSlots === 0)) && (
        <Btn tone="ghost" full onClick={del}><Trash2 className="w-4 h-4" /> Delete match</Btn>
      )}
      {sheet && <ResultSheet match={match} players={joined} onClose={() => setSheet(false)} onDone={notify} />}
    </Modal>
  );
};

/* ------------------------------- list ------------------------------- */
export const AdminMatches: React.FC<{ allowedGameIds?: string[] }> = ({ allowedGameIds }) => {
  const { matches: allMatches, games } = useApp();
  const matches = allowedGameIds ? allMatches.filter((m) => allowedGameIds.includes(m.gameId)) : allMatches;
  const toast = useToast();
  const [filter, setFilter] = useState<'all' | 'upcoming' | 'ongoing' | 'resulted'>('all');
  const [cat, setCat] = useState<string>('all');
  const [catOpen, setCatOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [q, setQ] = useState('');
  const [form, setForm] = useState<'new' | Match | null>(null);
  const [copyOf, setCopyOf] = useState<Match | null>(null);
  const [autoOpen, setAutoOpen] = useState(false);
  const [manageId, setManageId] = useState<string | null>(null);

  const catGames = allowedGameIds ? games.filter((g) => allowedGameIds.includes(g.id)) : games;
  const catName = cat === 'all' ? 'ALL' : (catGames.find((g) => g.id === cat)?.name || 'ALL');
  const countFor = (id: string) => matches.filter((m) => id === 'all' || m.gameId === id).length;
  const resetFilters = () => { setCat('all'); setFilter('all'); setQ(''); setMenuOpen(false); };

  // matches in the selected category (staff: only their own categories) – what the bulk delete works on
  const scoped = matches.filter((m) => cat === 'all' || m.gameId === cat);
  const restoreHof = async () => {
    setMenuOpen(false);
    if (!await askConfirm('Rebuild Hall of Fame / leaderboard numbers of result matches that were already deleted? (Safe – can be pressed again, nothing is counted twice.)')) return;
    const r = await adminRestoreHallOfFame();
    toast.show(r.ok ? `Restored ${r.restored} deleted match(es) (${r.rows} player records).` : (r.error || 'Could not restore.'), !r.ok);
  };
  const bulkDelete = async (status: 'cancelled' | 'results') => {
    setMenuOpen(false);
    const target = scoped.filter((m) => m.status === status);
    const label = status === 'results' ? 'RESULTED' : 'CANCELLED';
    if (target.length === 0) { toast.show(`No ${label.toLowerCase()} matches to delete.`, true); return; }
    const extra = status === 'results' ? '\nTheir wins / earnings stay saved on the Hall of Fame leaderboard.' : '';
    if (!await askConfirm(`Delete ALL ${target.length} ${label} match(es)${cat === 'all' ? '' : ` of ${catName}`} permanently?${extra}\nUpcoming / ongoing matches are NOT touched.`)) return;
    const r = await adminDeleteMatchesByStatus(target, status);
    toast.show(r.ok ? `${r.deleted} ${label.toLowerCase()} match(es) deleted.` : (r.error || 'Could not delete.'), !r.ok);
  };

  const list = matches.filter((m) => {
    if (cat !== 'all' && m.gameId !== cat) return false;
    if (filter === 'upcoming' && m.status !== 'upcoming') return false;
    if (filter === 'ongoing' && m.status !== 'ongoing') return false;
    if (filter === 'resulted' && m.status !== 'results' && m.status !== 'cancelled') return false;
    return matchesQuery(q, m.title, m.id, m.map, m.matchType, games.find((g) => g.id === m.gameId)?.name);
  });

  return (
    <div className="space-y-3">
      {/* Active category */}
      <div className="relative">
        <div className="flex items-center gap-3 rounded-2xl border border-[#1c2740] bg-[#0d1424] p-3 pl-4 relative overflow-hidden">
          <span className="absolute left-0 top-0 bottom-0 w-1.5 bg-cyan-400" />
          <button type="button" onClick={() => { setCatOpen((o) => !o); setMenuOpen(false); }} className="flex items-center gap-3 flex-1 min-w-0 text-left">
            <span className="w-11 h-11 shrink-0 rounded-xl bg-[#080d1a] border border-[#1c2740] flex items-center justify-center"><Trophy className="w-5 h-5 text-cyan-300" /></span>
            <span className="min-w-0">
              <span className="text-[10px] font-bold tracking-widest text-slate-500 uppercase block">Active category</span>
              <span className="font-heading font-black text-lg text-slate-100 flex items-center gap-1.5 truncate">{catName} <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${catOpen ? 'rotate-180' : ''}`} /></span>
            </span>
          </button>
          <button type="button" aria-label="More" onClick={() => { setMenuOpen((o) => !o); setCatOpen(false); }} className="w-9 h-9 shrink-0 rounded-full bg-[#080d1a] border border-[#1c2740] flex items-center justify-center text-slate-300"><MoreVertical className="w-4 h-4" /></button>
        </div>
        {menuOpen && (
          <div className="absolute right-2 top-[calc(100%+4px)] z-20 w-56 rounded-xl border border-[#1c2740] bg-[#0d1424] shadow-2xl p-1">
            <button type="button" onClick={resetFilters} className="w-full text-left px-3 py-2 text-xs font-bold text-slate-200 rounded-lg hover:bg-[#162036]">Reset all filters</button>
            {!allowedGameIds && <button type="button" onClick={restoreHof} className="w-full text-left px-3 py-2 text-xs font-bold text-emerald-300 rounded-lg hover:bg-[#162036]">Restore Hall of Fame (old deleted results)</button>}
            <button type="button" onClick={() => bulkDelete('cancelled')} className="w-full text-left px-3 py-2 text-xs font-bold text-red-300 rounded-lg hover:bg-[#162036]">Delete all cancelled ({scoped.filter((m) => m.status === 'cancelled').length})</button>
            <button type="button" onClick={() => bulkDelete('results')} className="w-full text-left px-3 py-2 text-xs font-bold text-red-300 rounded-lg hover:bg-[#162036]">Delete all resulted ({scoped.filter((m) => m.status === 'results').length})</button>
          </div>
        )}
        {catOpen && (
          <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-20 rounded-xl border border-[#1c2740] bg-[#0d1424] shadow-2xl p-1 max-h-64 overflow-y-auto">
            {[{ id: 'all', name: 'ALL' }, ...catGames.map((g) => ({ id: g.id, name: g.name }))].map((g) => (
              <button key={g.id} type="button" onClick={() => { setCat(g.id); setCatOpen(false); }} className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-bold rounded-lg ${cat === g.id ? 'bg-cyan-500/10 text-cyan-300' : 'text-slate-200 hover:bg-[#162036]'}`}>
                <span className="truncate">{g.name}</span>
                <span className="flex items-center gap-2 text-[10px] text-slate-500 font-mono shrink-0">{countFor(g.id)}{cat === g.id && <Check className="w-3.5 h-3.5 text-cyan-300" />}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Search + status filters */}
      <div className="rounded-2xl border border-[#1c2740] bg-[#0d1424] p-3 space-y-3">
        <SearchBox value={q} onChange={setQ} placeholder="Search tournaments by name…" />
        <div className="grid grid-cols-4 gap-1.5">
          {(['all', 'upcoming', 'ongoing', 'resulted'] as const).map((k) => (
            <button key={k} onClick={() => setFilter(k)} className={`py-2 text-[10px] font-bold uppercase tracking-wide rounded-xl border ${filter === k ? 'bg-[#00d4f0] border-[#00d4f0] text-slate-950' : 'bg-[#080d1a] border-[#1c2740] text-slate-400'}`}>{k}</button>
          ))}
        </div>
      </div>

      {/* Heading + create */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-heading font-black text-sm text-slate-100 uppercase tracking-wide">Tournaments ({list.length})</h3>
          <p className="text-[11px] text-slate-500 leading-snug">Manage rooms, view players, edit and publish results</p>
        </div>
        <div className="flex gap-1.5 shrink-0">
          <Btn small tone="cyan" onClick={() => setAutoOpen(true)}>⏱ Auto</Btn>
          <Btn small onClick={() => setForm('new')}><Plus className="w-3.5 h-3.5" /> Create Match</Btn>
        </div>
      </div>

      {list.length === 0 ? <Empty text={matches.length === 0 ? 'No matches yet. Create one with “Create Match”.' : 'No matches found for this category / search / filter.'} /> : list.map((m) => (
        <Card key={m.id} className="space-y-2">
          <div className="flex justify-between items-start gap-2">
            <div className="min-w-0">
              <span className="text-[10px] text-slate-500 font-mono">{games.find((g) => g.id === m.gameId)?.name || m.gameId} • {m.map}</span>
              <h4 className="font-heading font-bold text-base text-slate-100 leading-tight">{m.title}</h4>
              <span className="text-[11px] text-emerald-400">{scheduleLabel(m.startAt, m.scheduleTime)}</span>
            </div>
            {statusBadge(m)}
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span><Coin />{m.entryFee} entry</span><span>•</span><span>{m.filledSlots}/{m.totalSlots} joined</span><span>•</span><span><Coin />{m.totalPrize} pool</span>
            {m.roomReleased && <span className="text-emerald-400 font-bold">🔑 room out</span>}
          </div>
          <div className="flex gap-2">
            <Btn small full onClick={() => setManageId(m.id)}><Swords className="w-3.5 h-3.5" /> Manage</Btn>
            {(m.status === 'upcoming' || m.status === 'ongoing') && <Btn small tone="ghost" onClick={() => setForm(m)}><Pencil className="w-3.5 h-3.5" /></Btn>}
            <Btn small tone="ghost" onClick={() => setCopyOf(m)}><Copy className="w-3.5 h-3.5" /></Btn>
            {(m.status === 'results' || m.status === 'cancelled') && (
              <Btn small tone="danger" title="Delete match" onClick={async () => {
                if (!await askConfirm(`Delete "${m.title}" permanently? (${m.status === 'results' ? 'Result' : 'Cancelled'} match)`)) return;
                const r = await adminDeleteMatch(m);
                toast.show(r.ok ? 'Match deleted.' : (r.error || 'Could not delete.'), !r.ok);
              }}><Trash2 className="w-3.5 h-3.5" /></Btn>
            )}
          </div>
        </Card>
      ))}

      {form && <MatchForm match={form === 'new' ? undefined : form} allowed={allowedGameIds} onClose={() => setForm(null)} onDone={toast.show} />}
      {autoOpen && <AutoMatchModal allowed={allowedGameIds} onClose={() => setAutoOpen(false)} onDone={toast.show} />}
      {copyOf && <MatchForm copyOf={copyOf} allowed={allowedGameIds} onClose={() => setCopyOf(null)} onDone={toast.show} />}
      {manageId && <MatchManager matchId={manageId} onClose={() => setManageId(null)} notify={toast.show} />}
      {toast.node}
    </div>
  );
};
