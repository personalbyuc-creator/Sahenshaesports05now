// server.ts
import dotenv from "dotenv";
import express from "express";
import path from "path";
import { initializeApp, cert, applicationDefault, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getDatabase } from "firebase-admin/database";

// src/utils/format.ts
var r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
var num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// server/zapupi.ts
var MIN_DEPOSIT = 10;
var MAX_DEPOSIT = 5e4;
var ZAP_BASE = "https://pay.zapupi.com/api";
var ORDER_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
var formatIST = (ms) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  }).formatToParts(new Date(ms));
  const get = (t) => parts.find((p) => p.type === t)?.value || "";
  return `${get("day")} ${get("month")}, ${get("hour")}:${get("minute")} ${get("dayPeriod").toLowerCase()}`;
};
var isValidOrderId = (id) => typeof id === "string" && ORDER_ID_RE.test(id);
var amountText = (amt) => Number.isInteger(amt) ? String(amt) : amt.toFixed(2);
function createZapService(deps) {
  const { db, zapKey } = deps;
  const doFetch = deps.fetchFn || fetch;
  const now = deps.now || (() => Date.now());
  async function callZap(endpoint, body) {
    const res = await doFetch(`${ZAP_BASE}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15e3)
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
    }
    return { httpOk: res.ok, json, text };
  }
  async function createOrder(p) {
    const amt = r2(Number(p.amount));
    if (!Number.isFinite(amt) || amt < MIN_DEPOSIT || amt > MAX_DEPOSIT) {
      return { ok: false, status: 400, error: `Deposit amount must be between \u20B9${MIN_DEPOSIT} and \u20B9${MAX_DEPOSIT.toLocaleString("en-IN")}.` };
    }
    const banned = await db.ref(`bans/${p.uid}`).get();
    if (banned.exists()) return { ok: false, status: 403, error: "Your account is restricted. Contact support." };
    const createdAt = now();
    const rand = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "0");
    const orderId = `ZP${createdAt.toString(36).toUpperCase()}${rand}`;
    await db.ref().update({
      [`gatewayOrders/${p.uid}/${orderId}`]: { id: orderId, uid: p.uid, amount: amt, status: "created", createdAt },
      [`gatewayOrderIndex/${orderId}`]: p.uid
    });
    const base = p.appUrl.replace(/\/+$/, "");
    let resp;
    try {
      resp = await callZap("/create-order", {
        zap_key: zapKey,
        order_id: orderId,
        amount: amountText(amt),
        remark: `Wallet Deposit | ${p.uid}`,
        webhook_url: `${base}/api/zapupi/webhook`,
        success_url: `${base}/`,
        failed_url: `${base}/`,
        timeout_url: `${base}/`
      });
    } catch (e) {
      await db.ref(`gatewayOrders/${p.uid}/${orderId}`).update({ status: "failed", note: "Gateway unreachable" });
      return { ok: false, status: 502, error: "Payment gateway is not reachable right now. Please try again." };
    }
    const j = resp.json;
    if (j && j.status === "success" && typeof j.payment_url === "string" && j.payment_url.startsWith("https://")) {
      await db.ref(`gatewayOrders/${p.uid}/${orderId}`).update({ status: "pending", paymentUrl: j.payment_url });
      return { ok: true, status: 200, orderId, paymentUrl: j.payment_url };
    }
    const reason = String(j?.message || "Could not create the payment order.");
    await db.ref(`gatewayOrders/${p.uid}/${orderId}`).update({ status: "failed", note: reason.slice(0, 200) });
    return { ok: false, status: 502, error: reason };
  }
  async function creditDeposit(uid, amt, key) {
    let already = false;
    let missing = false;
    const res = await db.ref(`users/${uid}`).transaction((node) => {
      already = false;
      missing = false;
      if (node === null || typeof node !== "object") {
        missing = true;
        return node;
      }
      if (node.ledger && node.ledger[key]) {
        already = true;
        return;
      }
      node.depositBalance = r2(num(node.depositBalance) + amt);
      node.ledger = { ...node.ledger || {}, [key]: { bonus: 0, deposit: amt, winnings: 0, kind: "credit", at: now() } };
      return node;
    });
    if (already) return { ok: true, already: true };
    if (!res.committed || missing) return { ok: false, already: false, error: "Player wallet not found." };
    return { ok: true, already: false };
  }
  async function confirmOrder(orderId) {
    if (!isValidOrderId(orderId)) return { state: "unknown", message: "Invalid order." };
    const uid = (await db.ref(`gatewayOrderIndex/${orderId}`).get()).val();
    if (!uid || typeof uid !== "string") return { state: "unknown", message: "Order not found." };
    const orderRef = db.ref(`gatewayOrders/${uid}/${orderId}`);
    const order = (await orderRef.get()).val();
    if (!order) return { state: "unknown", message: "Order not found." };
    const ourAmount = r2(num(order.amount));
    if (order.status === "success") {
      return { state: "success", message: `\u20B9${ourAmount} was added to your Deposit wallet.`, amount: ourAmount, utr: order.utr };
    }
    let resp;
    try {
      resp = await callZap("/order-status", { zap_key: zapKey, order_id: orderId });
    } catch {
      return { state: "pending", message: "Could not reach the payment gateway. Please check again in a minute." };
    }
    const j = resp.json;
    if (!j || typeof j !== "object") return { state: "pending", message: "Payment status is not available yet. Please check again shortly." };
    const data = j.data && typeof j.data === "object" ? j.data : j.utr || j.txn_id ? j : null;
    if (!data) return { state: "pending", message: String(j.message || "Payment not found yet. If you paid, it will be added automatically.") };
    if (data.order_id && String(data.order_id) !== orderId) return { state: "error", message: "Gateway returned a different order. Not credited." };
    const pay = String(data.status || "").trim().toLowerCase();
    if (pay === "failed" || pay === "fail" || pay === "timeout" || pay === "expired") {
      if (order.status !== "failed") await orderRef.update({ status: "failed", note: `Gateway status: ${pay}` });
      return { state: "failed", message: "Payment failed or expired. No money was deducted from your wallet." };
    }
    if (pay !== "success") {
      return { state: "pending", message: "Payment is still pending. It will be added automatically once confirmed." };
    }
    const gAmount = data.amount !== void 0 ? r2(num(data.amount)) : void 0;
    const gPay = data.pay_amount !== void 0 ? r2(num(data.pay_amount)) : void 0;
    const okAmount = gAmount === void 0 && gPay === void 0 || gAmount !== void 0 && Math.abs(gAmount - ourAmount) <= 0.01 || gPay !== void 0 && Math.abs(gPay - ourAmount) <= 0.01;
    if (!okAmount) {
      await orderRef.update({ status: "mismatch", note: `Amount mismatch: asked \u20B9${ourAmount}, gateway \u20B9${gAmount ?? "-"} / \u20B9${gPay ?? "-"}` });
      return { state: "mismatch", message: "Payment amount did not match the order. Contact support with your order ID: " + orderId };
    }
    const credit = await creditDeposit(uid, ourAmount, `dep-${orderId}`);
    if (!credit.ok) throw new Error(credit.error || "Credit failed");
    const utr = String(data.utr || "").trim().toUpperCase();
    const txnId = String(data.txn_id || "");
    const t = now();
    const profile = (await db.ref(`users/${uid}/profile`).get()).val() || {};
    const updates = {
      [`gatewayOrders/${uid}/${orderId}/status`]: "success",
      [`gatewayOrders/${uid}/${orderId}/utr`]: utr || null,
      [`gatewayOrders/${uid}/${orderId}/txnId`]: txnId || null,
      [`gatewayOrders/${uid}/${orderId}/paidAt`]: order.paidAt || t,
      // shows up in the admin "Deposits → Recent history" automatically
      [`depositRequests/${uid}/${orderId}`]: {
        id: orderId,
        uid,
        name: profile.name || "Player",
        email: profile.email || "",
        amount: ourAmount,
        utr: utr || orderId,
        method: "ZapUPI",
        status: "approved",
        createdAt: order.createdAt || t,
        resolvedAt: t
      },
      [`userTx/${uid}/DEP-${orderId}`]: {
        id: `DEP-${orderId}`,
        type: "deposit",
        title: `Deposit via UPI${utr ? ` (UTR ${utr})` : ""}`,
        amount: ourAmount,
        isCredit: true,
        status: "SUCCESS",
        referenceId: utr || orderId,
        createdAt: t,
        timestamp: formatIST(t)
      }
    };
    if (utr && /^[A-Z0-9]{6,40}$/.test(utr)) {
      const taken = (await db.ref(`utrIndex/${utr}`).get()).exists();
      if (!taken) updates[`utrIndex/${utr}`] = uid;
    }
    if (!credit.already) {
      updates[`userNotifs/${uid}/ZAP-${orderId}`] = {
        id: `ZAP-${orderId}`,
        title: "Deposit Added \u2705",
        message: `\u20B9${ourAmount} has been added to your Deposit wallet.`,
        type: "reward",
        createdAt: t,
        time: formatIST(t)
      };
    }
    await db.ref().update(updates);
    return { state: "success", message: `\u20B9${ourAmount} added to your Deposit wallet.`, amount: ourAmount, utr };
  }
  return { createOrder, confirmOrder };
}

// server.ts
dotenv.config({ path: [".env.local", ".env"] });
var PORT = Number(process.env.PORT) || 3e3;
var DATABASE_URL = process.env.FIREBASE_DATABASE_URL || "https://sahenshaesports05-b3e70-default-rtdb.asia-southeast1.firebasedatabase.app";
var PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "sahenshaesports05-b3e70";
var zap = null;
var setupError = "";
function setup() {
  const zapKey = (process.env.ZAPUPI_KEY || "").trim();
  if (!zapKey) {
    setupError = "ZAPUPI_KEY is not set on the server.";
    return;
  }
  try {
    if (!getApps().length) {
      let credential;
      const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || "").trim();
      if (raw) {
        const text = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
        credential = cert(JSON.parse(text));
      } else {
        credential = applicationDefault();
      }
      initializeApp({ credential, databaseURL: DATABASE_URL, projectId: PROJECT_ID });
    }
    zap = createZapService({ db: getDatabase(), zapKey });
  } catch (e) {
    setupError = `Firebase Admin could not start: ${e?.message || e}`;
    console.error("[zapupi]", setupError);
  }
}
setup();
var hits = /* @__PURE__ */ new Map();
function limited(key, limit, windowMs) {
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
var appUrlFor = (req) => {
  const fromEnv = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (/^https?:\/\//i.test(fromEnv)) return fromEnv;
  return `${req.protocol}://${req.get("host")}`;
};
async function requireUser(req, res, next) {
  if (!zap) return res.status(503).json({ ok: false, error: `Payments are not configured. ${setupError}` });
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
  if (!m) return res.status(401).json({ ok: false, error: "Please login again." });
  try {
    const decoded = await getAuth().verifyIdToken(m[1]);
    req.uid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ ok: false, error: "Session expired. Please login again." });
  }
}
async function main() {
  const app = express();
  app.set("trust proxy", true);
  app.use(express.json({ limit: "20kb" }));
  app.use(express.urlencoded({ extended: false, limit: "20kb" }));
  app.get("/api/health", (_req, res) => res.json({ ok: true, zapupi: !!zap, problem: zap ? void 0 : setupError }));
  app.post("/api/zapupi/create-order", requireUser, async (req, res) => {
    const uid = req.uid;
    if (limited(`create:${uid}`, 6, 10 * 60 * 1e3)) {
      return res.status(429).json({ ok: false, error: "Too many attempts. Please wait a few minutes." });
    }
    try {
      const r = await zap.createOrder({ uid, amount: req.body?.amount, appUrl: appUrlFor(req) });
      if (!r.ok) return res.status(r.status).json({ ok: false, error: r.error });
      res.json({ ok: true, orderId: r.orderId, paymentUrl: r.paymentUrl });
    } catch (e) {
      console.error("[zapupi] create-order", e);
      res.status(500).json({ ok: false, error: "Could not start the payment. Please try again." });
    }
  });
  app.post("/api/zapupi/verify", requireUser, async (req, res) => {
    const uid = req.uid;
    const orderId = req.body?.orderId;
    if (!isValidOrderId(orderId)) return res.status(400).json({ ok: false, error: "Invalid order." });
    if (limited(`verify:${uid}`, 40, 10 * 60 * 1e3)) {
      return res.status(429).json({ ok: false, error: "Too many checks. Please wait a minute." });
    }
    try {
      const owner = (await getDatabase().ref(`gatewayOrderIndex/${orderId}`).get()).val();
      if (owner !== uid) return res.status(404).json({ ok: false, error: "Order not found." });
      const r = await zap.confirmOrder(orderId);
      res.json({ ok: true, ...r });
    } catch (e) {
      console.error("[zapupi] verify", e);
      res.status(500).json({ ok: false, error: "Could not check the payment right now. Please try again." });
    }
  });
  app.post("/api/zapupi/webhook", async (req, res) => {
    if (!zap) return res.status(503).json({ status: "error" });
    const orderId = req.body?.order_id;
    if (isValidOrderId(orderId)) {
      try {
        await zap.confirmOrder(orderId);
      } catch (e) {
        console.error("[zapupi] webhook", orderId, e);
        return res.status(500).json({ status: "error" });
      }
    }
    res.status(200).json({ status: "ok" });
  });
  app.use("/api", (_req, res) => res.status(404).json({ ok: false, error: "Not found" }));
  if (process.env.NODE_ENV === "production") {
    const dist = path.join(process.cwd(), "dist");
    app.use(express.static(dist));
    app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
  } else {
    const { createServer } = await import("vite");
    const vite = await createServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}  (ZapUPI ${zap ? "ready" : "NOT ready: " + setupError})`);
  });
}
main();
