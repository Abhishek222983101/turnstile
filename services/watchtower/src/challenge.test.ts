import { describe, expect, it } from "vitest";
import { QledgerLedger, executeQledger, qledgerKeypairFromSeed, signQledgerTx, encodeQledgerTx, qledgerAccumulate, inboxRangeHash, EMPTY_INBOX_ACC, bytesToHex } from "@qorechain/rdk";
import { buildFraudCase } from "./challenge.ts";

// P3.2 acceptance: a forged batch is judged fraud by the chain's own decision procedure; an honest one is not.
const env = { chainId: "qorechain-diana", rollupId: "turnstile-test" };
const A = qledgerKeypairFromSeed("33".repeat(32)), B = qledgerKeypairFromSeed("44".repeat(32));
const parent = new QledgerLedger(); parent.set(A.accountId, 5_000_000n, 0n);
const entries = [0, 1].map((n) => ({ height: 10 + n, poster: "qor1poster", payload: encodeQledgerTx(signQledgerTx({ ...env, ...A, nonce: n, to: B.accountId, amount: 100_000 })) }));
const hex = (b: Uint8Array) => bytesToHex(b).toLowerCase();
const accTo = qledgerAccumulate({ ...env, from: 0, accFrom: EMPTY_INBOX_ACC, entries });
const dataHash = hex(inboxRangeHash({ ...env, from: 0, to: 2, accFrom: EMPTY_INBOX_ACC, accTo }));
const honest = executeQledger(env, parent.clone(), entries);
const batch = (stateRoot: Uint8Array, over: Record<string, unknown> = {}) => ({
  rollupId: env.rollupId, batchIndex: 0, inboxStart: 0, inboxEnd: 2, dataHash, prevStateRoot: hex(parent.root()), stateRoot: hex(stateRoot), withdrawalsRoot: hex(honest.withdrawalsRoot), ...over,
}) as never;
const replay = { parent, accFrom: "", entries };

describe("watchtower challenge decision (checkQledgerFraud)", () => {
  it("honest batch is not fraud", () => {
    expect(buildFraudCase(env, batch(honest.stateRoot), replay).fraud).toBe(false);
  });
  it("flipping one bit of the state root is fraud (the drill case)", () => {
    const wrong = honest.stateRoot.slice(); wrong[31]! ^= 1;
    const c = buildFraudCase(env, batch(wrong), replay);
    expect(c.fraud).toBe(true);
    expect(hex(c.honest.stateRoot)).toBe(hex(honest.stateRoot));
  });
  it("a proof that is not about this batch cannot decide (throws, nothing is sent)", () => {
    expect(() => buildFraudCase(env, batch(honest.stateRoot, { dataHash: "00".repeat(32) }), replay)).toThrow();
  });
});
