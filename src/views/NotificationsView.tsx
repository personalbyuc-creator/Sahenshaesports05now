import React, { useEffect, useState } from 'react';
import { ArrowLeft, Bell, BellOff, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { auth } from '../config/firebase';
import { getPushEnabled, setPushEnabled } from '../services/push';

export const NotificationsView: React.FC = () => {
  const { notifications, goBack, markNotificationsAsRead, clearNotifications } = useApp();

  useEffect(() => {
    markNotificationsAsRead();
  }, []);

  // Phone push ON / OFF. In-app notifications are always delivered – only the phone push is controlled here.
  const uid = auth.currentUser?.uid;
  const [pushOn, setPushOn] = useState(true);
  const [pushBusy, setPushBusy] = useState(false);
  useEffect(() => {
    if (uid) getPushEnabled(uid).then(setPushOn);
  }, [uid]);
  const togglePush = async () => {
    if (!uid || pushBusy) return;
    const next = !pushOn;
    setPushBusy(true);
    setPushOn(next);   // instant feedback
    const ok = await setPushEnabled(uid, next);
    if (!ok) setPushOn(!next);
    setPushBusy(false);
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#060b09] pb-24 select-none">
      {/* Header matching Page 20: Back arrow & NOTIFICATIONS */}
      <header className="relative w-full bg-[#07100d] border-b border-emerald-950/60 px-4 py-3 flex items-center justify-between z-30">
        <div className="flex items-center gap-3">
          <button
            onClick={goBack}
            className="p-1 -ml-1 text-slate-300 hover:text-emerald-400 active:scale-95 transition-all"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-heading font-black text-lg tracking-wider text-slate-100 uppercase">
            SAHENSHA ADDA
          </h1>
        </div>

        {notifications.length > 0 && (
          <button
            onClick={clearNotifications}
            className="text-[11px] text-slate-400 hover:text-red-400 flex items-center gap-1 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        )}
      </header>

      {/* Notification ON / OFF */}
      <div className="px-4 pt-3 max-w-md mx-auto w-full">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-900/60 bg-[#071310] px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            {pushOn ? <Bell className="w-5 h-5 text-emerald-400 shrink-0" /> : <BellOff className="w-5 h-5 text-slate-500 shrink-0" />}
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-100">Notifications {pushOn ? 'ON' : 'OFF'}</div>
              <div className="text-[10.5px] leading-snug text-slate-400">
                {pushOn ? 'Phone notifications aa rahe hain.' : 'Phone notification band. In-app notifications yahan fir bhi aate rahenge.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={pushOn}
            aria-label="Phone notifications on or off"
            disabled={pushBusy || !uid}
            onClick={togglePush}
            className={`relative w-12 h-7 rounded-full shrink-0 transition-colors ${pushOn ? 'bg-emerald-500' : 'bg-slate-700'} disabled:opacity-60`}
          >
            <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${pushOn ? 'translate-x-5' : ''}`} />
          </button>
        </div>
      </div>

      {/* Notice Banner matching Page 20 */}
      <div className="px-5 py-3 text-center">
        <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase">
          ⓘ ONLY LAST 2 DAYS NOTIFICATIONS ARE SHOWN
        </p>
      </div>

      {/* Notifications List matching Page 20 */}
      <div className="flex-1 px-4 space-y-3.5 max-w-md mx-auto w-full">
        {notifications.length === 0 ? (
          <div className="py-20 text-center text-slate-500 text-xs">
            No recent notifications.
          </div>
        ) : (
          notifications.map((item, index) => (
            /* Cards with Neon Lime / Green Border matching Page 20 screenshot */
            <div
              key={item.id ? `${item.id}-${index}` : index}
              className="w-full bg-[#071310] border-2 border-[#84cc16] rounded-2xl p-4 space-y-2 shadow-[0_0_15px_rgba(132,204,22,0.15)]"
            >
              {/* Top row: Bell icon + Title + Timestamp */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#84cc16] fill-[#84cc16]" />
                  <span className="font-heading font-bold text-sm text-slate-100">
                    {item.title}
                  </span>
                </div>
                <span className="text-[10px] text-slate-400 font-mono">
                  {item.time}
                </span>
              </div>

              {/* Message body */}
              <p className="text-xs text-slate-300 leading-relaxed pl-6">
                {item.message}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
