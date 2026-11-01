/**
 * Browser side of the ZapUPI gateway. The browser NEVER sees the ZapUPI key and NEVER credits money:
 * it only asks our own server (server.ts) to create an order / check an order.
 * The wallet is credited by the server after it has verified the payment with ZapUPI.
 */
import { auth } from '../config/firebase';

export type GatewayState = 'success' | 'failed' | 'pending' | 'mismatch' | 'unknown' | 'error';

async function post<T extends object>(path: string, body: object): Promise<{ ok: boolean; error?: string } & Partial<T>> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { ok: false, error: 'Please login again.' } as any;
    const res = await fetch(`/api/zapupi/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    if (!json) return { ok: false, error: 'Payment server is not running. Please contact support.' } as any;
    return json;
  } catch {
    return { ok: false, error: 'Network problem. Please check your internet and try again.' } as any;
  }
}

/** Creates the order on the server and returns the ZapUPI payment page URL. */
export async function createGatewayOrder(amount: number, promoCode = '') {
  return post<{ orderId: string; paymentUrl: string; payAmount: number; creditAmount: number }>('create-order', { amount, ...(promoCode ? { promoCode } : {}) });
}

/** Asks the server to verify an order with ZapUPI (credits the wallet if it was paid). */
export async function verifyGatewayOrder(orderId: string) {
  return post<{ state: GatewayState; message: string; amount: number; utr: string }>('verify', { orderId });
}

/* ------------------------------------------------------------------ */
/* In-page payment popup (ZapUPI web-kit)                               */
/* ------------------------------------------------------------------ */
const KIT_URL = 'https://zapupi.com/single-html-web-kit.js';
let kitPromise: Promise<any | null> | null = null;

/** Loads the ZapUPI browser kit once. Resolves to window.ZapUPI, or null if it cannot be loaded. */
export function loadZapKit(): Promise<any | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const w = window as any;
  if (w.ZapUPI) return Promise.resolve(w.ZapUPI);
  if (kitPromise) return kitPromise;
  kitPromise = new Promise((resolve) => {
    const done = (v: any) => {
      if (!v) kitPromise = null; // allow a retry next time
      resolve(v);
    };
    const timer = setTimeout(() => done(w.ZapUPI || null), 7000);
    const el = document.createElement('script');
    el.src = KIT_URL;
    el.async = true;
    el.onload = () => {
      clearTimeout(timer);
      done(w.ZapUPI || null);
    };
    el.onerror = () => {
      clearTimeout(timer);
      done(null);
    };
    document.head.appendChild(el);
  });
  return kitPromise;
}

/**
 * Opens the UPI / QR payment popup INSIDE the app (player stays on our page).
 * The popup callbacks are only a "go and check" signal: the wallet is credited by our server after it
 * has asked ZapUPI itself – so a fake callback can never add money.
 * Returns false when the popup could not be opened (caller falls back to the normal redirect).
 */
export async function openZapPayment(
  paymentUrl: string,
  cb: { onSuccess: () => void; onFailed: () => void; onTimeout: () => void }
): Promise<boolean> {
  const kit = await loadZapKit();
  if (!kit || typeof kit.loadPayment !== 'function') return false;
  try {
    if (typeof kit.setPaymentCallbacks === 'function') {
      kit.setPaymentCallbacks({
        onSuccess: () => cb.onSuccess(),
        onFailed: () => cb.onFailed(),
        onTimeout: () => cb.onTimeout(),
      });
    }
    kit.loadPayment(paymentUrl);
    return true;
  } catch {
    return false;
  }
}
