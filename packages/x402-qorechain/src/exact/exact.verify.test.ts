import { describe, expect, it } from "vitest";
import { signQledgerTx, encodeQledgerTx } from "@qorechain/rdk";
import { b64 } from "@turnstile/core";
import { harness, CHAIN, ROLLUP } from "./harness.ts";
import { signLink } from "../link.ts";
import { testAccount } from "../testing.ts";

const reason = async (p: Promise<{ isValid: boolean; invalidReason?: string }>) => { const r = await p; return r.isValid ? "OK" : r.invalidReason; };

describe("exact facilitator: V1..V10 (real ML-DSA keys, in-memory chain)", () => {
  it("valid payment verifies, settles, and replay confirms it executed", async () => {
    const h = await harness();
    const req = h.quote();
    const p = await h.payload(req);
    expect(await h.fac.verify(p, req)).toMatchObject({ isValid: true });
    const s = await h.fac.settle(p, req);
    expect(s).toMatchObject({ success: true, network: "cosmos:qorechain-diana", amount: "50000" });
    expect(s.transaction).toMatch(/^[A-F0-9]{64}$/);
    expect(h.eff.account(h.A.accountId)).toEqual({ balance: 950_000n, nonce: 1n });
    expect(h.eff.account(h.payTo.accountId).balance).toBe(50_000n);
    expect(h.store.payments.size).toBe(1);
    expect([...h.store.payments.values()][0]!.status).toBe("posted");
  });

  it("V1 unsupported scheme / network", async () => {
    const h = await harness(); const req = h.quote(); const p = await h.payload(req);
    expect(await reason(h.fac.verify({ ...p, accepted: { ...p.accepted, scheme: "upto" } }, { ...req, scheme: "upto" }))).toBe("unsupported_scheme");
    expect(await reason(h.fac.verify({ ...p, x402Version: 1 }, req))).toBe("unsupported_scheme");
    expect(await reason(h.fac.verify({ ...p, accepted: { ...p.accepted, network: "eip155:1" as any } }, { ...req, network: "eip155:1" as any }))).toBe("unsupported_network");
  });

  it("V2 quote: unknown / altered requirements -> quote_mismatch, expired -> quote_expired", async () => {
    const h = await harness(); const req = h.quote(); const p = await h.payload(req);
    const altered = { ...req, amount: "49999" };
    expect(await reason(h.fac.verify({ ...p, accepted: altered }, altered))).toBe("quote_mismatch");
    const other = h.quote(); // a payload built for `req`, presented against another issued quote
    expect(await reason(h.fac.verify(p, other))).toBe("quote_mismatch");
    const ghost = { ...req, extra: { ...req.extra, quoteId: "0198a1b2-c3d4-7e5f-8a9b-000000000000" } };
    expect(await reason(h.fac.verify({ ...p, accepted: ghost }, ghost))).toBe("quote_mismatch"); // never issued
  });

  it("V2 expired quote", async () => {
    const h = await harness(); const req = h.quote(); const p = await h.payload(req);
    h.advance(61_000);
    expect(await reason(h.fac.verify(p, req))).toBe("quote_expired");
  });

  it("V3 malformed payload / not a transfer", async () => {
    const h = await harness(); const req = h.quote();
    const p = await h.payload(req);
    expect(await reason(h.fac.verify({ ...p, payload: { ...p.payload, tx: b64(new Uint8Array(100)) } }, req))).toBe("invalid_payload");
    expect(await reason(h.fac.verify({ ...p, payload: { nonce: "0" } }, req))).toBe("invalid_payload");
    const w = signQledgerTx({ chainId: CHAIN, rollupId: ROLLUP, secretKey: h.A.secretKey, publicKey: h.A.publicKey, nonce: 0, amount: 50_000, recipient: h.buyer.address });
    expect(await reason(h.fac.verify({ ...p, payload: { ...p.payload, tx: b64(encodeQledgerTx(w)) } }, req))).toBe("invalid_payload"); // withdraw, not transfer
  });

  it("V4 invalid signature (flipped byte, wrong rollup)", async () => {
    const h = await harness(); const req = h.quote(); const p = await h.payload(req);
    const raw = Buffer.from(p.payload.tx as string, "base64"); raw[raw.length - 5]! ^= 1;
    expect(await reason(h.fac.verify({ ...p, payload: { ...p.payload, tx: raw.toString("base64") } }, req))).toBe("invalid_signature");
    const wrong = signQledgerTx({ chainId: CHAIN, rollupId: "another-rollup", secretKey: h.A.secretKey, publicKey: h.A.publicKey, nonce: 0, amount: 50_000, to: h.payTo.accountId });
    expect(await reason(h.fac.verify({ ...p, payload: { ...p.payload, tx: b64(encodeQledgerTx(wrong)) } }, req))).toBe("invalid_signature"); // TH-03 cross-rollup replay
  });

  it("V5 bad binding: amount, recipient, payer", async () => {
    const h = await harness(); const req = h.quote();
    expect(await reason(h.fac.verify(h.rawPayload(req, h.A, { nonce: 0, amount: 1 }), req))).toBe("amount_mismatch");
    expect(await reason(h.fac.verify(h.rawPayload(req, h.A, { nonce: 0, amount: 50_000, to: h.B.accountIdHex }), req))).toBe("recipient_mismatch");
    const p = h.rawPayload(req, h.A, { nonce: 0, amount: 50_000 });
    expect(await reason(h.fac.verify({ ...p, payload: { ...p.payload, payer: h.B.accountIdHex } }, req))).toBe("payer_mismatch");
  });

  it("V6 wrong nonce (future and past) -> nonce_mismatch with expectedNonce", async () => {
    const h = await harness(); const req = h.quote();
    const r = await h.fac.verify(h.rawPayload(req, h.A, { nonce: 3, amount: 50_000 }), req);
    expect(r).toMatchObject({ isValid: false, invalidReason: "nonce_mismatch", extra: { expectedNonce: "0" } });
    const p = await h.payload(req); await h.fac.settle(p, req); // nonce 0 used
    const req2 = h.quote("40000");
    expect(await reason(h.fac.verify(h.rawPayload(req2, h.A, { nonce: 0, amount: 40_000 }), req2))).toBe("nonce_mismatch"); // past nonce
  });

  it("V7 low balance (incl. pending reservations)", async () => {
    const h = await harness({ balance: 120_000n });
    const r1 = h.quote("50000"), r2 = h.quote("50000"), r3 = h.quote("50000");
    expect(await reason(h.fac.verify(h.rawPayload(r1, h.A, { nonce: 0, amount: 50_000 }), r1))).toBe("OK");
    expect(await reason(h.fac.verify(h.rawPayload(r2, h.A, { nonce: 1, amount: 50_000 }), r2))).toBe("OK"); // 100k of 120k reserved
    expect(await reason(h.fac.verify(h.rawPayload(r3, h.A, { nonce: 2, amount: 50_000 }), r3))).toBe("insufficient_funds");
    const poor = h.quote("5000000");
    expect(await reason(h.fac.verify(h.rawPayload(poor, h.B, { nonce: 0, amount: 5_000_000 }), poor))).toBe("insufficient_funds");
  });

  it("V8 replay: same payment after settle -> quote_used; same tx under a fresh quote -> duplicate_payment", async () => {
    const h = await harness(); const req = h.quote(); const p = await h.payload(req);
    expect((await h.fac.settle(p, req)).success).toBe(true);
    expect(await reason(h.fac.verify(p, req))).toBe("quote_used");
    const fresh = h.quote();
    const again = { ...p, accepted: fresh };
    expect(await reason(h.fac.verify(again, fresh))).toBe("duplicate_payment");
    expect(h.poster.posts.length).toBe(1);
  });

  it("settle is idempotent: a retried /settle returns the first result and posts nothing", async () => {
    const h = await harness(); const req = h.quote(); const p = await h.payload(req);
    const a = await h.fac.settle(p, req), b = await h.fac.settle(p, req);
    expect(b.transaction).toBe(a.transaction);
    expect(b.extra).toMatchObject({ idempotent: true });
    expect(h.poster.posts.length).toBe(1);
  });

  it("V9 blocked payer", async () => {
    const h = await harness(); h.store.blocked.add(h.A.accountIdHex);
    const req = h.quote(); expect(await reason(h.fac.verify(await h.payload(req), req))).toBe("payer_blocked");
  });

  it("V10 buyer link (D-19): missing, by another qor1, by the right qor1; no KEM key", async () => {
    const h = await harness(); const req = h.quote();
    const none = await h.payload(req, h.client(h.A, { link: false }));
    expect(await reason(h.fac.verify(none, req))).toBe("buyer_unlinked");
    const forged = await h.payload(req, h.client(h.A, { buyerId: h.stranger })); // stranger signs a link, buyer field says buyer
    expect(await reason(h.fac.verify(forged, req))).toBe("buyer_unlinked");
    const claim = await h.payload(req, h.client(h.A, { buyerAddr: h.stranger.address, buyerId: h.stranger })); // stranger links A to itself: valid link but no KEM key
    expect(await reason(h.fac.verify(claim, req))).toBe("buyer_no_kem_key");
    const ok = await h.payload(req, h.client(h.A));
    expect(await reason(h.fac.verify(ok, req))).toBe("OK");
  });

  it("TH-27: once a link is recorded the account cannot be re-linked to another qor1", async () => {
    const h = await harness(); h.kem.add(h.stranger.address);
    const req = h.quote(); const p = await h.payload(req);
    expect((await h.fac.settle(p, req)).success).toBe(true); // records buyer link for A
    const req2 = h.quote();
    const hijack = await h.payload(req2, h.client(h.A, { buyerAddr: h.stranger.address, buyerId: h.stranger }));
    expect(await reason(h.fac.verify(hijack, req2))).toBe("buyer_unlinked");
  });

  it("expired between verify and settle -> payment_expired, nothing posted", async () => {
    const h = await harness(); const req = h.quote(); const p = await h.payload(req);
    expect((await h.fac.verify(p, req)).isValid).toBe(true);
    h.advance(61_000 + 30_000);
    const s = await h.fac.settle(p, req);
    expect(s).toMatchObject({ success: false, errorReason: "quote_expired" });
    expect(h.poster.posts.length).toBe(0);
  });

  it("state moved between verify and settle (buyer posted its own tx at that nonce) -> nonce_mismatch, nothing posted", async () => {
    const h = await harness(); const req = h.quote(); const p = await h.payload(req);
    expect((await h.fac.verify(p, req)).isValid).toBe(true);
    const own = signQledgerTx({ chainId: CHAIN, rollupId: ROLLUP, secretKey: h.A.secretKey, publicKey: h.A.publicKey, nonce: 0, amount: 1, to: testAccount(7).accountId });
    h.chain.add("qor1buyerself", encodeQledgerTx(own)); // direct inbox post (TH-09 self-post)
    const s = await h.fac.settle(p, req);
    expect(s).toMatchObject({ success: false, errorReason: "nonce_mismatch" });
    expect(h.poster.posts.length).toBe(0);
  });

  it("chain refusal -> post_failed, quote and nonce released, retry works", async () => {
    const h = await harness(); const req = h.quote(); const p = await h.payload(req);
    h.poster.failNext = "insufficient fee";
    const s = await h.fac.settle(p, req);
    expect(s).toMatchObject({ success: false, errorReason: "post_failed", errorMessage: "insufficient fee" });
    expect(h.store.quotes.get((req.extra as any).quoteId)!.consumed).toBe(false);
    const s2 = await h.fac.settle(p, req);
    expect(s2.success).toBe(true);
  });
});
