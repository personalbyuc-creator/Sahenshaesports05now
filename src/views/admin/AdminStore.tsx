import React, { useMemo, useState } from 'react';
import { Plus, Package, Trash2 } from 'lucide-react';
import { useApp, DEFAULT_PRODUCTS } from '../../context/AppContext';
import { useDbValue } from '../../hooks/useDb';
import { ProductOrder, ProductItem } from '../../types';
import { adminSetOrderStatus, adminSaveProduct, adminDeleteProduct } from '../../services/payments';
import { makeId, safeExternalUrl, siteName } from '../../utils/format';
import { Card, Badge, Btn, Field, inputCls, Empty, Modal, useToast, askConfirm, askPrompt, SearchBox, matchesQuery } from './ui';
import { NumInput } from '../../components/NumInput';
import { ImageInput } from '../../components/ImageInput';
import { Coin } from '../../components/Coin';

export const AdminStore: React.FC = () => {
  const { products } = useApp();
  const { data } = useDbValue<Record<string, Record<string, ProductOrder>>>('storeOrders');
  const toast = useToast();
  const [sub, setSub] = useState<'orders' | 'products'>('orders');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<ProductItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const { data: dbProductsRaw } = useDbValue<Record<string, ProductItem>>('products');
  const dbHasProducts = !!dbProductsRaw && Object.keys(dbProductsRaw).length > 0;

  const orders = useMemo(
    () => Object.values(data || {}).flatMap((o) => Object.values(o || {})).filter((o: any) => o.status !== 'creating').sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)),
    [data]
  );

  const setStatus = async (o: ProductOrder, s: ProductOrder['status']) => {
    if (s === 'CANCELLED' && !await askConfirm(`Cancel and refund ${o.productPrice} Coins to ${o.userName}?`)) return;
    setBusy(o.id);
    const r = await adminSetOrderStatus(o, s);
    setBusy(null);
    r.ok ? toast.show(`Order ${s.toLowerCase()}.`) : toast.show(r.error || 'Error', true);
  };

  const save = async (p: ProductItem) => {
    if ((p.linkUrl || '').trim() && !safeExternalUrl(p.linkUrl)) return toast.show('Redirect link must be a valid website address (https://…).', true);
    const r = await adminSaveProduct(p);
    r.ok ? (toast.show('Product saved.'), setEdit(null)) : toast.show(r.error || 'Error', true);
  };

  const removeProduct = async (p: ProductItem) => {
    if (!await askConfirm(`Delete "${p.title}" permanently? Players will no longer see it in the store.`)) return;
    setBusy(p.id);
    // If the store is still showing the built-in defaults, save the others first so only this one disappears.
    if (!dbHasProducts) for (const d of DEFAULT_PRODUCTS) if (d.id !== p.id) await adminSaveProduct(d);
    const r = await adminDeleteProduct(p.id);
    setBusy(null);
    r.ok ? toast.show('Product deleted.') : toast.show(r.error || 'Error', true);
  };

  const loadDefaults = async () => {
    for (const p of DEFAULT_PRODUCTS) await adminSaveProduct(p);
    toast.show('Default products saved to the database – you can now edit them.');
  };

  const shownOrders = orders.filter((o: any) => matchesQuery(q, o.id, o.productTitle, o.userName, o.playerUid, o.inGameName, o.whatsappNumber, o.status, o.productPrice));
  const shownProducts = products.filter((p) => matchesQuery(q, p.title, p.category, p.id, p.price));

  return (
    <div className="space-y-3">
      <div className="flex bg-[#0a1411] border border-slate-800 rounded-xl p-0.5">
        {(['orders', 'products'] as const).map((k) => (
          <button key={k} onClick={() => { setSub(k); setQ(''); }} className={`flex-1 py-2 text-[11px] font-bold rounded-lg capitalize ${sub === k ? 'bg-[#10e5a5] text-slate-950' : 'text-slate-400'}`}>{k}</button>
        ))}
      </div>

      <SearchBox value={q} onChange={setQ} placeholder={sub === 'orders' ? 'Search order, player, UID, WhatsApp…' : 'Search products…'} />

      {sub === 'orders' && (shownOrders.length === 0 ? <Empty text={orders.length === 0 ? 'No store orders yet.' : 'No order matches your search.'} /> : shownOrders.map((o) => (
        <Card key={o.id} className="space-y-2" tone={o.status === 'PROCESSING' ? 'warn' : 'default'}>
          <div className="flex justify-between items-start gap-2">
            <div className="min-w-0"><span className="text-[10px] font-mono text-cyan-400">{o.id} • {o.createdAt}</span><h4 className="font-bold text-sm text-slate-100">{o.productTitle}</h4><span className="text-xs font-mono font-bold text-emerald-400"><Coin />{o.productPrice}</span></div>
            <Badge color={o.status === 'COMPLETED' ? 'green' : o.status === 'CANCELLED' ? 'red' : 'amber'}>{o.status}</Badge>
          </div>
          <div className="bg-[#050c0a] border border-slate-800 rounded-xl p-2.5 text-[11px] space-y-0.5">
            <p><span className="text-slate-400">Player:</span> <b className="text-slate-200">{o.userName}</b></p>
            <p><span className="text-slate-400">UID:</span> <b className="font-mono text-yellow-400">{o.playerUid}</b> • <span className="text-slate-400">IGN:</span> <b>{o.inGameName}</b></p>
            <p><span className="text-slate-400">WhatsApp:</span> <b className="text-emerald-400">{o.whatsappNumber}</b></p>
            {o.deliveryAddress && <p><span className="text-slate-400">Address:</span> {o.deliveryAddress}</p>}
            {o.notes && <p className="text-slate-400 italic">“{o.notes}”</p>}
          </div>
          {(o.status === 'PROCESSING' || o.status === 'PENDING') && (
            <div className="grid grid-cols-2 gap-2">
              <Btn small disabled={busy === o.id} onClick={() => setStatus(o, 'COMPLETED')}>Mark delivered</Btn>
              <Btn small tone="danger" disabled={busy === o.id} onClick={() => setStatus(o, 'CANCELLED')}>Cancel & refund</Btn>
            </div>
          )}
          {o.status === 'CANCELLED' && o.refunded && <p className="text-[10px] text-emerald-400">✔ Refunded to the wallet(s) used.</p>}
        </Card>
      )))}

      {sub === 'products' && (
        <>
          <div className="flex gap-2">
            <Btn small full onClick={() => setEdit({ id: makeId('prod'), title: '', category: 'diamonds', price: 0, thumbnail: '💎', description: '', inStock: true })}><Plus className="w-3.5 h-3.5" /> Add product</Btn>
            <Btn small tone="ghost" onClick={loadDefaults}><Package className="w-3.5 h-3.5" /> Load defaults</Btn>
          </div>
          {shownProducts.map((p) => (
            <Card key={p.id} className="flex items-center gap-3">
              {p.imageUrl ? <img src={p.imageUrl} alt="" referrerPolicy="no-referrer" className="w-12 h-12 rounded-lg object-cover bg-slate-900 shrink-0" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} /> : <span className="text-2xl">{p.thumbnail}</span>}
              <div className="flex-1 min-w-0"><h4 className="text-sm font-bold text-slate-100 truncate">{p.title}</h4><span className="text-xs font-mono text-emerald-400"><Coin />{p.price}</span> {!p.inStock && <Badge color="red">Out of stock</Badge>} {p.linkUrl && <Badge color="amber">🔗 {siteName(p.linkUrl) || 'Link'}</Badge>}</div>
              <Btn small tone="ghost" onClick={() => setEdit(p)}>Edit</Btn>
              <Btn small tone="danger" disabled={busy === p.id} onClick={() => removeProduct(p)}><Trash2 className="w-3.5 h-3.5" /></Btn>
            </Card>
          ))}
        </>
      )}

      {edit && (
        <Modal title={edit.title || 'New product'} onClose={() => setEdit(null)}>
          <Field label="Title"><input className={inputCls} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Price (Coins)"><NumInput  className={inputCls} value={edit.price} onChange={(e) => setEdit({ ...edit, price: Number(e.target.value) })} /></Field>
            <Field label="Old price (Coins)"><NumInput  className={inputCls} value={edit.originalPrice || ''} onChange={(e) => setEdit({ ...edit, originalPrice: Number(e.target.value) || undefined })} /></Field>
            <Field label="Category"><select className={inputCls} value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value as any })}><option value="diamonds">diamonds</option><option value="pass">pass</option><option value="merch">merch</option><option value="accessories">accessories</option></select></Field>
            <Field label="Emoji icon"><input className={inputCls} value={edit.thumbnail} onChange={(e) => setEdit({ ...edit, thumbnail: e.target.value })} /></Field>
          </div>
          <Field label="Image URL (optional)">
            <ImageInput kind="admin" className={inputCls} value={edit.imageUrl || ''} onChange={(v) => setEdit({ ...edit, imageUrl: v })} placeholder="https://… product image link" />
          </Field>
          {safeExternalUrl(edit.imageUrl) && <img src={safeExternalUrl(edit.imageUrl) as string} alt="preview" referrerPolicy="no-referrer" className="w-24 h-24 rounded-xl object-cover border border-slate-700" />}
          <Field label="Description"><textarea rows={2} className={inputCls} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
          <Field label="Redirect link (optional)">
            <input className={inputCls} value={edit.linkUrl || ''} onChange={(e) => setEdit({ ...edit, linkUrl: e.target.value })} placeholder="https://www.amazon.in/… or Flipkart / any shop link" />
          </Field>
          <p className="text-[10px] text-slate-500 -mt-1">Leave empty for a normal in-app order. If filled, “Buy” opens this website (Amazon, Flipkart, Meesho …) and no order form / wallet payment is used. Name and price above are still shown to the player.</p>
          <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={edit.inStock} onChange={(e) => setEdit({ ...edit, inStock: e.target.checked })} /> In stock</label>
          <Btn full disabled={!edit.title || edit.price <= 0} onClick={() => save({ ...edit, tag: edit.tag || undefined } as ProductItem)}>Save product</Btn>
        </Modal>
      )}
      {toast.node}
    </div>
  );
};
