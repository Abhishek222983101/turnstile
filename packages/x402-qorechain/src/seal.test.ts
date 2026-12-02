import { describe, expect, it } from "vitest";
import { sealAnswer, openAnswer, sealKeysFromMnemonic, sealUsageRecord, openUsageRecord } from "./seal.ts";
import { testIdentity } from "./testing.ts";
import { utf8, sha256Hex } from "@turnstile/core";

const CHAIN = "qorechain-diana";
const buyer = sealKeysFromMnemonic(testIdentity(2).mnemonic), other = sealKeysFromMnemonic(testIdentity(1).mnemonic), seller = sealKeysFromMnemonic(testIdentity(0).mnemonic);
const ids = { quoteId: "0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b", requestHash: "ab".repeat(32), paymentId: "cd".repeat(32) };

describe("sealed answers (QoreSeal ML-KEM-1024, mlkem mode)", () => {
  const plaintext = utf8(JSON.stringify({ score: 87, reasons: ["bonded", "anchored"] }));
  const { envelope, answerHash } = sealAnswer({ chainId: CHAIN, mlkemPublicKey: buyer.mlkemPublicKey, plaintext, ...ids });
  it("opens with the buyer's keys; answerHash = sha256(plaintext)", () => {
    expect(envelope.startsWith("qoreseal:")).toBe(true);
    expect(new TextDecoder().decode(openAnswer({ chainId: CHAIN, envelope, keys: buyer, ...ids }))).toContain("\"score\":87");
    expect(answerHash).toBe(sha256Hex(plaintext));
  });
  it("another key cannot open it (E-27)", () => {
    expect(() => openAnswer({ chainId: CHAIN, envelope, keys: other, ...ids })).toThrow();
  });
  it("wrong aad (other payment / quote / request) cannot open it", () => {
    expect(() => openAnswer({ chainId: CHAIN, envelope, keys: buyer, ...ids, paymentId: "ee".repeat(32) })).toThrow();
    expect(() => openAnswer({ chainId: CHAIN, envelope, keys: buyer, ...ids, quoteId: "0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c" })).toThrow();
    expect(() => openAnswer({ chainId: CHAIN, envelope, keys: buyer, ...ids, requestHash: "00".repeat(32) })).toThrow();
  });
  it("a flipped ciphertext character cannot open", () => {
    const i = envelope.length - 6, c = envelope[i] === "A" ? "B" : "A";
    expect(() => openAnswer({ chainId: CHAIN, envelope: envelope.slice(0, i) + c + envelope.slice(i + 1), keys: buyer, ...ids })).toThrow();
  });
});

describe("sealed usage record", () => {
  const record = { v: 1 as const, ...ids, answerHash: "11".repeat(32), payer: "22".repeat(32), payTo: "33".repeat(32), amount: "50000", at: 1_800_000_000 };
  it("fits one post (≤ 6,144 B) and opens for buyer and seller, not for others", () => {
    const env = sealUsageRecord({ chainId: CHAIN, buyerKey: buyer.mlkemPublicKey, sellerKey: seller.mlkemPublicKey, record });
    expect(env.length).toBeLessThanOrEqual(6144);
    expect(openUsageRecord({ chainId: CHAIN, envelope: env, keys: buyer, ...ids })).toEqual(record);
    expect(openUsageRecord({ chainId: CHAIN, envelope: env, keys: seller, ...ids })).toEqual(record);
    expect(() => openUsageRecord({ chainId: CHAIN, envelope: env, keys: other, ...ids })).toThrow();
  });
});
