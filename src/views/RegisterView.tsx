import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { CrestLogo } from '../components/CrestLogo';
import { Coin } from '../components/Coin';

export const RegisterView: React.FC = () => {
  const { register, navigateTo } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { pendingReferralCode, referralConfig } = useApp();
  const [inviteCode, setInviteCode] = useState(pendingReferralCode || '');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter your display name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError('');
    const res = await register(name, email, password, inviteCode);
    if (!res.ok) setError(res.error || 'Registration failed. Please try again.');
  };

  return (
    <div className="flex-1 flex flex-col justify-center px-6 py-6 min-h-[calc(100dvh-80px)] select-none">
      {/* Top Fiery Crest Logo matching Page 2 */}
      <div className="flex flex-col items-center justify-center mb-5">
        <CrestLogo size="xl" className="mb-3" />

        <h1 className="font-heading font-bold text-2xl tracking-wide text-center text-[#10e5a5] drop-shadow-[0_0_12px_rgba(16,229,165,0.4)]">
          Welcome to Sahensha e-
          <br />
          Sport
        </h1>
      </div>

      {/* Registration Form */}
      <form onSubmit={handleSubmit} className="w-full space-y-3.5">
        {error && (
          <div className="bg-red-950/60 border border-red-500/50 text-red-300 text-xs px-3 py-2 rounded-xl text-center">
            {error}
          </div>
        )}

        {/* Display Name */}
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-slate-400 tracking-wider uppercase block">
            DISPLAY NAME
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your Display Name"
            className="w-full bg-[#0d1614] border border-slate-800 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-slate-100 placeholder-slate-500 text-sm focus:outline-none transition-colors"
          />
        </div>

        {/* Email Address */}
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-slate-400 tracking-wider uppercase block">
            EMAIL ADDRESS
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Your Email Id"
            className="w-full bg-[#0d1614] border border-slate-800 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-slate-100 placeholder-slate-500 text-sm focus:outline-none transition-colors"
          />
        </div>

        {/* Password */}
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-slate-400 tracking-wider uppercase block">
            PASSWORD
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Min 6 characters"
            className="w-full bg-[#0d1614] border border-slate-800 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-slate-100 placeholder-slate-500 text-sm focus:outline-none transition-colors"
          />
        </div>

        {/* Invite Code (Optional) */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <label className="text-[11px] font-bold text-slate-400 tracking-wider uppercase block">
              INVITE CODE (OPTIONAL)
            </label>
            {referralConfig.enabled && referralConfig.welcomeAmount > 0 && <span className="text-[10px] text-emerald-400 font-semibold">Get <Coin />{referralConfig.welcomeAmount} free</span>}
          </div>
          <input
            type="text"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            placeholder="Friend's code"
            className="w-full bg-[#0d1614] border border-slate-800 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-slate-100 placeholder-slate-500 text-sm uppercase font-mono tracking-wider focus:outline-none transition-colors"
          />
        </div>

        {/* Register Account Button */}
        <div className="pt-2">
          <button
            type="submit"
            className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold py-3 px-4 rounded-xl shadow-[0_0_20px_rgba(16,229,165,0.4)] active:scale-[0.98] transition-all text-sm tracking-wide"
          >
            Register Account
          </button>
        </div>

        {/* Back to Login Button */}
        <div>
          <button
            type="button"
            onClick={() => navigateTo('login')}
            className="w-full bg-[#0a1210] hover:bg-[#0e1916] border border-slate-800 hover:border-slate-700 text-slate-100 font-semibold py-3 px-4 rounded-xl active:scale-[0.98] transition-all text-sm"
          >
            Back to Login
          </button>
        </div>
      </form>
    </div>
  );
};
