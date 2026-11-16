import React, { useState } from 'react';
import { Gift, Disc, Sparkles, Users, Ticket, ShoppingCart, ExternalLink } from 'lucide-react';
import { HomeBanners } from '../components/HomeBanners';
import { useApp } from '../context/AppContext';
import { safeExternalUrl, siteName } from '../utils/format';
import { Coin } from '../components/Coin';

export const EarnView: React.FC = () => {
  const { products, submitProductOrder, totalBalance, navigateTo } = useApp();
  const [showProductsModal, setShowProductsModal] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);

  // Form states for product ordering
  const [playerUid, setPlayerUid] = useState('');
  const [inGameName, setInGameName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [orderMsg, setOrderMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId) return;

    const res = await submitProductOrder(selectedProductId, {
      playerUid,
      inGameName,
      whatsappNumber,
      deliveryAddress,
      notes,
    });

    if (!res.success) {
      setOrderMsg({ text: res.message, error: true });
    } else {
      setOrderMsg({ text: res.message, error: false });
      setTimeout(() => {
        setSelectedProductId(null);
        setShowProductsModal(false);
        setOrderMsg(null);
      }, 2000);
    }
  };

  return (
    <div className="flex-1 flex flex-col px-4 pt-4 pb-28 space-y-4 select-none">
      <HomeBanners section="earn" className="" />
      {/* Top Banner matching Page 8: Gift box + Earn Rewards */}
      <div className="flex flex-col items-center justify-center text-center py-2">
        <div className="w-14 h-14 rounded-2xl bg-cyan-500/10 flex items-center justify-center mb-2">
          <Gift className="w-10 h-10 text-[#00e5ff]" />
        </div>
        <h1 className="font-heading font-bold text-2xl text-slate-100 uppercase tracking-wide">
          Earn Rewards
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Complete tasks and earn extra cash!
        </p>
      </div>

      {/* 5 Big Gradient Action Cards matching Page 8, 9, 10 */}
      <div className="space-y-3.5">
        {/* Card 1: Spin to Win (Pink / Magenta gradient) */}
        <button
          onClick={() => navigateTo('spin_to_win')}
          className="w-full h-36 rounded-3xl bg-gradient-to-r from-[#e11d48] via-[#db2777] to-[#ec4899] p-5 flex flex-col items-center justify-center text-center shadow-[0_8px_25px_rgba(219,39,119,0.35)] hover:brightness-105 active:scale-[0.98] transition-all group relative overflow-hidden"
        >
          <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center mb-2 shadow-inner group-hover:rotate-45 transition-transform duration-300">
            <Disc className="w-7 h-7 text-white" />
          </div>
          <h2 className="font-heading font-black text-xl text-white tracking-wide">
            Spin to Win
          </h2>
          <p className="text-xs text-pink-100 font-medium mt-0.5">
            Spin the wheel and win free coins!
          </p>
        </button>

        {/* Card 2: Scratch Card (Amber / Orange gradient) */}
        <button
          onClick={() => navigateTo('scratch_card')}
          className="w-full h-36 rounded-3xl bg-gradient-to-r from-[#ea580c] via-[#f97316] to-[#fb923c] p-5 flex flex-col items-center justify-center text-center shadow-[0_8px_25px_rgba(249,115,22,0.35)] hover:brightness-105 active:scale-[0.98] transition-all group relative overflow-hidden"
        >
          <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center mb-2 shadow-inner group-hover:scale-110 transition-transform">
            <Sparkles className="w-7 h-7 text-white" />
          </div>
          <h2 className="font-heading font-black text-xl text-white tracking-wide">
            Scratch Card
          </h2>
          <p className="text-xs text-orange-100 font-medium mt-0.5">
            Scratch & win coins, XP or a free spin!
          </p>
        </button>

        {/* Card 3: Refer and Earn (Emerald / Teal gradient) */}
        <button
          onClick={() => navigateTo('refer_earn')}
          className="w-full h-36 rounded-3xl bg-gradient-to-r from-[#059669] via-[#10b981] to-[#34d399] p-5 flex flex-col items-center justify-center text-center shadow-[0_8px_25px_rgba(16,185,129,0.35)] hover:brightness-105 active:scale-[0.98] transition-all group relative overflow-hidden"
        >
          <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center mb-2 shadow-inner group-hover:scale-110 transition-transform">
            <Users className="w-7 h-7 text-white" />
          </div>
          <h2 className="font-heading font-black text-xl text-white tracking-wide">
            Refer and Earn
          </h2>
          <p className="text-xs text-emerald-100 font-medium mt-0.5">
            Invite your friends to the app and Earn Huge!
          </p>
        </button>

        {/* Card 4: Lucky Draw (Yellow / Gold gradient) */}
        <button
          onClick={() => navigateTo('lucky_draw')}
          className="w-full h-36 rounded-3xl bg-gradient-to-r from-[#d97706] via-[#f59e0b] to-[#fbbf24] p-5 flex flex-col items-center justify-center text-center shadow-[0_8px_25px_rgba(245,158,11,0.35)] hover:brightness-105 active:scale-[0.98] transition-all group relative overflow-hidden"
        >
          <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center mb-2 shadow-inner group-hover:scale-110 transition-transform">
            <Ticket className="w-7 h-7 text-white" />
          </div>
          <h2 className="font-heading font-black text-xl text-white tracking-wide">
            Lucky Draw
          </h2>
          <p className="text-xs text-amber-100 font-medium mt-0.5">
            Buy lottery ticket and try your luck!
          </p>
        </button>

        {/* Card 5: Buy Products (Purple / Indigo gradient) */}
        <button
          onClick={() => setShowProductsModal(true)}
          className="w-full h-36 rounded-3xl bg-gradient-to-r from-[#7c3aed] via-[#8b5cf6] to-[#a855f7] p-5 flex flex-col items-center justify-center text-center shadow-[0_8px_25px_rgba(139,92,246,0.35)] hover:brightness-105 active:scale-[0.98] transition-all group relative overflow-hidden"
        >
          <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center mb-2 shadow-inner group-hover:scale-110 transition-transform">
            <ShoppingCart className="w-7 h-7 text-white" />
          </div>
          <h2 className="font-heading font-black text-xl text-white tracking-wide">
            Buy Products
          </h2>
          <p className="text-xs text-purple-100 font-medium mt-0.5">
            Get amazing products here in low cost
          </p>
        </button>
      </div>

      {/* Buy Products Modal */}
      {showProductsModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-purple-500/50 rounded-2xl p-5 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-purple-400" />
                <h3 className="font-heading font-bold text-lg text-slate-100 uppercase">
                  Esports Store
                </h3>
              </div>
              <button
                onClick={() => {
                  setShowProductsModal(false);
                  setSelectedProductId(null);
                }}
                className="text-slate-400 hover:text-slate-100 text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            {/* If a product is selected, show Custom Order Form Modal ("13- jab products buy karne ke liye user tap kare form khule woh form jo mai set kiya rahunga woh khule") */}
            {selectedProduct ? (
              <form onSubmit={handleOrderSubmit} className="space-y-3 flex-1 overflow-y-auto pr-1 text-xs">
                <div className="bg-[#050c0a] border border-purple-500/30 p-3 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-purple-400 block">Selected Product</span>
                    <h4 className="font-bold text-slate-100">{selectedProduct.title}</h4>
                  </div>
                  <span className="font-cyber font-bold text-emerald-400 text-sm"><Coin />{selectedProduct.price}</span>
                </div>

                {orderMsg && (
                  <div
                    className={`text-xs p-2.5 rounded-xl border text-center ${
                      orderMsg.error
                        ? 'bg-red-950/60 border-red-500/50 text-red-300'
                        : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                    }`}
                  >
                    {orderMsg.text}
                  </div>
                )}

                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">
                    FREE FIRE PLAYER UID <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={playerUid}
                    onChange={(e) => setPlayerUid(e.target.value)}
                    placeholder="Enter 9-10 digit FF UID"
                    className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">
                    IN-GAME NAME (IGN) <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={inGameName}
                    onChange={(e) => setInGameName(e.target.value)}
                    placeholder="Exact In-Game Name"
                    className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">
                    WHATSAPP NUMBER <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="+91 80812 XXXXX"
                    className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">
                    DELIVERY ADDRESS / DETAILS <span className="text-red-400">*</span>
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="For physical items: Full Shipping Address. For digital items: Direct UID credit."
                    className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">
                    CUSTOM NOTES / SPECIFICATIONS (OPTIONAL)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Jersey Size (S/M/L/XL), Name to print on back, etc."
                    className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100"
                  />
                </div>

                <div className="pt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedProductId(null)}
                    className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-2.5 rounded-xl text-xs uppercase"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="flex-1 bg-purple-600 hover:bg-purple-500 text-white font-bold py-2.5 rounded-xl text-xs uppercase shadow-md active:scale-95 transition-all"
                  >
                    Confirm & Pay <Coin />{selectedProduct.price}
                  </button>
                </div>
              </form>
            ) : (
              /* Product Listing */
              <div className="flex-1 overflow-y-auto space-y-3 pr-1 text-xs">
                {products.map((item, index) => (
                  <div key={item.id ? `${item.id}-${index}` : index} className="bg-[#050c0a] border border-slate-800 rounded-xl p-3 flex justify-between items-center">
                    <div>
                      <div className="flex items-center gap-1.5">
                        {safeExternalUrl(item.imageUrl) ? (
                          <img src={safeExternalUrl(item.imageUrl) as string} alt="" referrerPolicy="no-referrer" className="w-10 h-10 rounded-lg object-cover bg-slate-900 shrink-0" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                        ) : (
                          <span className="text-base">{item.thumbnail}</span>
                        )}
                        <h4 className="font-bold text-slate-100">{item.title}</h4>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1 line-clamp-2">{item.description}</p>
                      <div className="flex items-center gap-2 mt-1.5">
                        <span className="font-bold text-emerald-400 text-sm font-mono"><Coin />{item.price}</span>
                        {item.originalPrice && (
                          <span className="text-[10px] text-slate-500 line-through font-mono"><Coin />{item.originalPrice}</span>
                        )}
                        {item.tag && (
                          <span className="text-[9px] bg-purple-950/80 text-purple-300 border border-purple-500/40 px-1.5 py-0.5 rounded font-bold">
                            {item.tag}
                          </span>
                        )}
                      </div>
                    </div>
                    {safeExternalUrl(item.linkUrl) ? (
                      <button
                        onClick={() => window.open(safeExternalUrl(item.linkUrl) as string, '_blank', 'noopener,noreferrer')}
                        className="bg-orange-500 hover:bg-orange-400 text-white font-bold px-3 py-2 rounded-xl text-xs shrink-0 active:scale-95 transition-all shadow-md ml-2 flex flex-col items-center leading-tight"
                      >
                        <span className="flex items-center gap-1">Buy on {siteName(item.linkUrl)} <ExternalLink className="w-3 h-3" /></span>
                      </button>
                    ) : (
                      <button
                        onClick={() => setSelectedProductId(item.id)}
                        className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-3 py-2 rounded-xl text-xs shrink-0 active:scale-95 transition-all shadow-md ml-2"
                      >
                        Buy Now
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {!selectedProduct && (
              <button
                onClick={() => setShowProductsModal(false)}
                className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold py-2.5 rounded-xl text-xs uppercase"
              >
                Close Store
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
