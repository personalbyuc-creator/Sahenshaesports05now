/**
 * Sahensha e-Sport server.
 *  - /api/zapupi/*  : ZapUPI payment gateway (create order, webhook, status check)
 *  - everything else: the React app (Vite dev middleware in development, ./dist in production)
 *
 * The ZapUPI key and the Firebase service account live ONLY here (environment variables) – never in the browser.
 */
import dotenv from 'dotenv';
dotenv.config({ path: ['.env.local', '.env'] });

import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { initializeApp, cert, applicationDefault, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { createZapService, isValidOrderId } from './server/zapupi.ts';

const PORT = Number(process.env.PORT) || 3000;
const DATABASE_URL =
  process.env.FIREBASE_DATABASE_URL || 'https://sahensha-e-sport-5e2f7-default-rtdb.asia-southeast1.firebasedatabase.app';
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'sahensha-e-sport-5e2f7';

/* ------------------------------ Firebase Admin ------------------------------ */
let zap: ReturnType<typeof createZapService> | null = null;
let setupError = '';

function setup() {
  const zapKey = (process.env.ZAPUPI_KEY || '').trim();
  if (!zapKey) {
    setupError = 'ZAPUPI_KEY is not set on the server.';
    return;
  }
  try {
    if (!getApps().length) {
      let credential;
      const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
      if (raw) {
        const text = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'); // plain JSON or base64 of it
        credential = cert(JSON.parse(text));
      } else {
        credential = applicationDefault(); // works on Google Cloud / Cloud Run automatically
      }
      initializeApp({ credential, databaseURL: DATABASE_URL, projectId: PROJECT_ID });
    }
    zap = createZapService({ db: getDatabase(), zapKey });
  } catch (e: any) {
    setupError = `Firebase Admin could not start: ${e?.message || e}`;
    console.error('[zapupi]', setupError);
  }
}
setup();

/* --------------------------------- helpers ---------------------------------- */
const hits = new Map<string, number[]>();
/** tiny in-memory rate limit: max `limit` calls per `windowMs` for a key */
function limited(key: string, limit: number, windowMs: number): boolean {
  const t = Date.now();
  const list = (hits.get(key) || []).filter((x) => t - x < windowMs);
  if (list.length >= limit) {
    hits.set(key, list);
    return true;
  }
  list.push(t);
  hits.set(key, list);
  return false;
}

const appUrlFor = (req: Request): string => {
  const fromEnv = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(fromEnv)) return fromEnv;
  return `${req.protocol}://${req.get('host')}`;
};

async function requireUser(req: Request, res: Response, next: NextFunction) {
  if (!zap) return res.status(503).json({ ok: false, error: `Payments are not configured. ${setupError}` });
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) return res.status(401).json({ ok: false, error: 'Please login again.' });
  try {
    const decoded = await getAuth().verifyIdToken(m[1]);
    (req as any).uid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ ok: false, error: 'Session expired. Please login again.' });
  }
}

/* ----------------------------------- app ------------------------------------ */
async function main() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '20kb' }));
  app.use(express.urlencoded({ extended: false, limit: '20kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true, zapupi: !!zap, problem: zap ? undefined : setupError }));

  // 1) player taps "Pay" → create the gateway order
  app.post('/api/zapupi/create-order', requireUser, async (req, res) => {
    const uid = (req as any).uid as string;
    if (limited(`create:${uid}`, 6, 10 * 60 * 1000)) {
      return res.status(429).json({ ok: false, error: 'Too many attempts. Please wait a few minutes.' });
    }
    try {
      const r = await zap!.createOrder({ uid, amount: req.body?.amount, appUrl: appUrlFor(req) });
      if (!r.ok) return res.status(r.status).json({ ok: false, error: r.error });
      res.json({ ok: true, orderId: r.orderId, paymentUrl: r.paymentUrl });
    } catch (e: any) {
      console.error('[zapupi] create-order', e);
      res.status(500).json({ ok: false, error: 'Could not start the payment. Please try again.' });
    }
  });

  // 2) player came back / pressed "Check status" → verify with the gateway and credit if paid
  app.post('/api/zapupi/verify', requireUser, async (req, res) => {
    const uid = (req as any).uid as string;
    const orderId = req.body?.orderId;
    if (!isValidOrderId(orderId)) return res.status(400).json({ ok: false, error: 'Invalid order.' });
    if (limited(`verify:${uid}`, 40, 10 * 60 * 1000)) {
      return res.status(429).json({ ok: false, error: 'Too many checks. Please wait a minute.' });
    }
    try {
      // a player may only check HIS OWN orders
      const owner = (await getDatabase().ref(`gatewayOrderIndex/${orderId}`).get()).val();
      if (owner !== uid) return res.status(404).json({ ok: false, error: 'Order not found.' });
      const r = await zap!.confirmOrder(orderId);
      res.json({ ok: true, ...r });
    } catch (e: any) {
      console.error('[zapupi] verify', e);
      res.status(500).json({ ok: false, error: 'Could not check the payment right now. Please try again.' });
    }
  });

  // 3) ZapUPI → us (no login possible here, so the body is NEVER trusted: we re-check with /order-status)
  app.post('/api/zapupi/webhook', async (req, res) => {
    if (!zap) return res.status(503).json({ status: 'error' });
    const orderId = req.body?.order_id;
    if (isValidOrderId(orderId)) {
      try {
        await zap.confirmOrder(orderId);
      } catch (e) {
        console.error('[zapupi] webhook', orderId, e);
        return res.status(500).json({ status: 'error' }); // ask ZapUPI to retry
      }
    }
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api', (_req, res) => res.status(404).json({ ok: false, error: 'Not found' }));

  // ---- the website itself ----
  if (process.env.NODE_ENV === 'production') {
    const dist = path.join(process.cwd(), 'dist');
    app.use(express.static(dist));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}  (ZapUPI ${zap ? 'ready' : 'NOT ready: ' + setupError})`);
  });
}

main();
