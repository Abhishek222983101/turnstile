// packages/seller — everything a seller needs to charge for an HTTP route with x402 `exact` on QoreChain:
// signed quote → verify → settle (facilitator posts, replay-confirmed) → run handler → seal answer to the buyer's
// registry KEM key → PAYMENT-RESPONSE. Framework-neutral core; `hono.ts` is the adapter.
import { signMessage } from "@qorechain/qoresign";
import type { PaymentPayload, PaymentRequired, PaymentRequirements, SettleResponse, VerifyResponse } from "@x402/core/types";
import { ExactPayload, canonicalJson, requestHashOf, sha256Hex, b64, utf8, ev, type Logger, type InvalidReason } from "@turnstile/core";
import { buildExactRequirements, uuidv7, registryKemKey, sealAnswer, sealUsageRecord, withoutQuoteSig, X402_NETWORK, X402_VERSION, type MessageSigner, type UsageRecord } from "@turnstile/x402-qorechain";

export interface StoredQuote { requirements: PaymentRequirements; requestHash: string; expiresAt: number }
/** Quote persistence (T-03). The facilitator reads the same rows, so `put` must be durable before the 402 is sent. */
export interface QuoteStore { put(q: StoredQuote & { resourceKey: string; amount: string }): Promise<void> }

export interface SellerConfig {
  slug: string; chainId: string; rollupId: string; rest: string;
  identity: MessageSigner; payTo: string;
  facilitatorUrl: string; facilitatorToken: string;
  quotes: QuoteStore; log: Logger;
  /** seal usage records into the inbox for the first N paid calls of this process (each costs one post); 0 = never */
  usageRecords?: { max: number; sellerMlkemPublicKey: Uint8Array };
  /** batch-settlement sessions (P4.1); when set, a request with X-Turnstile-Session + X-Turnstile-Voucher is served without a chain round trip */
  sessions?: import("./sessions.ts").SessionManager;
  /** public URL where a session can be opened for this seller; advertised in the 402 body */
  sessionOpenUrl?: string;
  now?: () => number;
}
export interface RouteSpec { key: string; priceUqor: string; description: string; mimeType?: string }
export interface Paid { paymentId: string; quoteId: string; payer: string; buyer: string; amount: string; tx: string; inboxSeq?: string }
export interface Request1 { method: string; url: string; path: string; query: string; body: Uint8Array; header: (n: string) => string | undefined }
export type PaidResponse = { status: number; headers: Record<string, string>; json: unknown };

const POST_JSON = (token: string, body: unknown, ms = 30_000) => ({ method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });

export class Seller {
  private usageLeft: number;
  private quoteCache = new Map<string, StoredQuote>();
  constructor(readonly cfg: SellerConfig) { this.usageLeft = cfg.usageRecords?.max ?? 0; }
  private now() { return Math.floor((this.cfg.now ?? Date.now)() / 1000); }

  /** Step 1: an unpaid request gets a 402 with one signed exact quote. */
  async challenge(r: Request1, route: RouteSpec, error?: string, extra?: Record<string, unknown>): Promise<PaymentResponseBox> {
    const t0 = Date.now();
    const quoteId = uuidv7((this.cfg.now ?? Date.now)());
    const requirements = buildExactRequirements({ seller: this.cfg.identity, sellerPayTo: this.cfg.payTo, rollupId: this.cfg.rollupId, facilitatorUrl: this.cfg.facilitatorUrl,
      amount: route.priceUqor, method: r.method, path: r.path, query: r.query, body: r.body, quoteId, nowS: this.now(), chainId: this.cfg.chainId });
    const q: StoredQuote = { requirements, requestHash: (requirements.extra as { requestHash: string }).requestHash, expiresAt: (requirements.extra as { expiresAt: number }).expiresAt };
    await this.cfg.quotes.put({ ...q, resourceKey: route.key, amount: route.priceUqor });
    this.quoteCache.set(quoteId, q);
    for (const [id, old] of this.quoteCache) if (old.expiresAt + 120 < this.now()) this.quoteCache.delete(id);
    const required: PaymentRequired = { x402Version: X402_VERSION, ...(error ? { error } : {}), resource: { url: r.url, description: route.description, mimeType: route.mimeType ?? "application/json" }, accepts: [requirements] };
    ev(this.cfg.log, "quote.issued", { quoteId, route: route.key, amount: route.priceUqor, ms: Date.now() - t0 });
    return { status: 402, required, error, extra };
  }

  /** Steps 2–6 for a request that carries a payment. `run` produces the plaintext answer after settlement. */
  async paid(r: Request1, route: RouteSpec, payload: PaymentPayload, run: (p: Paid) => Promise<{ body: unknown; mimeType?: string }>): Promise<
    | { kind: "refused"; reason: InvalidReason | string; status: number; message: string; expectedNonce?: string }
    | { kind: "served"; settle: SettleResponse; sealed: { envelope: string; answerHash: string; mimeType: string }; responseSig: string; paid: Paid; timings: Record<string, number> }
    | { kind: "failed"; status: number; message: string; settle?: SettleResponse }
  > {
    const t0 = Date.now(), timings: Record<string, number> = {};
    const c = this.cfg;
    // the quote must be ours, unexpired, and issued for THIS request (binds payment ↔ request, TH-02)
    const qid = (payload.accepted?.extra as { quoteId?: string } | undefined)?.quoteId ?? "";
    const quote = this.quoteCache.get(qid);
    if (!quote) return { kind: "refused", reason: "quote_mismatch", status: 402, message: "unknown or already used quote; request a new one" };
    const expect = requestHashOf(r.method, r.path, r.query, r.body);
    if (quote.requestHash !== expect) return { kind: "refused", reason: "quote_mismatch", status: 402, message: "quote was issued for a different request" };
    if (this.now() > quote.expiresAt) { this.quoteCache.delete(qid); return { kind: "refused", reason: "quote_expired", status: 402, message: "quote expired" }; }
    // `accepted` must be our requirements (the facilitator checks this again against T-03)
    const req = quote.requirements;
    if (canonicalJson(withoutQuoteSig(payload.accepted)) !== canonicalJson(withoutQuoteSig(req))) return { kind: "refused", reason: "quote_mismatch", status: 402, message: "accepted differs from the issued requirements" };

    const body = { x402Version: X402_VERSION, paymentPayload: payload, paymentRequirements: req };
    let tv = Date.now();
    const vr = await fetch(`${c.facilitatorUrl}/verify`, POST_JSON(c.facilitatorToken, body, 15_000)).catch((e) => e as Error);
    if (vr instanceof Error || !vr.ok) return { kind: "failed", status: 503, message: `facilitator unreachable: ${vr instanceof Error ? vr.message : vr.status}` };
    const v = await vr.json() as VerifyResponse & { extra?: { expectedNonce?: string } };
    timings.verifyMs = Date.now() - tv;
    if (!v.isValid) return { kind: "refused", reason: v.invalidReason ?? "invalid_payload", status: ["nonce_mismatch", "quote_used", "duplicate_payment"].includes(String(v.invalidReason)) ? 409 : 402, message: v.invalidMessage ?? "payment refused", expectedNonce: v.extra?.expectedNonce };

    tv = Date.now();
    const sr = await fetch(`${c.facilitatorUrl}/settle`, POST_JSON(c.facilitatorToken, body, 60_000)).catch((e) => e as Error);
    if (sr instanceof Error || !sr.ok) return { kind: "failed", status: 503, message: `facilitator unreachable: ${sr instanceof Error ? sr.message : sr.status}` };
    const s = await sr.json() as SettleResponse;
    timings.settleMs = Date.now() - tv;
    if (!s.success) return { kind: "refused", reason: s.errorReason ?? "post_failed", status: s.errorReason === "post_failed" ? 502 : 409, message: s.errorMessage ?? "settlement failed" };
    this.quoteCache.delete(qid); // single use

    const ep = ExactPayload.parse(payload.payload);
    const x = s.extra as { paymentId: string; inboxSeq?: string };
    const paid: Paid = { paymentId: x.paymentId, quoteId: qid, payer: ep.payer, buyer: ep.buyer, amount: req.amount, tx: s.transaction, inboxSeq: x.inboxSeq };

    // paid and settled: now do the work
    const th = Date.now();
    let answer: { body: unknown; mimeType?: string };
    try { answer = await run(paid); } catch (e) {
      ev(c.log, "answer.failed", { tx: s.transaction, paymentId: paid.paymentId, error: (e as Error).message, refundDue: true });
      return { kind: "failed", status: 502, message: `paid, but the answer failed (${(e as Error).message}); refund is due for payment ${paid.paymentId}`, settle: s };
    }
    timings.handlerMs = Date.now() - th;

    // seal to the buyer's REGISTRY key (never a header)
    const ts = Date.now();
    const plaintext = utf8(JSON.stringify(answer.body));
    const mlkem = await registryKemKey(c.rest, ep.buyer);
    const sealed = sealAnswer({ chainId: c.chainId, mlkemPublicKey: mlkem, plaintext, quoteId: qid, requestHash: quote.requestHash, paymentId: paid.paymentId });
    timings.sealMs = Date.now() - ts;
    const responseSig = b64(utf8(JSON.stringify(signMessage({ chainId: c.chainId, signer: c.identity.signer,
      data: canonicalJson({ paymentId: paid.paymentId, quoteId: qid, answerHash: sealed.answerHash, transaction: s.transaction }), classicalKey: c.identity.classicalKey, pqKey: c.identity.pqKey }))));
    timings.totalMs = Date.now() - t0;
    ev(c.log, "paid.served", { tx: s.transaction, paymentId: paid.paymentId, route: route.key, amount: req.amount, payer: ep.payer, ...timings, ms: timings.totalMs });
    void this.maybeUsageRecord(paid, quote, sealed.answerHash, ep.buyer, req.payTo);
    return { kind: "served", settle: s, sealed: { ...sealed, mimeType: answer.mimeType ?? "application/json" }, responseSig, paid, timings };
  }

  /** E-10: sealed usage record (buyer + seller) posted into the inbox through the facilitator; best effort, bounded. */
  private async maybeUsageRecord(p: Paid, q: StoredQuote, answerHash: string, buyer: string, payTo: string) {
    const u = this.cfg.usageRecords;
    if (!u || this.usageLeft <= 0) return;
    this.usageLeft--;
    try {
      const record: UsageRecord = { v: 1, paymentId: p.paymentId, quoteId: p.quoteId, requestHash: q.requestHash, answerHash, payer: p.payer, payTo, amount: p.amount, at: this.now() };
      const env = sealUsageRecord({ chainId: this.cfg.chainId, buyerKey: await registryKemKey(this.cfg.rest, buyer), sellerKey: u.sellerMlkemPublicKey, record });
      const t0 = Date.now();
      const res = await fetch(`${this.cfg.facilitatorUrl}/usage`, POST_JSON(this.cfg.facilitatorToken, { envelope: b64(env), paymentId: p.paymentId }, 60_000));
      const j = await res.json() as { ok?: boolean; tx?: string; seq?: number; error?: { message: string } };
      ev(this.cfg.log, j.ok ? "usage.recorded" : "usage.failed", { tx: j.tx, paymentId: p.paymentId, bytes: env.length, seq: j.seq, error: j.error?.message, ms: Date.now() - t0 });
    } catch (e) { ev(this.cfg.log, "usage.failed", { paymentId: p.paymentId, error: (e as Error).message }); }
  }
}

export interface PaymentResponseBox { status: 402; required: PaymentRequired; error?: string; extra?: Record<string, unknown> }
export { X402_NETWORK, sha256Hex };
