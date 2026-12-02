import { describe, expect, it } from "vitest";
import { QledgerLedger, executeQledger, qledgerKeypairFromSeed, bytesToHex } from "@qorechain/rdk";
import { signVoucher, verifyVoucher, type VoucherCheck } from "./voucher.ts";

const env = { chainId: "qorechain-diana", rollupId: "turnstile-test" };
const S = qledgerKeypairFromSeed("55".repeat(32)), SELLER = qledgerKeypairFromSeed("66".repeat(32)), OTHER = qledgerKeypairFromSeed("77".repeat(32));
const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
const base: VoucherCheck = { ...env, sessionAccount: hex(S.accountId), payTo: hex(SELLER.accountId), epochNonce: 0n, last: 0n, price: 2_000n, creditLimit: 10_000n };
const v = (cum: bigint, over: Partial<{ nonce: bigint; payTo: string; account: typeof S }> = {}) =>
  signVoucher({ ...env, account: over.account ?? S, nonce: over.nonce ?? 0n, payTo: over.payTo ?? hex(SELLER.accountId), cumulative: cum });

describe("voucher verification (real ML-DSA-44 signatures)", () => {
  it("accepts last + price", () => { const r = verifyVoucher(v(2_000n), base); expect(r.ok && r.cumulative).toBe(2_000n); });
  it("non-cumulative (same or lower amount) → voucher_not_cumulative", () => {
    expect(verifyVoucher(v(2_000n), { ...base, last: 2_000n })).toMatchObject({ ok: false, reason: "voucher_not_cumulative" });
    expect(verifyVoucher(v(1_000n), { ...base, last: 2_000n })).toMatchObject({ ok: false, reason: "voucher_not_cumulative" });
  });
  it("amount that is not exactly last + price → amount_mismatch with the expected value", () => {
    expect(verifyVoucher(v(5_000n), base)).toMatchObject({ ok: false, reason: "amount_mismatch", expectedCumulative: 2_000n });
  });
  it("over the credit limit → credit_exceeded", () => {
    expect(verifyVoucher(v(12_000n), { ...base, last: 10_000n, price: 2_000n })).toMatchObject({ ok: false, reason: "credit_exceeded" });
  });
  it("wrong payee / wrong account / wrong nonce / bad signature are each refused", () => {
    expect(verifyVoucher(v(2_000n, { payTo: hex(OTHER.accountId) }), base)).toMatchObject({ reason: "wrong_payee" });
    expect(verifyVoucher(v(2_000n, { account: OTHER }), base)).toMatchObject({ reason: "wrong_account" });
    expect(verifyVoucher(v(2_000n, { nonce: 3n }), base)).toMatchObject({ reason: "wrong_nonce" });
    const raw = Buffer.from(v(2_000n), "base64"); raw[raw.length - 3]! ^= 1;
    expect(verifyVoucher(raw.toString("base64"), base)).toMatchObject({ ok: false, reason: "bad_signature" });
  });
  it("two different vouchers at the same cumulative amount → equivocation", () => {
    const a = Buffer.from(v(2_000n), "base64"); const b = v(2_000n, { payTo: hex(SELLER.accountId) });
    const forged = Uint8Array.from(a); forged[forged.length - 1]! ^= 1; // differs from what the seller accepted
    expect(verifyVoucher(b, { ...base, last: 2_000n }, forged)).toMatchObject({ ok: false, reason: "equivocation" });
  });
  it("on chain: only the redeemed voucher executes; an older one posted later is a no-op", () => {
    const ledger = new QledgerLedger(); ledger.set(S.accountId, 1_000_000n, 0n);
    const entry = (b64: string, i: number) => ({ height: 10 + i, poster: "qor1poster", payload: Uint8Array.from(Buffer.from(b64, "base64")) });
    executeQledger(env, ledger, [entry(v(8_000n), 0)]);                 // redeem the latest (cumulative 8,000)
    expect(ledger.get(SELLER.accountId).balance).toBe(8_000n);
    executeQledger(env, ledger, [entry(v(4_000n), 1)]);                 // an older voucher, same nonce: skipped
    expect(ledger.get(SELLER.accountId).balance).toBe(8_000n);          // paid once, not twice
    expect(ledger.get(S.accountId)).toEqual({ balance: 992_000n, nonce: 1n });
    expect(bytesToHex(ledger.root()).length).toBe(64);
  });
});
