import React, { useState } from 'react';
import { Search, UserPlus, ShieldCheck, Activity, Sparkles, KeyRound, Power, Pencil, Loader2, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useDbList } from '../../hooks/useDb';
import { adminCreateStaff, adminUpdateStaff, adminStaffPasswordReset, adminDeleteStaff, generatePassword, PERM_LIST, StaffDoc, GameDoc } from '../../services/admin';
import { Card, Badge, Btn, Field, inputCls, Empty, Modal, useToast, SearchBox, matchesQuery, askConfirm } from './ui';

interface AuditRow { id: string; action: string; detail: string; actorName: string; role: string; time: string; createdAt: number }

export const AdminStaff: React.FC = () => {
  const { games } = useApp();
  const { list: staff } = useDbList<StaffDoc>('staff');
  const { list: logs } = useDbList<AuditRow>('auditLogs', 150);
  const toast = useToast();
  const [sub, setSub] = useState<'accounts' | 'logs'>('accounts');
  const [q, setQ] = useState('');
  const [lq, setLq] = useState('');
  const [form, setForm] = useState<null | { mode: 'new' | 'edit'; s?: StaffDoc }>(null);
  const [f, setF] = useState({ name: '', username: '', email: '', password: generatePassword(), cats: [] as string[], perms: {} as Record<string, boolean> });
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);

  const gamesList: any[] = games;
  const exists = (id: string) => gamesList.some((g: any) => g.id === id);
  const nameOf = (id: string) => gamesList.find((g: any) => g.id === id)?.name || id;
  const shown = staff.filter((s) => `${s.name} ${s.email} ${s.username}`.toLowerCase().includes(q.toLowerCase()));
  const sortedLogs = [...logs].sort((a, b) => b.createdAt - a.createdAt).filter((l) => matchesQuery(lq, l.action, l.detail, l.actorName, l.role, l.time));

  const openNew = () => {
    setF({ name: '', username: '', email: '', password: generatePassword(), cats: [], perms: { matches: true } });
    setForm({ mode: 'new' });
  };
  const openEdit = (s: StaffDoc) => {
    setF({ name: s.name, username: s.username, email: s.email, password: '', cats: Object.keys(s.cats || {}).filter(exists), perms: s.perms || { matches: true } });
    setForm({ mode: 'edit', s });
  };
  const toggleCat = (id: string) => setF((p) => ({ ...p, cats: p.cats.includes(id) ? p.cats.filter((c) => c !== id) : [...p.cats, id] }));

  const submit = async () => {
    setBusy(true);
    if (form?.mode === 'new') {
      const r = await adminCreateStaff({ name: f.name, username: f.username, email: f.email, password: f.password, categories: f.cats, perms: f.perms });
      setBusy(false);
      if (!r.ok) return toast.show(r.error || 'Failed', true);
      setCreated({ email: f.email.trim().toLowerCase(), password: f.password });
      setForm(null);
    } else if (form?.s) {
      const r = await adminUpdateStaff(form.s, { name: f.name, username: f.username, categories: f.perms.matches ? f.cats : [], perms: f.perms });
      setBusy(false);
      if (!r.ok) return toast.show(r.error || 'Failed', true);
      toast.show('Staff updated.');
      setForm(null);
    }
  };

  const active = staff.filter((s) => s.active).length;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-[#0d1424] border border-cyan-500/30 rounded-2xl p-3 text-center"><span className="text-[9px] text-slate-400 font-bold tracking-[0.15em] uppercase block">Total staff</span><span className="text-3xl font-black text-cyan-400 font-mono">{staff.length}</span></div>
        <div className="bg-[#0d1424] border border-emerald-500/30 rounded-2xl p-3 text-center"><span className="text-[9px] text-slate-400 font-bold tracking-[0.15em] uppercase block">Active</span><span className="text-3xl font-black text-emerald-400 font-mono">{active}</span></div>
        <div className="bg-[#0d1424] border border-[#1c2740] rounded-2xl p-3 text-center"><span className="text-[9px] text-slate-400 font-bold tracking-[0.15em] uppercase block">Logs</span><span className="text-3xl font-black text-amber-400 font-mono">{logs.length}</span></div>
      </div>

      <div className="flex bg-[#0d1424] border border-[#1c2740] rounded-2xl p-1">
        <button onClick={() => setSub('accounts')} className={`flex-1 py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 ${sub === 'accounts' ? 'bg-[#00d4f0] text-slate-950' : 'text-slate-400'}`}><ShieldCheck className="w-4 h-4" /> Staff accounts ({staff.length})</button>
        <button onClick={() => setSub('logs')} className={`flex-1 py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 ${sub === 'logs' ? 'bg-[#00d4f0] text-slate-950' : 'text-slate-400'}`}><Activity className="w-4 h-4" /> Audit logs ({logs.length})</button>
      </div>

      {sub === 'accounts' && (
        <>
          <div className="flex gap-2">
            <div className="relative flex-1"><Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" /><input className={`${inputCls} pl-9`} placeholder="Search staff…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <button onClick={openNew} className="bg-gradient-to-r from-[#00b4f0] to-[#0a6cff] text-white font-bold text-[11px] uppercase px-3 rounded-2xl flex items-center gap-1.5 shrink-0 active:scale-95"><UserPlus className="w-4 h-4" /> Add staff</button>
          </div>
          {shown.length === 0 ? (
            <Card className="text-center py-8 space-y-3">
              <ShieldCheck className="w-12 h-12 text-slate-600 mx-auto" />
              <h4 className="font-heading font-bold text-slate-100 uppercase">No staff members found</h4>
              <p className="text-xs text-slate-400">Tap “Add staff” to create staff accounts with assigned category permissions.</p>
              <Btn onClick={openNew}>Create staff account</Btn>
            </Card>
          ) : shown.map((s) => (
            <Card key={s.uid} className="space-y-2.5">
              <div className="flex justify-between items-start gap-2">
                <div className="min-w-0"><h4 className="font-bold text-sm text-slate-100 truncate">{s.name}</h4><span className="text-[11px] text-slate-400 block truncate">{s.email} • @{s.username}</span></div>
                <Badge color={s.active ? 'green' : 'red'}>{s.active ? 'Active' : 'Disabled'}</Badge>
              </div>
              <div className="flex flex-wrap gap-1.5">{Object.keys(s.perms || { matches: true }).map((k) => <Badge key={k} color="purple">{PERM_LIST.find((p) => p.key === k)?.label || k}</Badge>)}</div>
              <div className="flex flex-wrap gap-1.5">{Object.keys(s.cats || {}).filter(exists).map((c) => <Badge key={c} color="cyan">{nameOf(c)}</Badge>)}
                {(s.perms ? s.perms.matches : true) && Object.keys(s.cats || {}).filter(exists).length === 0 && <Badge color="red">No category</Badge>}</div>
              <div className="grid grid-cols-3 gap-2">
                <Btn small tone="ghost" onClick={() => openEdit(s)}><Pencil className="w-3.5 h-3.5" /> Edit</Btn>
                <Btn small tone={s.active ? 'danger' : 'primary'} onClick={async () => { const r = await adminUpdateStaff(s, { active: !s.active }); toast.show(r.ok ? (s.active ? 'Staff disabled – cannot login.' : 'Staff enabled.') : r.error || 'Failed', !r.ok); }}><Power className="w-3.5 h-3.5" /> {s.active ? 'Disable' : 'Enable'}</Btn>
                <Btn small tone="amber" onClick={async () => { const r = await adminStaffPasswordReset(s.email); toast.show(r.ok ? `Reset link sent to ${s.email}` : r.error || 'Failed', !r.ok); }}><KeyRound className="w-3.5 h-3.5" /> Reset</Btn>
                <Btn small tone="danger" full className="col-span-3" onClick={async () => { if (!await askConfirm(`Remove ${s.name} from staff? All staff permissions are deleted permanently. Their login account stays (they become a normal player).`)) return; const r = await adminDeleteStaff(s); toast.show(r.ok ? 'Staff removed.' : r.error || 'Failed', !r.ok); }}><Trash2 className="w-3.5 h-3.5" /> Delete staff</Btn>
              </div>
            </Card>
          ))}
        </>
      )}

      {sub === 'logs' && <SearchBox value={lq} onChange={setLq} placeholder="Search logs – staff name, action, match, user…" />}
      {sub === 'logs' && (sortedLogs.length === 0 ? <Empty text={lq ? 'No log matches your search.' : 'No activity yet. Every match, refund, deposit and staff action will appear here.'} /> : sortedLogs.map((l) => (
        <div key={l.id} className="bg-[#0d1424] border border-[#1c2740] rounded-xl px-3 py-2">
          <div className="flex justify-between gap-2 text-[10px]"><span className="font-mono font-bold text-cyan-400 uppercase">{l.action}</span><span className="text-slate-500">{l.time}</span></div>
          <p className="text-xs text-slate-200 mt-0.5">{l.detail}</p>
          <span className="text-[10px] text-slate-500">by {l.actorName} ({l.role})</span>
        </div>
      )))}

      {form && (
        <Modal title={form.mode === 'new' ? 'Add new staff member' : `Edit • ${form.s?.name}`} onClose={() => setForm(null)} wide>
          <Field label="Staff full name *"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Rahul Sharma" /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Username *"><input className={inputCls} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} placeholder="staff_rahul" /></Field>
            <Field label="Email *"><input type="email" disabled={form.mode === 'edit'} className={inputCls} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="staff@email.com" /></Field>
          </div>
          {form.mode === 'new' && (
            <div className="bg-[#080d1a] border border-[#1c2740] rounded-2xl p-3 space-y-2">
              <div className="flex items-center justify-between"><span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider">Password (custom or generate)</span>
                <button type="button" onClick={() => setF({ ...f, password: generatePassword() })} className="text-[11px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/50 rounded-xl px-2.5 py-1 flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> Auto generate</button></div>
              <input className={`${inputCls} font-mono`} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
            </div>
          )}
          <div className="bg-[#080d1a] border border-[#1c2740] rounded-2xl p-3 space-y-2">
            <span className="text-[11px] font-bold text-amber-300 uppercase tracking-wider block">What can this staff open? *</span>
            <div className="grid grid-cols-2 gap-2">
              {PERM_LIST.map((p) => { const on = !!f.perms[p.key]; return (
                <button type="button" key={p.key} onClick={() => setF({ ...f, perms: { ...f.perms, [p.key]: !on } })} className={`flex items-start gap-2 px-2.5 py-2 rounded-xl border text-left ${on ? 'bg-cyan-950/50 border-cyan-400' : 'bg-[#0d1424] border-[#1c2740]'}`}>
                  <span className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 text-[10px] ${on ? 'bg-cyan-400 border-cyan-400 text-slate-950' : 'border-slate-600'}`}>{on && '✓'}</span>
                  <span className="min-w-0"><span className={`text-[11px] font-bold uppercase block ${on ? 'text-slate-100' : 'text-slate-400'}`}>{p.label}</span><span className="text-[9px] text-slate-500 block leading-tight">{p.hint}</span></span>
                </button>); })}
            </div>
            <p className="text-[10px] text-slate-500">Staff Management, Settings and Auto-cleanup always stay admin-only.</p>
          </div>
          {f.perms.matches && (
          <div className="bg-[#080d1a] border border-[#1c2740] rounded-2xl p-3 space-y-2">
            <div className="flex justify-between text-[11px] font-bold"><span className="text-cyan-300 uppercase tracking-wider">Match categories *</span>
              <span><button type="button" className="text-cyan-300" onClick={() => setF({ ...f, cats: gamesList.map((g: any) => g.id) })}>Select all</button> <span className="text-slate-600">|</span> <button type="button" className="text-slate-400" onClick={() => setF({ ...f, cats: [] })}>Clear</button></span></div>
            <p className="text-[11px] text-slate-400">Staff can ONLY see, create, edit and manage matches / room IDs / results of the categories ticked here.</p>
            {gamesList.length === 0 && <p className="text-[11px] text-amber-300">No categories yet – create them in the Categories tab first.</p>}
            <div className="grid grid-cols-2 gap-2 max-h-52 overflow-y-auto">
              {gamesList.map((g: any) => { const on = f.cats.includes(g.id); return (
                <button type="button" key={g.id} onClick={() => toggleCat(g.id)} className={`flex items-center gap-2 px-2.5 py-2.5 rounded-xl border text-left text-[11px] font-bold uppercase ${on ? 'bg-cyan-950/50 border-cyan-400 text-slate-100' : 'bg-[#0d1424] border-[#1c2740] text-slate-400'}`}>
                  <span className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${on ? 'bg-cyan-400 border-cyan-400 text-slate-950' : 'border-slate-600'}`}>{on && '✓'}</span><span className="truncate">{g.name}</span></button>); })}
            </div>
          </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Btn tone="ghost" onClick={() => setForm(null)}>Cancel</Btn>
            <Btn disabled={busy} onClick={submit}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}{form.mode === 'new' ? 'Create staff account' : 'Save'}</Btn>
          </div>
        </Modal>
      )}

      {created && (
        <Modal title="Staff account created ✅" onClose={() => setCreated(null)}>
          <p className="text-xs text-slate-300">Share these login details with your staff. The password is shown only now.</p>
          <div className="bg-[#080d1a] border border-cyan-500/40 rounded-xl p-3 font-mono text-sm space-y-1"><div className="text-slate-400 text-[10px] uppercase">Email</div><div className="text-slate-100 break-all">{created.email}</div><div className="text-slate-400 text-[10px] uppercase pt-1">Password</div><div className="text-amber-300 break-all">{created.password}</div></div>
          <Btn full onClick={() => { navigator.clipboard.writeText(`Email: ${created.email}\nPassword: ${created.password}`).catch(() => {}); toast.show('Copied.'); }}>Copy details</Btn>
        </Modal>
      )}
      {toast.node}
    </div>
  );
};
