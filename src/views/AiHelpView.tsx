import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, Sparkles, User as UserIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TopBar } from '../components/TopBar';
import { SHOW_MONEY } from '../config/features';

export const AiHelpView: React.FC = () => {
  const { chatMessages, sendAiMessage, socialLinks, vipActive } = useApp();
  const supportUrl = socialLinks.filter((l) => l.kind === 'support' && l.active !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0]?.url || 'https://t.me/sahenshaesports05';
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    sendAiMessage(inputText);
    setInputText('');
  };

  const quickQuestions = [
    'How do I earn Spin tickets?',
    'How does Scratch Card work?',
    ...(SHOW_MONEY ? ['What is the minimum withdrawal?'] : []),
    'When are custom room IDs sent?',
  ];

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#060b09] pb-24 select-none">
      <TopBar title="ASK QUERIES TO AI" showBack />

      {/* Screen Title & Subtitle matching Page 19 */}
      <div className="px-5 pt-4 pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-400 flex items-center justify-center text-cyan-400">
              <Bot className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <h1 className="font-heading font-black text-xl text-slate-100 tracking-wide">
                Ask Queries to AI
              </h1>
              <p className="text-xs text-slate-400">Instant answers about the app</p>
            </div>
          </div>
          {vipActive && <a
            href={supportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 text-[11px] font-bold flex items-center gap-1 active:scale-95 transition-all"
          >
            Support
          </a>}
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 px-4 py-3 overflow-y-auto space-y-4 max-w-md mx-auto w-full">
        {chatMessages.map((msg) => {
          const isBot = msg.sender === 'ai';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isBot ? 'items-start' : 'items-end'}`}
            >
              {isBot ? (
                /* Bot Message Card matching Page 19 purple/slate box */
                <div className="max-w-[85%] bg-[#1a1b35] border border-indigo-900/60 rounded-2xl p-4 shadow-lg text-slate-100 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-cyan-400 text-[11px] font-bold">
                    <span>🤖</span>
                    <span className="tracking-wider">AI BOT</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-200 whitespace-pre-line">
                    {msg.text}
                  </p>
                  {msg.links && msg.links.length > 0 && (
                    <div className="flex flex-col gap-1.5 pt-1">
                      {msg.links.map((l, i) => (
                        <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 text-xs font-bold text-center active:scale-95 transition-all">
                          {l.label}
                        </a>
                      ))}
                    </div>
                  )}
                  <span className="text-[9px] text-slate-400 block text-right mt-1 font-mono">
                    {msg.time}
                  </span>
                </div>
              ) : (
                /* User Message */
                <div className="max-w-[80%] bg-[#0e2c24] border border-emerald-500/40 rounded-2xl p-3 shadow-lg text-slate-100 space-y-1">
                  <p className="text-xs leading-relaxed text-slate-100">{msg.text}</p>
                  <span className="text-[9px] text-emerald-400/80 block text-right font-mono">
                    {msg.time}
                  </span>
                </div>
              )}
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Prompts */}
      <div className="px-4 py-1 max-w-md mx-auto w-full">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] no-scrollbar">
          {quickQuestions.map((q, idx) => (
            <button
              key={idx}
              onClick={() => sendAiMessage(q)}
              className="whitespace-nowrap px-3 py-1.5 rounded-full bg-[#091512] border border-emerald-900 text-slate-300 hover:text-emerald-400 hover:border-emerald-500 transition-colors shrink-0"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Input Area matching Page 19 */}
      <div className="px-4 py-2 max-w-md mx-auto w-full">
        <form onSubmit={handleSend} className="flex gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type your message..."
            className="flex-1 bg-[#091512] border border-slate-800 focus:border-emerald-500 rounded-2xl px-4 py-3 text-slate-100 placeholder-slate-500 text-xs focus:outline-none"
          />
          <button
            type="submit"
            className="w-14 bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold rounded-2xl flex items-center justify-center shadow-[0_0_15px_rgba(16,229,165,0.4)] active:scale-95 transition-all"
            aria-label="Send message"
          >
            <Send className="w-5 h-5 text-slate-950 -rotate-45" />
          </button>
        </form>

        {/* Notice matching Page 19 footer */}
        <p className="text-[10px] text-slate-500 text-center mt-2 font-medium">
          ⓘ Chat messages are automatically deleted after 24 hours
        </p>
      </div>
    </div>
  );
};
