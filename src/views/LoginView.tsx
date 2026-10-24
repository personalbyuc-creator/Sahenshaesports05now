import React, { useState } from 'react';
import { Mail, Lock, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CrestLogo } from '../components/CrestLogo';

export const LoginView: React.FC = () => {
  const { login, navigateTo, resetPassword, banNotice } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim() || !password.trim()) {
      setError('Please enter both email and password.');
      return;
    }
    setBusy(true);
    const res = await login(email, password);
    setBusy(false);
    if (!res.ok) setError(res.error || 'Login failed. Please check your credentials.');
  };

  const handleForgot = async () => {
    setError('');
    const res = await resetPassword(email);
    if (res.ok) setInfo(res.info || '');
    else setError(res.error || '');
  };

  return (
    <div className="flex-1 flex flex-col justify-center px-6 py-8 min-h-screen select-none relative overflow-hidden">
      <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />

      <div className="flex flex-col items-center justify-center mb-8 relative">
        <CrestLogo variant="minimal" size="lg" className="mb-5" />
        <h1 className="font-heading font-bold text-3xl tracking-wide text-center text-[#10e5a5] drop-shadow-[0_0_14px_rgba(16,229,165,0.45)] leading-tight">
          Sahensha e-Sport
        </h1>
        <p className="text-xs text-slate-400 mt-1.5 tracking-widest uppercase">Play • Compete • Win</p>
      </div>

      <form onSubmit={handleSubmit} className="w-full space-y-4 relative">
        {banNotice && !error && (
          <div className="bg-red-950/60 border border-red-500/50 text-red-300 text-xs px-3 py-2 rounded-xl text-center whitespace-pre-line">{banNotice}</div>
        )}
        {error && (
          <div className="bg-red-950/60 border border-red-500/50 text-red-300 text-xs px-3 py-2 rounded-xl text-center whitespace-pre-line">{error}</div>
        )}
        {info && (
          <div className="bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 text-xs px-3 py-2 rounded-xl text-center">{info}</div>
        )}

        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-slate-400 tracking-wider uppercase block">Email address</label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@email.com"
              className="w-full bg-[#0d1614] border border-slate-800 focus:border-emerald-500 rounded-xl pl-10 pr-4 py-3 text-slate-100 placeholder-slate-600 text-sm focus:outline-none transition-colors"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-slate-400 tracking-wider uppercase block">Password</label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-[#0d1614] border border-slate-800 focus:border-emerald-500 rounded-xl pl-10 pr-11 py-3 text-slate-100 placeholder-slate-600 text-sm focus:outline-none transition-colors"
            />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300" aria-label="Show password">
              {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <button type="button" onClick={handleForgot} className="text-[11px] text-emerald-400 hover:text-emerald-300 font-semibold float-right">
            Forgot password?
          </button>
        </div>

        <div className="pt-4 clear-both">
          <button
            type="submit"
            disabled={busy}
            className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] disabled:opacity-60 text-slate-950 font-bold py-3.5 px-4 rounded-xl shadow-[0_0_20px_rgba(16,229,165,0.4)] active:scale-[0.98] transition-all text-sm tracking-wide flex items-center justify-center gap-2"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{busy ? 'Signing in…' : 'Secure Login'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigateTo('register')}
          className="w-full bg-[#0a1210] hover:bg-[#0e1916] border border-slate-800 hover:border-slate-700 text-slate-100 font-semibold py-3.5 px-4 rounded-xl active:scale-[0.98] transition-all text-sm"
        >
          Create New Account
        </button>
      </form>
    </div>
  );
};
