// Neon-backed FacilitatorStore: T-03 quotes (read, consume), T-04 payments, T-08 inbox_posts, T-15 idempotency, T-19 buyer_links.
import { createHash } from "node:crypto";
import { db, quotes, payments, inboxPosts, idempotencyKeys, buyerLinks, sessions, sql, eq, and } from "@turnstile/db";
import type { PaymentRequirements, SettleResponse } from "@x402/core/types";
import type { FacilitatorStore, PaymentRow, PostResult, StoredQuote } from "@turnstile/x402-qorechain";

const buf = (hex: string) => Buffer.from(hex, "hex");
const hex = (b: Buffer | Uint8Array) => Buffer.from(b).toString("hex");

export class NeonStore implements FacilitatorStore {
  private d;
  constructor(url: string, private rollupId: string) { this.d = db(url); }

  async getQuote(id: string): Promise<StoredQuote | undefined> {
    const [r] = await this.d.select().from(quotes).where(eq(quotes.id, id)).limit(1);
    if (!r) return undefined;
    const req = r.requirements as PaymentRequirements;
    return { id: r.id, requirements: req, expiresAt: Math.floor(r.expiresAt.getTime() / 1000), consumed: r.consumedAt !== null, sellerPayTo: req.payTo };
  }
  async getPayment(paymentId: string): Promise<PaymentRow | undefined> {
    const [r] = await this.d.select().from(payments).where(eq(payments.id, buf(paymentId))).limit(1);
    if (!r) return undefined;
    return { id: paymentId, quoteId: r.quoteId, payer: hex(r.payer), payTo: hex(r.payTo), nonce: String(r.nonce), amount: String(r.amountUqor), txBytes: r.txBytes, status: r.status, error: r.error ?? undefined };
  }
  async getLink(accountId: string) {
    const [r] = await this.d.select({ address: buyerLinks.address }).from(buyerLinks).where(eq(buyerLinks.accountId, buf(accountId))).limit(1);
    return r;
  }
  async putLink(accountId: string, address: string, link: string) {
    // first link per account wins and is never updated (D-19, TH-27)
    await this.d.insert(buyerLinks).values({ accountId: buf(accountId), address, linkSig: JSON.parse(Buffer.from(link, "base64").toString("utf8")) }).onConflictDoNothing();
  }
  async isBlocked(payer: string) {
    const r = await this.d.select({ id: sessions.id }).from(sessions).where(and(eq(sessions.payer, buf(payer)), eq(sessions.status, "blocked"))).limit(1);
    return r.length > 0;
  }
  async recordQueued(row: PaymentRow) {
    const upd = await this.d.update(quotes).set({ consumedAt: sql`now()` }).where(and(eq(quotes.id, row.quoteId), sql`${quotes.consumedAt} is null`)).returning({ id: quotes.id });
    if (!upd.length) throw new Error("quote already consumed");
    await this.d.insert(payments).values({ id: buf(row.id), quoteId: row.quoteId, payer: buf(row.payer), payTo: buf(row.payTo), nonce: row.nonce, amountUqor: row.amount,
      txBytes: Buffer.from(row.txBytes), status: "queued" });
  }
  async recordPosted(paymentId: string, post: PostResult, payloadHash: string, bytes: number, applied: boolean) {
    const [p] = await this.d.insert(inboxPosts).values({ rollupId: this.rollupId, kind: "exact_payment", poster: post.poster, payloadHash: buf(payloadHash), bytes,
      l1Tx: post.txHash, l1Height: BigInt(post.height), inboxSeq: BigInt(post.seq), applied, feeUqor: post.feeUqor, status: "posted" }).returning({ id: inboxPosts.id });
    await this.d.update(payments).set({ status: "posted", postId: p!.id, updatedAt: sql`now()` }).where(eq(payments.id, buf(paymentId)));
  }
  async recordFailed(paymentId: string, status: "failed" | "skipped", error: string, release: boolean) {
    if (release) {
      const [p] = await this.d.delete(payments).where(eq(payments.id, buf(paymentId))).returning({ quoteId: payments.quoteId });
      if (p) await this.d.update(quotes).set({ consumedAt: null }).where(eq(quotes.id, p.quoteId));
    } else {
      await this.d.update(payments).set({ status, error: error.slice(0, 500), updatedAt: sql`now()` }).where(eq(payments.id, buf(paymentId)));
    }
  }
  async getSettled(paymentId: string) {
    const [r] = await this.d.select({ response: idempotencyKeys.response }).from(idempotencyKeys).where(eq(idempotencyKeys.key, `settle:${paymentId}`)).limit(1);
    return (r?.response ?? undefined) as SettleResponse | undefined;
  }
  async putSettled(paymentId: string, res: SettleResponse) {
    await this.d.insert(idempotencyKeys).values({ key: `settle:${paymentId}`, scope: "facilitator.settle", requestHash: createHash("sha256").update(buf(paymentId)).digest(), response: res }).onConflictDoNothing();
  }
  /** a non-payment post (sealed usage record, T-08 kind other) */
  async recordOtherPost(post: PostResult, payloadHash: string, bytes: number) {
    await this.d.insert(inboxPosts).values({ rollupId: this.rollupId, kind: "other", poster: post.poster, payloadHash: buf(payloadHash), bytes, l1Tx: post.txHash,
      l1Height: BigInt(post.height), inboxSeq: BigInt(post.seq), applied: false, feeUqor: post.feeUqor, status: "posted" });
  }
}
