// P1.3 — the `exact` facilitator (TRD §10.4, checks V1..V10). Implements @x402/core SchemeNetworkFacilitator.
//
// Why so careful: a qledger tx has no memo, no expiry, no fee, and a tx with the wrong nonce or too little balance
// is SILENTLY SKIPPED when the batch executes (TRD §11). So the facilitator (a) checks every payment against the
// effective L2 state (whole inbox replayed, plus its own reservations) before it posts, (b) posts one tx at a time
// from its single L1 account, and (c) replay-confirms that the tx really executed before reporting success.
import { decodeQledgerTx, verifyQledgerTx, QLEDGER_KIND_TRANSFER, encodeQledgerTx } from "@qorechain/rdk";
import type { PaymentPayload, PaymentRequirements, SettleResponse, VerifyResponse } from "@x402/core/types";
import type { SchemeNetworkFacilitator } from "@x402/core/types";
import { ExactPayload, QuoteExtra, canonicalJson, paymentIdOf, unb64, bytesToHexStr, type EffectiveLedger, type InvalidReason, type Logger, ev } from "@turnstile/core";
import { X402_NETWORK, X402_VERSION, CAIP_FAMILY, POST_GRACE_S, accountIdHex } from "../network.ts";
import { verifyLink } from "../link.ts";
import { withoutQuoteSig, type MessageVerifier } from "../quote.ts";

export type PaymentStatus = "verified" | "queued" | "posted" | "batched" | "final" | "skipped" | "voided" | "refunded" | "failed";
export interface StoredQuote { id: string; requirements: PaymentRequirements; expiresAt: number; consumed: boolean; sellerPayTo: string }
export interface PaymentRow { id: string; quoteId: string; payer: string; payTo: string; nonce: string; amount: string; txBytes: Uint8Array; status: PaymentStatus; l1Tx?: string; inboxSeq?: string; error?: string }
export interface PostResult { txHash: string; height: number; seq: number; inboxAcc: string; poster: string; feeUqor: string; gasUsed?: number; ms: number }

/** One signed qledger tx posted as inbox data from the facilitator's L1 account. Throws PostError on refusal. */
export interface Poster { post(data: Uint8Array): Promise<PostResult>; address: string }
export class PostError extends Error { constructor(msg: string, readonly retryable = false) { super(msg); } }

export interface FacilitatorStore {
  getQuote(id: string): Promise<StoredQuote | undefined>;
  getPayment(paymentId: string): Promise<PaymentRow | undefined>;
  getLink(accountId: string): Promise<{ address: string } | undefined>;
  putLink(accountId: string, address: string, link: string): Promise<void>;
  isBlocked(payer: string): Promise<boolean>;
  /** quote -> consumed and payment row 'queued', atomically from the caller's view (single process lock) */
  recordQueued(row: PaymentRow): Promise<void>;
  /** `applied` = replay confirmed the tx executed (not skipped) */
  recordPosted(paymentId: string, post: PostResult, payloadHash: string, bytes: number, applied: boolean): Promise<void>;
  recordFailed(paymentId: string, status: "failed" | "skipped", error: string, removeQuoteLock: boolean): Promise<void>;
  /** idempotent settle responses (T-15) */
  getSettled(paymentId: string): Promise<SettleResponse | undefined>;
  putSettled(paymentId: string, res: SettleResponse): Promise<void>;
}

export interface FacilitatorDeps {
  chainId: string; rollupId: string;
  ledger: EffectiveLedger; poster: Poster; store: FacilitatorStore;
  verifyMessage: MessageVerifier; hasKemKey: (address: string) => Promise<boolean>;
  now?: () => number; log?: Logger;
  maxQueuePerPayer?: number; waitPriorMs?: number;
}

interface Reservation { paymentId: string; nonce: bigint; amount: bigint; until: number; settled?: Promise<void>; release?: () => void }

export class Rejection extends Error { constructor(readonly reason: InvalidReason, message: string, readonly extra?: Record<string, unknown>) { super(message); } }

interface Checked { payload: ExactPayload; txBytes: Uint8Array; paymentId: string; payer: string; amount: bigint; nonce: bigint; quote: StoredQuote; extra: QuoteExtra }

const eq = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);

export class ExactFacilitator implements SchemeNetworkFacilitator {
  readonly scheme = "exact";
  readonly caipFamily = CAIP_FAMILY;
  private reservations = new Map<string, Map<string, Reservation>>();
  private postChain: Promise<unknown> = Promise.resolve();
  queueDepth = 0;
  constructor(private d: FacilitatorDeps) {}

  getExtra(): Record<string, unknown> { return { rollupId: this.d.rollupId, asset: "uqor" }; }
  getSigners(): string[] { return [this.d.poster.address]; }
  private now() { return (this.d.now ?? Date.now)(); }
  private nowS() { return Math.floor(this.now() / 1000); }

  // ── effective state = replayed inbox + live reservations ──
  private live(payer: string): Map<string, Reservation> {
    const m = this.reservations.get(payer) ?? new Map<string, Reservation>();
    const ledgerNonce = this.d.ledger.account(Buffer.from(payer, "hex")).nonce;
    for (const [k, r] of m) if (r.nonce < ledgerNonce || r.until < this.now()) m.delete(k);
    if (m.size) this.reservations.set(payer, m); else this.reservations.delete(payer);
    return m;
  }
  /** effective next nonce, balance still spendable, after reservations (excluding `except`) */
  private effective(payer: string, except?: string) {
    const acct = this.d.ledger.account(Buffer.from(payer, "hex"));
    const m = this.live(payer);
    let next = acct.nonce, reserved = 0n;
    for (const r of m.values()) if (r.paymentId !== except) reserved += r.amount;
    while (m.has(next.toString()) && m.get(next.toString())!.paymentId !== except) next++;
    return { ledgerNonce: acct.nonce, next, spendable: acct.balance - reserved, depth: m.size };
  }

  // ── the checks ──
  /** Runs V1..V10; throws Rejection with exactly one reason. `settling` relaxes expiry by the post grace. */
  private async check(payload: PaymentPayload, req: PaymentRequirements, settling: boolean): Promise<Checked> {
    const d = this.d;
    // V1
    if (payload.x402Version !== X402_VERSION || req.scheme !== "exact" || payload.accepted?.scheme !== "exact") throw new Rejection("unsupported_scheme", "scheme must be exact, x402 v2");
    if (req.network !== X402_NETWORK || payload.accepted.network !== X402_NETWORK) throw new Rejection("unsupported_network", `network must be ${X402_NETWORK}`);
    // payload shape (V3 prerequisite, cheap)
    const p = ExactPayload.safeParse(payload.payload);
    if (!p.success) throw new Rejection("invalid_payload", `payload: ${p.error.issues[0]?.path.join(".")} ${p.error.issues[0]?.message}`);
    const ex = QuoteExtra.safeParse(req.extra);
    if (!ex.success) throw new Rejection("quote_mismatch", "requirements.extra is not a Turnstile quote");
    // V2: byte-for-byte equal to the issued requirements, unexpired, unconsumed
    const quote = await d.store.getQuote(ex.data.quoteId);
    if (!quote || !eq(withoutQuoteSig(quote.requirements), withoutQuoteSig(req)) || !eq(withoutQuoteSig(payload.accepted), withoutQuoteSig(req))) throw new Rejection("quote_mismatch", "requirements differ from the issued quote");
    const deadline = quote.expiresAt + (settling ? POST_GRACE_S : 0);
    if (this.nowS() > deadline) throw new Rejection(settling ? "quote_expired" : "quote_expired", `quote expired at ${quote.expiresAt}`);
    if (quote.consumed) throw new Rejection("quote_used", "quote already consumed");
    // V3
    const txBytes = unb64(p.data.tx);
    const tx = decodeQledgerTx(txBytes);
    if (!tx || tx.kind !== QLEDGER_KIND_TRANSFER || !tx.to) throw new Rejection("invalid_payload", "tx is not exactly one qledger transfer");
    if (Buffer.compare(Buffer.from(encodeQledgerTx(tx)), Buffer.from(txBytes)) !== 0) throw new Rejection("invalid_payload", "tx has trailing or non-canonical bytes");
    // V4
    if (!verifyQledgerTx(tx, d.chainId, d.rollupId)) throw new Rejection("invalid_signature", "qledger signature invalid for this chain and rollup");
    // V5
    const payer = accountIdHex(tx.publicKey);
    if (payer !== p.data.payer) throw new Rejection("payer_mismatch", "payer is not the account of the signing key");
    if (ex.data.payer && ex.data.payer !== payer) throw new Rejection("payer_mismatch", "quote is pinned to another payer");
    if (bytesToHexStr(tx.to) !== req.payTo) throw new Rejection("recipient_mismatch", "tx.to differs from payTo");
    if (tx.amount !== BigInt(req.amount)) throw new Rejection("amount_mismatch", "tx.amount differs from the quoted amount");
    if (tx.nonce.toString() !== p.data.nonce) throw new Rejection("invalid_payload", "payload.nonce differs from tx.nonce");
    // V8
    const paymentId = paymentIdOf(txBytes);
    const prior = await d.store.getPayment(paymentId);
    if (prior && !["voided", "skipped", "failed"].includes(prior.status)) throw new Rejection("duplicate_payment", "this payment was already seen");
    // V9
    if (await d.store.isBlocked(payer)) throw new Rejection("payer_blocked", "payer is on the equivocation blocklist");
    // V10 (D-19)
    const linked = await d.store.getLink(payer);
    if (linked) {
      if (linked.address !== p.data.buyer) throw new Rejection("buyer_unlinked", "account is linked to a different buyer address");
    } else {
      const ok = p.data.link && await verifyLink({ verify: d.verifyMessage, chainId: d.chainId, rollupId: d.rollupId, buyer: p.data.buyer, accountId: payer, link: p.data.link });
      if (!ok) throw new Rejection("buyer_unlinked", "no valid link from the buyer qor1 to this rollup account");
    }
    if (!(await d.hasKemKey(p.data.buyer))) throw new Rejection("buyer_no_kem_key", "buyer has no ML-KEM key in the chain registry");
    // V6 + V7 against effective state (replayed inbox + reservations), then RESERVE, with no await in between:
    // two concurrent payments of one buyer can never both claim the same nonce or the same balance.
    const eff = this.effective(payer, paymentId);
    if (tx.nonce !== eff.next || (ex.data.nonce !== undefined && ex.data.nonce !== tx.nonce.toString())) {
      throw new Rejection("nonce_mismatch", `expected nonce ${eff.next}, got ${tx.nonce}`, { expectedNonce: eff.next.toString() });
    }
    if (eff.spendable < tx.amount) throw new Rejection("insufficient_funds", `spendable ${eff.spendable} uqor < ${tx.amount}`);
    if (eff.depth >= (d.maxQueuePerPayer ?? 4) && !this.reservations.get(payer)?.has(tx.nonce.toString())) throw new Rejection("queue_full", "too many in-flight payments for this payer");
    const checked: Checked = { payload: p.data, txBytes, paymentId, payer, amount: tx.amount, nonce: tx.nonce, quote, extra: ex.data };
    this.reserve(checked);
    return checked;
  }

  private reserve(c: Checked) {
    const m = this.reservations.get(c.payer) ?? new Map<string, Reservation>();
    if (!m.has(c.nonce.toString())) m.set(c.nonce.toString(), { paymentId: c.paymentId, nonce: c.nonce, amount: c.amount, until: this.now() + (c.quote.expiresAt - this.nowS() + POST_GRACE_S + 5) * 1000 });
    this.reservations.set(c.payer, m);
  }
  private release(c: Checked) { this.reservations.get(c.payer)?.delete(c.nonce.toString()); }

  async verify(payload: PaymentPayload, req: PaymentRequirements): Promise<VerifyResponse> {
    const t0 = this.now();
    try {
      const c = await this.check(payload, req, false); // a verified payment holds its nonce and balance (reserved) until settled or expired
      if (this.d.log) ev(this.d.log, "verify.ok", { payer: c.payer, nonce: c.nonce.toString(), paymentId: c.paymentId, ms: this.now() - t0 });
      return { isValid: true, payer: c.payer };
    } catch (e) {
      if (!(e instanceof Rejection)) throw e;
      if (this.d.log) ev(this.d.log, "verify.reject", { reason: e.reason, ms: this.now() - t0 });
      return { isValid: false, invalidReason: e.reason, invalidMessage: e.message, ...(e.extra ? { extra: e.extra } : {}) };
    }
  }

  async settle(payload: PaymentPayload, req: PaymentRequirements): Promise<SettleResponse> {
    const t0 = this.now();
    const fail = (reason: InvalidReason, message: string, payer?: string, extra?: Record<string, unknown>): SettleResponse =>
      ({ success: false, errorReason: reason, errorMessage: message, payer, transaction: "", network: X402_NETWORK, ...(extra ? { extra } : {}) });
    // idempotency (T-15): a retried settle returns the first answer, never a second post
    const early = ExactPayload.safeParse(payload.payload);
    if (early.success) {
      const cached = await this.d.store.getSettled(paymentIdOf(unb64(early.data.tx)));
      if (cached) return { ...cached, extra: { ...(cached.extra ?? {}), idempotent: true } };
    }
    let c: Checked;
    try { c = await this.check(payload, req, true); } catch (e) {
      if (!(e instanceof Rejection)) throw e;
      return fail(e.reason, e.message, undefined, e.extra);
    }
    let done!: () => void;
    const mine = this.reservations.get(c.payer)!.get(c.nonce.toString())!;
    mine.settled = new Promise<void>((r) => { done = r; });
    try {
      // lower nonces of the same payer must be confirmed first (a skipped post is lost gas): wait for them
      const limit = this.now() + (this.d.waitPriorMs ?? 20_000);
      while (this.now() < limit && this.d.ledger.account(Buffer.from(c.payer, "hex")).nonce < c.nonce) {
        const lower = [...this.live(c.payer).values()].filter((r) => r.nonce < c.nonce);
        if (!lower.length) break;
        const pending = lower.find((r) => r.settled);
        await (pending ? Promise.race([pending.settled, new Promise((r) => setTimeout(r, 200))]) : new Promise((r) => setTimeout(r, 50)));
      }
      this.queueDepth++;
      try {
        return await this.serial(() => this.postAndConfirm(c, t0));
      } finally { this.queueDepth--; }
    } finally { this.release(c); done(); }
  }

  /** effective next nonce of an account (replayed inbox + reservations), for buyers that ask `/account/:id` */
  effectiveNonce(payerHex: string): bigint { return this.effective(payerHex).next; }

  /** Post a non-payment payload (sealed usage record) through the same single-writer queue. */
  serialPost(data: Uint8Array): Promise<PostResult> {
    return this.serial(async () => {
      const post = await this.d.poster.post(data);
      await this.d.ledger.confirmPost({ seq: post.seq, inboxAcc: post.inboxAcc, poster: post.poster, height: post.height, payload: data });
      return post;
    });
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.postChain.then(fn, fn);
    this.postChain = run.catch(() => undefined);
    return run;
  }

  private async postAndConfirm(c: Checked, t0: number): Promise<SettleResponse> {
    const d = this.d;
    const fail = (reason: InvalidReason, message: string, extra?: Record<string, unknown>): SettleResponse =>
      ({ success: false, errorReason: reason, errorMessage: message, payer: c.payer, transaction: "", network: X402_NETWORK, ...(extra ? { extra } : {}) });
    // 1. fresh effective state, just before posting: a wrong nonce / low balance would be skipped on chain
    await d.ledger.sync();
    const acct = d.ledger.account(Buffer.from(c.payer, "hex"));
    if (acct.nonce !== c.nonce) return fail("nonce_mismatch", `chain state nonce is ${acct.nonce}, payment has ${c.nonce}`, { expectedNonce: acct.nonce.toString() });
    if (acct.balance < c.amount) return fail("insufficient_funds", `balance ${acct.balance} < ${c.amount}`);
    // 2. never post an expired payment (TRD §10.7)
    if (this.nowS() > c.quote.expiresAt + POST_GRACE_S) return fail("payment_expired", "past quote expiry + grace; not posted");
    // 3. persist intent, then post
    if (!(await d.store.getLink(c.payer))) await d.store.putLink(c.payer, c.payload.buyer, c.payload.link!);
    await d.store.recordQueued({ id: c.paymentId, quoteId: c.quote.id, payer: c.payer, payTo: c.quote.requirements.payTo, nonce: c.nonce.toString(), amount: c.amount.toString(), txBytes: c.txBytes, status: "queued" });
    let post: PostResult;
    try {
      post = await d.poster.post(c.txBytes);
    } catch (e) {
      const msg = (e as Error).message;
      await d.store.recordFailed(c.paymentId, "failed", msg, true);
      if (d.log) ev(d.log, "settle.post_failed", { paymentId: c.paymentId, error: msg, ms: this.now() - t0 });
      return fail("post_failed", msg, { retryable: (e as PostError).retryable ?? false });
    }
    // 4. replay-confirm: did the chain actually apply it?
    const consistent = await d.ledger.confirmPost({ seq: post.seq, inboxAcc: post.inboxAcc, poster: post.poster, height: post.height, payload: c.txBytes });
    const after = d.ledger.account(Buffer.from(c.payer, "hex"));
    const executed = consistent && after.nonce === c.nonce + 1n;
    await d.store.recordPosted(c.paymentId, post, paymentIdOf(c.txBytes), c.txBytes.length, executed);
    if (!executed) {
      await d.store.recordFailed(c.paymentId, "skipped", "posted but not executed by replay", false);
      if (d.log) ev(d.log, "settle.not_executed", { tx: post.txHash, paymentId: c.paymentId, seq: post.seq });
      return fail("not_executed", "the post is on chain but replay shows it was skipped", { transaction: post.txHash, inboxSeq: String(post.seq) });
    }
    const res: SettleResponse = { success: true, payer: c.payer, transaction: post.txHash, network: X402_NETWORK, amount: c.amount.toString(),
      extra: { paymentId: c.paymentId, quoteId: c.quote.id, inboxSeq: String(post.seq), l1Height: post.height, executed: true, postMs: post.ms, feeUqor: post.feeUqor } };
    await d.store.putSettled(c.paymentId, res);
    if (d.log) ev(d.log, "settle.ok", { tx: post.txHash, paymentId: c.paymentId, payer: c.payer, nonce: c.nonce.toString(), seq: post.seq, feeUqor: post.feeUqor, postMs: post.ms, ms: this.now() - t0 });
    return res;
  }
}
