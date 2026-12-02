import { describe, expect, it } from "vitest";
import type { PaymentRequirements } from "@x402/core/types";
import { signQuote, verifyQuote, quoteFromRequirements, QuoteError, type QuoteInput, parseQuoteSig } from "./quote.ts";
import { signLink, verifyLink } from "./link.ts";
import { testIdentity, testAccount } from "./testing.ts";

const CHAIN = "qorechain-diana";
const seller = testIdentity(0), other = testIdentity(1), buyer = testIdentity(2);
const payTo = testAccount(1).accountIdHex;
const now = 1_800_000_000;

function make(): { req: PaymentRequirements; q: QuoteInput } {
  const q: QuoteInput = { quoteId: "0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b", requestHash: "ab".repeat(32), scheme: "exact", network: "cosmos:qorechain-diana",
    amount: "50000", asset: "uqor", payTo, maxTimeoutSeconds: 60, expiresAt: now + 60, rollupId: "turnstile-1" };
  const quoteSig = signQuote(q, seller.who, CHAIN);
  const req: PaymentRequirements = { scheme: q.scheme, network: q.network, asset: q.asset, amount: q.amount, payTo: q.payTo, maxTimeoutSeconds: q.maxTimeoutSeconds,
    extra: { rollupId: q.rollupId, chainId: CHAIN, quoteId: q.quoteId, requestHash: q.requestHash, facilitator: "https://f.example", facilitatorFee: "0",
      sealTo: "registry", seller: seller.address, quoteSig, expiresAt: q.expiresAt } };
  return { req, q };
}
const opts = { verify: seller.verifier, chainId: CHAIN, now };
const clone = (r: PaymentRequirements): PaymentRequirements => JSON.parse(JSON.stringify(r));

describe("quote: ML-DSA-87 sign / verify against the seller's key", () => {
  it("signs and verifies; signature is hybrid with a PQ part", async () => {
    const { req } = make();
    expect(parseQuoteSig((req.extra as { quoteSig: string }).quoteSig).signatureType).toBe("ml-dsa-87-hybrid");
    const q = await verifyQuote(req, opts);
    expect(q.seller).toBe(seller.address);
    expect(quoteFromRequirements(req).amount).toBe("50000");
  });

  // one tamper test per signed field (TRD §10.3: the 10 signed fields)
  const tampers: [string, (r: PaymentRequirements) => void][] = [
    ["quoteId", (r) => { (r.extra as any).quoteId = "0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c"; }],
    ["requestHash", (r) => { (r.extra as any).requestHash = "cd".repeat(32); }],
    ["scheme", (r) => { r.scheme = "batch-settlement"; }],
    ["network", (r) => { r.network = "cosmos:other-chain" as any; }],
    ["amount", (r) => { r.amount = "1"; }],
    ["asset", (r) => { r.asset = "uatom"; }],
    ["payTo", (r) => { r.payTo = testAccount(2).accountIdHex; }],
    ["maxTimeoutSeconds", (r) => { r.maxTimeoutSeconds = 3600; }],
    ["expiresAt", (r) => { (r.extra as any).expiresAt = now + 99999; }],
    ["rollupId", (r) => { (r.extra as any).rollupId = "other-rollup"; }],
  ];
  for (const [field, mutate] of tampers) {
    it(`tamper ${field} -> rejected`, async () => {
      const { req } = make(); const t = clone(req); mutate(t);
      await expect(verifyQuote(t, opts)).rejects.toBeInstanceOf(QuoteError);
    });
  }
  it("signature from a different key (not the seller's on-chain key) -> rejected", async () => {
    const { req } = make();
    await expect(verifyQuote(req, { ...opts, verify: other.verifier })).rejects.toMatchObject({ reason: "quote_signature_invalid" });
  });
  it("seller field swapped to another address -> rejected", async () => {
    const { req } = make(); const t = clone(req); (t.extra as any).seller = other.address;
    await expect(verifyQuote(t, opts)).rejects.toMatchObject({ reason: "quote_signature_invalid" });
  });
  it("expired quote -> quote_expired", async () => {
    const { req } = make();
    await expect(verifyQuote(req, { ...opts, now: now + 61 })).rejects.toMatchObject({ reason: "quote_expired" });
  });
  it("payTo not the registered payTo -> recipient_mismatch", async () => {
    const { req } = make();
    await expect(verifyQuote(req, { ...opts, expectPayTo: testAccount(2).accountIdHex })).rejects.toMatchObject({ reason: "recipient_mismatch" });
  });
});

describe("D-19 buyer link", () => {
  const acct = testAccount(3).accountIdHex;
  it("link by the buyer for the account verifies", async () => {
    const link = signLink(buyer.who, CHAIN, "turnstile-1", acct);
    expect(await verifyLink({ verify: buyer.verifier, chainId: CHAIN, rollupId: "turnstile-1", buyer: buyer.address, accountId: acct, link })).toBe(true);
  });
  it("link signed by another qor1 is rejected", async () => {
    const link = signLink(other.who, CHAIN, "turnstile-1", acct);
    expect(await verifyLink({ verify: buyer.verifier, chainId: CHAIN, rollupId: "turnstile-1", buyer: buyer.address, accountId: acct, link })).toBe(false);
  });
  it("link for another account / rollup is rejected", async () => {
    const link = signLink(buyer.who, CHAIN, "turnstile-1", acct);
    expect(await verifyLink({ verify: buyer.verifier, chainId: CHAIN, rollupId: "turnstile-1", buyer: buyer.address, accountId: testAccount(4).accountIdHex, link })).toBe(false);
    expect(await verifyLink({ verify: buyer.verifier, chainId: CHAIN, rollupId: "turnstile-2", buyer: buyer.address, accountId: acct, link })).toBe(false);
  });
});
