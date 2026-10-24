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
export async function createGatewayOrder(amount: number) {
  return post<{ orderId: string; paymentUrl: string }>('create-order', { amount });
}

/** Asks the server to verify an order with ZapUPI (credits the wallet if it was paid). */
export async function verifyGatewayOrder(orderId: string) {
  return post<{ state: GatewayState; message: string; amount: number; utr: string }>('verify', { orderId });
}
