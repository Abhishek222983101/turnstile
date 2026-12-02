// Buyer side of `batch-settlement` sessions (D-03). open(): fund a fresh session account on chain, link it to the buyer's qor1 (so answers
// seal to the buyer's registry key), verify the seller's signed terms. fetch(): one signed voucher per call, no chain round trip.
// close(): the seller redeems the last voucher. The buyer's exposure is exactly what it funded.
import { createHash } from "node:crypto";
import { qledgerKeypairFromSeed, signQledgerTx, encodeQledgerTx } from "@qorechain/rdk";
import { connectRoleTx, l2Account, requestHashOf } from "@turnstile/core";
import { chainVerifier, openAnswer, signLink, signVoucher } from "@turnstile/x402-qorechain";
import type { Buyer, PaidResult } from "./buyer.ts";
import { PaymentFailed } from "./buyer.ts";

export interface SessionTerms { sessionId: string; sessionAccount: string; payTo: string; creditLimitUqor: string; redeemEveryUqor: string; priceUqor: string; epoch: number; epochNonce: string; expiresAt: number; sellerSig: string }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");

export class BuyerSession {
  private constructor(readonly buyer: Buyer, readonly sellerBase: string, readonly slug: string, readonly sellerAddress: string, readonly account: { publicKey: Uint8Array; secretKey: Uint8Array; accountId: Uint8Array },
    public terms: SessionTerms, public state: { epoch: number; epochNonce: bigint; cumulative: bigint; calls: number }, readonly fundTx: string) {}

  static async open(buyer: Buyer, sellerBase: string, slug: string, o: { creditUqor: bigint; onStep?: (s: string, detail?: Record<string, unknown>) => void }): Promise<BuyerSession> {
    const c = buyer.cfg, step = o.onStep ?? (() => {});
    const cat = (await (await fetch(`${sellerBase}/v1/catalogue`)).json()) as { sellers: { slug: string; seller: string; payTo: string }[] };
    const s = cat.sellers.find((x) => x.slug === slug); if (!s) throw new Error(`seller ${slug} not in the catalogue`);
    // 1. a fresh session account (deterministic from the buyer's rollup seed, unique per session)
    const seed = createHash("sha256").update(`${buyer.key.l2Seed}|turnstile/session/v1|${slug}|${Date.now()}`).digest();
    const account = qledgerKeypairFromSeed(seed); const accHex = hex(account.accountId);
    // 2. fund it from the buyer's main rollup account, posted with the buyer's own L1 key
    const main = (await (await fetch(`${c.facilitatorUrl}/account/${buyer.account.accountIdHex}`)).json()) as { nonce: string };
    const fund = signQledgerTx({ chainId: c.chainId, rollupId: c.rollupId, secretKey: buyer.account.secretKey, publicKey: buyer.account.publicKey, nonce: BigInt(main.nonce), amount: o.creditUqor, to: account.accountId });
    const t0 = Date.now();
    const res = await (await connectRoleTx(buyer.key)).postRollupData({ rollupId: c.rollupId, data: encodeQledgerTx(fund) }, { fee: "auto" });
    if (res.code !== 0) throw new Error(`funding the session failed (code ${res.code})`);
    step("funded", { tx: res.transactionHash, ms: Date.now() - t0, amountUqor: o.creditUqor.toString() });
    // 3. wait until the rollup has applied it (the facilitator replays the inbox)
    for (let i = 0; i < 30; i++) {
      const a = (await (await fetch(`${c.facilitatorUrl}/account/${accHex}`)).json()) as { balance: string };
      if (BigInt(a.balance) >= o.creditUqor) break;
      if (i === 29) throw new Error("the funding transfer was not applied in time");
      await sleep(2000);
    }
    // 4. link and open
    const link = signLink(buyer.identity, c.chainId, c.rollupId, accHex);
    const r = await fetch(`${sellerBase}/v1/session/${slug}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sessionAccount: accHex, payer: buyer.account.accountIdHex, buyer: buyer.key.address, link, creditUqor: o.creditUqor.toString() }) });
    const j = (await r.json()) as SessionTerms & { error?: { message: string } };
    if (!r.ok) throw new PaymentFailed(r.status, j);
    // 5. the terms must be signed by the seller's chain key
    const { sellerSig, ...rest } = j;
    const canon = (await import("@turnstile/core")).canonicalJson;
    await chainVerifier(c.restUrl)({ chainId: c.chainId, signer: s.seller, data: canon(rest), signature: JSON.parse(Buffer.from(sellerSig, "base64").toString("utf8")) });
    step("opened", { sessionId: j.sessionId, creditLimitUqor: j.creditLimitUqor, priceUqor: j.priceUqor });
    return new BuyerSession(buyer, sellerBase, slug, s.seller, account, j, { epoch: j.epoch, epochNonce: BigInt(j.epochNonce), cumulative: 0n, calls: 0 }, res.transactionHash);
  }

  async fetch(path: string, retry = true): Promise<PaidResult & { session: { id: string; epoch: number; cumulative: string; calls: number } }> {
    const t0 = Date.now(), c = this.buyer.cfg, price = BigInt(this.terms.priceUqor);
    this.buyer.spend.check(price, this.sellerAddress);
    const next = this.state.cumulative + price;
    const voucher = signVoucher({ chainId: c.chainId, rollupId: c.rollupId, account: this.account, nonce: this.state.epochNonce, payTo: this.terms.payTo, cumulative: next });
    const url = this.sellerBase + path;
    const res = await fetch(url, { headers: { "x-turnstile-session": this.terms.sessionId, "x-turnstile-voucher": voucher } });
    const body = (await res.json().catch(() => null)) as null | { envelope?: string; payment?: { paymentId: string }; session?: { epoch: number; epochNonce: string; cumulativeUqor: string; calls: number }; error?: string; expectedCumulative?: string };
    if (res.status === 409 && retry && body?.session && (body.error === "amount_mismatch" || body.error === "voucher_not_cumulative" || body.error === "wrong_nonce")) {
      this.state = { epoch: body.session.epoch, epochNonce: BigInt(body.session.epochNonce), cumulative: BigInt(body.session.cumulativeUqor), calls: body.session.calls };
      return this.fetch(path, false);
    }
    if (res.status !== 200 || !body?.envelope || !body.payment) throw new PaymentFailed(res.status, body);
    const u = new URL(url);
    const plain = openAnswer({ chainId: c.chainId, envelope: body.envelope, keys: this.buyer.keys, quoteId: this.terms.sessionId, requestHash: requestHashOf("GET", u.pathname, u.search.replace(/^\?/, ""), new Uint8Array()), paymentId: body.payment.paymentId });
    this.buyer.spend.record(price);
    const sv = body.session!;
    this.state = { epoch: sv.epoch, epochNonce: BigInt(sv.epochNonce), cumulative: BigInt(sv.cumulativeUqor), calls: sv.calls };
    const ms = Date.now() - t0;
    return { status: 200, data: JSON.parse(new TextDecoder().decode(plain)), paid: { amountUqor: price.toString(), paymentId: body.payment.paymentId, quoteId: this.terms.sessionId, seller: this.sellerAddress, l1Tx: "", payer: this.terms.sessionAccount }, ms: { total: ms, challenge: 0, pay: ms },
      session: { id: this.terms.sessionId, epoch: sv.epoch, cumulative: sv.cumulativeUqor, calls: sv.calls } };
  }

  async close(): Promise<{ redeemedTx?: string; session: { calls: number; redeemedUqor: string } }> {
    const r = await fetch(`${this.sellerBase}/v1/session/${this.slug}/${this.terms.sessionId}/close`, { method: "POST" });
    const j = (await r.json()) as { session?: { calls: number; redeemedUqor: string }; redeemedTx?: string; error?: { message: string } };
    if (!r.ok || !j.session) throw new PaymentFailed(r.status, j);
    return { redeemedTx: j.redeemedTx, session: j.session };
  }

  /** Return whatever is left in the session account to the buyer's main rollup account (a transfer signed by the session key, posted with the
   *  buyer's own L1 key). Waits until the seller's redemption has been applied, so the transfer uses the account's current nonce. */
  async sweep(): Promise<{ amountUqor: string; tx?: string }> {
    const c = this.buyer.cfg, acc = hex(this.account.accountId);
    let info = { balance: "0", nonce: "0" };
    for (let i = 0; i < 25; i++) {
      info = (await (await fetch(`${c.facilitatorUrl}/account/${acc}`)).json()) as { balance: string; nonce: string };
      if (BigInt(info.nonce) >= this.state.epochNonce) break;   // the redemption(s) of this session are applied
      await sleep(2000);
    }
    const left = BigInt(info.balance);
    if (left === 0n) return { amountUqor: "0" };
    const t = signQledgerTx({ chainId: c.chainId, rollupId: c.rollupId, secretKey: this.account.secretKey, publicKey: this.account.publicKey, nonce: BigInt(info.nonce), amount: left, to: this.buyer.account.accountId });
    const res = await (await connectRoleTx(this.buyer.key)).postRollupData({ rollupId: c.rollupId, data: encodeQledgerTx(t) }, { fee: "auto" });
    if (res.code !== 0) throw new Error(`sweep failed (code ${res.code})`);
    return { amountUqor: left.toString(), tx: res.transactionHash };
  }

  /** close, then return unused credit */
  async closeAndSweep() { const closed = await this.close(); const swept = await this.sweep().catch((e) => ({ amountUqor: "0", error: String((e as Error).message) })); return { ...closed, swept }; }
}
