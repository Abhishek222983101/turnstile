// P4.1 — seller side of `batch-settlement` sessions. A call is served after a LOCAL voucher check (no chain round trip); the seller
// redeems the latest voucher with ONE inbox post per epoch. The seller's exposure is bounded by `redeemEvery` (it redeems as soon as the
// cumulative reaches it) and never exceeds `creditLimit`. State lives in a SessionStore (Neon in production).
import { signMessage } from "@qorechain/qoresign";
import { b64, canonicalJson, ev, requestHashOf, utf8, type Logger } from "@turnstile/core";
import { registryKemKey, sealAnswer, verifyVoucher, verifyLink, voucherId, type MessageSigner, type MessageVerifier, type VoucherReason } from "@turnstile/x402-qorechain";
import type { Request1 } from "./seller.ts";

export interface SessionRow {
  id: string; payer: string; sessionAccount: string; buyer: string; payTo: string;
  creditLimit: bigint; redeemEvery: bigint; price: bigint;
  epoch: number; epochNonce: bigint; cumulative: bigint; redeemed: bigint; calls: number;
  status: "open" | "closed" | "blocked"; expiresAt: number; lastVoucher?: Uint8Array;
}
export interface SessionStore {
  create(r: Omit<SessionRow, "id">): Promise<SessionRow>;
  get(id: string): Promise<SessionRow | undefined>;
  /** persist an accepted voucher and the new running state in one step */
  accept(r: SessionRow, v: { id: string; callIndex: number; requestHash: string; answerHash: string; bytes: Uint8Array }): Promise<void>;
  save(r: SessionRow): Promise<void>;
  /** one row per redeemed epoch, with the L1 transaction that carried it */
  redemption(r: { sessionId: string; epoch: number; voucherId: string; amount: bigint; tx: string; poster: string; bytes: number }): Promise<void>;
}
export interface SessionCfg {
  slug: string; chainId: string; rollupId: string; rest: string; payTo: string; identity: MessageSigner;
  priceUqor: bigint; maxCreditUqor: bigint; redeemEveryUqor: bigint; ttlS: number;
  store: SessionStore; log: Logger; poster: string;
  accountInfo: (idHex: string) => Promise<{ balance: bigint; nonce: bigint }>;
  verifyMessage: MessageVerifier;
  /** posts the voucher bytes into the rollup inbox with the seller's own L1 key */
  redeem: (bytes: Uint8Array) => Promise<{ tx: string }>;
  /** on-chain spending cap check for the declared payer account (AgentSpendCap via the facilitator); refuse the session if it says no */
  capCheck?: (payer: string, payTo: string, amountUqor: bigint) => Promise<{ ok: boolean; reason: string }>;
  now?: () => number;
}
export interface SessionTerms { sessionId: string; sessionAccount: string; payTo: string; creditLimitUqor: string; redeemEveryUqor: string; priceUqor: string; epoch: number; epochNonce: string; expiresAt: number; sellerSig: string }
export type CallOutcome =
  | { kind: "served"; sealed: { envelope: string; answerHash: string; mimeType: string }; paymentId: string; session: SessionView }
  | { kind: "refused"; status: number; reason: VoucherReason | string; message: string; expectedCumulative?: string; session?: SessionView }
  | { kind: "failed"; status: number; message: string };
export interface SessionView { id: string; epoch: number; epochNonce: string; cumulativeUqor: string; calls: number; redeemedUqor: string; redeemedTx?: string; status: string }

const view = (r: SessionRow, redeemedTx?: string): SessionView => ({ id: r.id, epoch: r.epoch, epochNonce: r.epochNonce.toString(), cumulativeUqor: r.cumulative.toString(), calls: r.calls, redeemedUqor: r.redeemed.toString(), redeemedTx, status: r.status });

export class SessionManager {
  private locks = new Map<string, Promise<unknown>>();
  constructor(readonly cfg: SessionCfg) {}
  private now() { return Math.floor((this.cfg.now ?? Date.now)() / 1000); }
  private serial<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const run = (this.locks.get(id) ?? Promise.resolve()).catch(() => undefined).then(fn);
    this.locks.set(id, run); return run;
  }

  async open(b: { sessionAccount: string; payer: string; buyer: string; link: string; creditUqor: string }): Promise<{ status: number; terms?: SessionTerms; error?: { code: string; message: string } }> {
    const c = this.cfg;
    if (!/^[0-9a-f]{64}$/.test(b.sessionAccount) || !/^[0-9a-f]{64}$/.test(b.payer)) return { status: 400, error: { code: "bad_account", message: "sessionAccount and payer must be 64 hex characters" } };
    const ok = await verifyLink({ verify: c.verifyMessage, chainId: c.chainId, rollupId: c.rollupId, buyer: b.buyer, accountId: b.sessionAccount, link: b.link });
    if (!ok) return { status: 403, error: { code: "bad_link", message: "the link signature (qor1 → session account) does not verify against the chain" } };
    let want: bigint; try { want = BigInt(b.creditUqor); } catch { return { status: 400, error: { code: "bad_credit", message: "creditUqor must be an integer" } }; }
    if (want <= 0n) return { status: 400, error: { code: "bad_credit", message: "creditUqor must be positive" } };
    if (c.capCheck) { const v = await c.capCheck(b.payer, c.payTo, c.priceUqor).catch(() => undefined); if (v && !v.ok) return { status: 403, error: { code: v.reason, message: `refused by the agent's on-chain spending cap (${v.reason})` } }; }
    const info = await c.accountInfo(b.sessionAccount);
    const credit = [want, info.balance, c.maxCreditUqor].reduce((a, x) => (x < a ? x : a));
    if (credit < c.priceUqor) return { status: 402, error: { code: "session_not_funded", message: `the session account holds ${info.balance} uqor on the rollup; fund it first (needs at least ${c.priceUqor})` } };
    const row = await c.store.create({ payer: b.payer, sessionAccount: b.sessionAccount, buyer: b.buyer, payTo: c.payTo, creditLimit: credit, redeemEvery: c.redeemEveryUqor < credit ? c.redeemEveryUqor : credit, price: c.priceUqor,
      epoch: 0, epochNonce: info.nonce, cumulative: 0n, redeemed: 0n, calls: 0, status: "open", expiresAt: this.now() + c.ttlS });
    const t = { sessionId: row.id, sessionAccount: row.sessionAccount, payTo: row.payTo, creditLimitUqor: row.creditLimit.toString(), redeemEveryUqor: row.redeemEvery.toString(), priceUqor: row.price.toString(), epoch: 0, epochNonce: row.epochNonce.toString(), expiresAt: row.expiresAt };
    const sellerSig = b64(utf8(JSON.stringify(signMessage({ chainId: c.chainId, signer: c.identity.signer, data: canonicalJson(t), classicalKey: c.identity.classicalKey, pqKey: c.identity.pqKey }))));
    ev(c.log, "session.opened", { session: row.id, slug: c.slug, credit: row.creditLimit.toString(), epochNonce: row.epochNonce.toString() });
    return { status: 200, terms: { ...t, sellerSig } };
  }

  call(sessionId: string, voucher: string, r: Request1, run: () => Promise<{ body: unknown; mimeType?: string }>): Promise<CallOutcome> {
    return this.serial(sessionId, () => this.callLocked(sessionId, voucher, r, run));
  }
  private async callLocked(sessionId: string, voucher: string, r: Request1, run: () => Promise<{ body: unknown; mimeType?: string }>): Promise<CallOutcome> {
    const c = this.cfg, t0 = Date.now();
    const s = await c.store.get(sessionId);
    if (!s) return { kind: "refused", status: 404, reason: "session_not_found", message: "no such session" };
    if (s.status !== "open") return { kind: "refused", status: 409, reason: `session_${s.status}`, message: `session is ${s.status}`, session: view(s) };
    if (this.now() > s.expiresAt) return { kind: "refused", status: 409, reason: "session_expired", message: "session expired; open a new one", session: view(s) };
    const v = verifyVoucher(voucher, { chainId: c.chainId, rollupId: c.rollupId, sessionAccount: s.sessionAccount, payTo: s.payTo, epochNonce: s.epochNonce, last: s.cumulative, price: s.price, creditLimit: s.creditLimit }, s.lastVoucher);
    if (!v.ok) {
      if (v.reason === "equivocation") { s.status = "blocked"; await c.store.save(s); ev(c.log, "session.blocked", { session: s.id, reason: "equivocation" }); }
      return { kind: "refused", status: v.reason === "equivocation" ? 409 : ["voucher_not_cumulative", "amount_mismatch", "wrong_nonce"].includes(v.reason) ? 409 : v.reason === "credit_exceeded" ? 402 : 400, reason: v.reason,
        message: `voucher refused: ${v.reason}`, expectedCumulative: v.expectedCumulative?.toString(), session: view(s) };
    }
    // work first, commit the voucher only if the answer exists: a failed answer never costs the buyer
    let answer: { body: unknown; mimeType?: string };
    try { answer = await run(); } catch (e) { return { kind: "failed", status: 502, message: `the answer failed (${(e as Error).message}); this voucher was not accepted` }; }
    const requestHash = requestHashOf(r.method, r.path, r.query, r.body);
    const pid = v.id;
    const mlkem = await registryKemKey(c.rest, s.buyer);
    const sealed = sealAnswer({ chainId: c.chainId, mlkemPublicKey: mlkem, plaintext: utf8(JSON.stringify(answer.body)), quoteId: s.id, requestHash, paymentId: pid });
    s.cumulative = v.cumulative; s.calls += 1; s.lastVoucher = v.bytes;
    let redeemedTx: string | undefined;
    const redeemNow = s.cumulative >= s.redeemEvery;
    const redeemBytes = v.bytes, redeemEpoch = s.epoch, redeemAmount = s.cumulative;
    await c.store.accept(s, { id: pid, callIndex: s.calls, requestHash, answerHash: sealed.answerHash, bytes: v.bytes });
    if (redeemNow) {
      // rotate first: the buyer's next voucher uses the next nonce, so no call waits for the chain
      s.redeemed += s.cumulative; s.epoch += 1; s.epochNonce += 1n; s.cumulative = 0n; s.lastVoucher = undefined;
      await c.store.save(s);
      void this.redeemBytes(s.id, redeemEpoch, redeemBytes, redeemAmount);
    }
    ev(c.log, "session.served", { session: s.id, call: s.calls, cumulative: redeemAmount.toString(), redeem: redeemNow, ms: Date.now() - t0 });
    return { kind: "served", sealed: { ...sealed, mimeType: answer.mimeType ?? "application/json" }, paymentId: pid, session: view(s, redeemedTx) };
  }

  private async redeemBytes(sessionId: string, epoch: number, bytes: Uint8Array, amount: bigint) {
    const c = this.cfg;
    try {
      const t0 = Date.now();
      const { tx } = await c.redeem(bytes);
      await c.store.redemption({ sessionId, epoch, voucherId: voucherId(bytes), amount, tx, poster: c.poster, bytes: bytes.length });
      ev(c.log, "session.redeemed", { session: sessionId, epoch, amountUqor: amount.toString(), tx, ms: Date.now() - t0 });
    } catch (e) { ev(c.log, "session.redeem_failed", { session: sessionId, epoch, error: (e as Error).message }); }
  }

  /** Redeem whatever is outstanding and close. Idempotent. */
  close(sessionId: string): Promise<{ status: number; session?: SessionView; redeemedTx?: string; error?: { code: string; message: string } }> {
    return this.serial(sessionId, async () => {
      const s = await this.cfg.store.get(sessionId);
      if (!s) return { status: 404, error: { code: "session_not_found", message: "no such session" } };
      let tx: string | undefined;
      if (s.cumulative > 0n && s.lastVoucher) {
        try {
          const r = await this.cfg.redeem(s.lastVoucher); tx = r.tx;
          await this.cfg.store.redemption({ sessionId: s.id, epoch: s.epoch, voucherId: voucherId(s.lastVoucher), amount: s.cumulative, tx: r.tx, poster: this.cfg.poster, bytes: s.lastVoucher.length });
          s.redeemed += s.cumulative; s.epoch += 1; s.epochNonce += 1n; s.cumulative = 0n; s.lastVoucher = undefined;
        } catch (e) { return { status: 502, error: { code: "redeem_failed", message: (e as Error).message.slice(0, 200) } }; }
      }
      s.status = "closed"; await this.cfg.store.save(s);
      return { status: 200, session: view(s, tx), redeemedTx: tx };
    });
  }
  async get(id: string) { const s = await this.cfg.store.get(id); return s ? view(s) : undefined; }
}
