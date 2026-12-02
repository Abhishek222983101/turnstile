// services/facilitator: x402 facilitator HTTP API (API-13..16 + /account + /usage). TRD §10.
import { createHmac, timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { SettleRequestSchemaLike } from "./schema.ts";
import type { ExactFacilitator } from "@turnstile/x402-qorechain";
import { X402_NETWORK, X402_VERSION } from "@turnstile/x402-qorechain";
import { ev, type Logger, hexToBytes, ExactPayload } from "@turnstile/core";

export interface SellerAuth { slug: string; payTo: string }
export interface AppDeps {
  fac: ExactFacilitator; log: Logger; rollupId: string;
  /** all known sellers (slug + payTo); the bearer token is HMAC(secret, slug) */
  sellers: () => Promise<SellerAuth[]>;
  tokenSecret: string;
  balanceUqor: () => Promise<bigint>;
  minBalanceUqor: bigint;
  lastPostHeight: () => number;
  account: (idHex: string) => Promise<{ balance: string; nonce: string; ledgerNonce: string; seq: number; linked: boolean }>;
  postUsage?: (a: { envelope: Uint8Array; paymentId: string; seller: SellerAuth }) => Promise<{ tx: string; seq: number; bytes: number }>;
  /** facilitator fee schedule: sellers pay `bps` of their earnings to `payee` (a rollup account) as a qledger transfer */
  fees?: { bps: number; payee: string; summary: () => Promise<unknown> };
  /** on-chain agent spending caps (AgentSpendCap.sol); absent = no cap checks */
  cap?: { contract: string; check: (agent: string, seller: string, amountUqor: bigint) => Promise<{ ok: boolean; reason: string }>; policy: (agent: string) => Promise<unknown> };
  version: string; startedAt: string; rateLimitPerMin?: number;
}

export const tokenFor = (secret: string, slug: string) => createHmac("sha256", secret).update(slug).digest("hex");
const safeEq = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function createApp(d: AppDeps) {
  const app = new Hono();
  const hits = new Map<string, number[]>();

  async function auth(h: string | undefined): Promise<SellerAuth | undefined> {
    const tok = h?.startsWith("Bearer ") ? h.slice(7) : undefined;
    if (!tok) return undefined;
    for (const s of await d.sellers()) if (safeEq(tok, tokenFor(d.tokenSecret, s.slug))) return s;
    return undefined;
  }
  const limited = (slug: string) => {
    const now = Date.now(), w = (hits.get(slug) ?? []).filter((t) => now - t < 60_000);
    if (w.length >= (d.rateLimitPerMin ?? 60)) { hits.set(slug, w); return true; }
    w.push(now); hits.set(slug, w); return false;
  };

  app.use("*", async (c, next) => {
    const t0 = Date.now(); await next();
    ev(d.log, "http", { method: c.req.method, path: new URL(c.req.url).pathname, status: c.res.status, ms: Date.now() - t0 });
  });

  app.get("/supported", (c) => c.json({
    kinds: [{ x402Version: X402_VERSION, scheme: "exact", network: X402_NETWORK, extra: d.fac.getExtra() }],
    extensions: [], signers: { [X402_NETWORK]: d.fac.getSigners() },
  }));

  app.get("/cap/policy/:agent", async (c) => {
    const a = c.req.param("agent"); if (!d.cap) return c.json({ error: { code: "no_cap", message: "caps not configured" } }, 404);
    if (!/^[0-9a-f]{64}$/.test(a)) return c.json({ error: { code: "bad_account", message: "64 hex chars expected" } }, 400);
    return c.json({ contract: d.cap.contract, agent: a, policy: await d.cap.policy(a) });
  });
  app.get("/cap/check", async (c) => {
    const { agent = "", seller = "", amount = "" } = c.req.query(); if (!d.cap) return c.json({ error: { code: "no_cap", message: "caps not configured" } }, 404);
    if (!/^[0-9a-f]{64}$/.test(agent) || !/^[0-9a-f]{64}$/.test(seller) || !/^\d+$/.test(amount)) return c.json({ error: { code: "bad_request", message: "agent, seller (64 hex) and amount (uqor) required" } }, 400);
    return c.json({ contract: d.cap.contract, ...(await d.cap.check(agent, seller, BigInt(amount))) });
  });
  app.get("/fees/terms", (c) => d.fees ? c.json({ bps: d.fees.bps, payee: d.fees.payee, rollupId: d.rollupId, rule: "fee = floor(earned x bps / 10000); the seller pays it as one qledger transfer, posted with its own L1 key" }) : c.json({ error: { code: "no_fees", message: "fees not configured" } }, 404));
  app.get("/fees", async (c) => d.fees ? c.json(await d.fees.summary()) : c.json({ error: { code: "no_fees", message: "fees not configured" } }, 404));

  app.get("/health", async (c) => {
    let bal = 0n; try { bal = await d.balanceUqor(); } catch { /* chain unreachable */ }
    const ok = bal >= d.minBalanceUqor;
    return c.json({ service: "facilitator", ok, degraded: !ok, version: d.version, rollupId: d.rollupId, signer: d.fac.getSigners()[0], balanceUqor: bal.toString(),
      queueDepth: d.fac.queueDepth, lastPostHeight: d.lastPostHeight(), startedAt: d.startedAt }, ok ? 200 : 503);
  });

  app.get("/account/:id", async (c) => {
    const id = c.req.param("id");
    if (!/^[0-9a-f]{64}$/.test(id)) return c.json({ error: { code: "bad_account", message: "64 hex chars expected" } }, 400);
    return c.json({ accountId: id, ...(await d.account(id)) });
  });

  const handle = (kind: "verify" | "settle") => async (c: import("hono").Context) => {
    const seller = await auth(c.req.header("authorization"));
    if (!seller) return c.json({ error: { code: "unauthorized", message: "bearer token required" } }, 401);
    if (limited(seller.slug)) return c.json({ error: { code: "rate_limited", message: "60 requests/min per seller" } }, 429, { "Retry-After": "10" });
    const body = SettleRequestSchemaLike.safeParse(await c.req.json().catch(() => undefined));
    if (!body.success) return c.json(kind === "verify" ? { isValid: false, invalidReason: "invalid_payload", invalidMessage: "malformed request" }
      : { success: false, errorReason: "invalid_payload", errorMessage: "malformed request", transaction: "", network: X402_NETWORK }, 422);
    const paymentPayload = body.data.paymentPayload as unknown as PaymentPayload, paymentRequirements = body.data.paymentRequirements as unknown as PaymentRequirements;
    if (paymentRequirements.payTo !== seller.payTo) {
      return c.json(kind === "verify" ? { isValid: false, invalidReason: "recipient_mismatch", invalidMessage: "payTo is not this seller's account" }
        : { success: false, errorReason: "recipient_mismatch", errorMessage: "payTo is not this seller's account", transaction: "", network: X402_NETWORK }, 200);
    }
    if (d.cap) { // the agent's on-chain policy is checked before anything is verified or posted
      let verdict: { ok: boolean; reason: string } | undefined;
      try { const payer = ExactPayload.parse(paymentPayload.payload).payer; verdict = await d.cap.check(payer, paymentRequirements.payTo, BigInt(paymentRequirements.amount)); }
      catch (e) { ev(d.log, "cap.unreadable", { error: (e as Error).message.slice(0, 120) }); }
      if (verdict && !verdict.ok) {
        ev(d.log, "cap.refused", { reason: verdict.reason, seller: seller.slug, amount: paymentRequirements.amount });
        const msg = `refused by the agent's on-chain spending cap (${verdict.reason}); contract ${d.cap.contract}`;
        return c.json(kind === "verify" ? { isValid: false, invalidReason: verdict.reason, invalidMessage: msg } : { success: false, errorReason: verdict.reason, errorMessage: msg, transaction: "", network: X402_NETWORK }, 200);
      }
    }
    const res = kind === "verify" ? await d.fac.verify(paymentPayload, paymentRequirements) : await d.fac.settle(paymentPayload, paymentRequirements);
    return c.json(res);
  };
  app.post("/verify", handle("verify"));
  app.post("/settle", handle("settle"));

  // sealed usage record (E-10): the seller hands over an already-sealed envelope, the facilitator posts it (pays gas)
  app.post("/usage", async (c) => {
    const seller = await auth(c.req.header("authorization"));
    if (!seller || !d.postUsage) return c.json({ error: { code: "unauthorized", message: "bearer token required" } }, 401);
    const b = await c.req.json().catch(() => undefined) as { envelope?: string; paymentId?: string } | undefined;
    if (!b?.envelope || !b.paymentId || !/^[0-9a-f]{64}$/.test(b.paymentId)) return c.json({ error: { code: "invalid_payload", message: "envelope (base64) and paymentId" } }, 422);
    const env = new Uint8Array(Buffer.from(b.envelope, "base64"));
    if (env.length > 6144 || env.length < 1000) return c.json({ error: { code: "invalid_payload", message: "envelope size" } }, 422);
    try { const r = await d.postUsage({ envelope: env, paymentId: b.paymentId, seller }); return c.json({ ok: true, ...r }); }
    catch (e) { return c.json({ error: { code: "post_failed", message: (e as Error).message } }, 502); }
  });
  void hexToBytes;
  return app;
}
