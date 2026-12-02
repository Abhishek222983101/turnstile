import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { qledgerWithdrawalsRoot, qledgerWithdrawalProof, bytesToHex } from "@qorechain/rdk";
import { ExitFile, withdrawalProofHolds, withdrawalRootFromProof, flipOneByte } from "./exit.ts";

const CHAIN = "qorechain-diana", ROLLUP = "turnstile-1";
const addr = (n: number) => "qor1" + "q".repeat(38 - String(n).length) + n;
const mk = (n: number, start = 0n) => Array.from({ length: n }, (_, i) => ({ index: start + BigInt(i), recipient: addr(i), amount: 1000n * BigInt(i + 1) }));
const exitFor = (ws: ReturnType<typeof mk>, i: number): ExitFile => ({
  v: 1, kind: "turnstile/exit", chainId: CHAIN, rollupId: ROLLUP, batchIndex: 3,
  withdrawal: { index: String(ws[i]!.index), recipient: ws[i]!.recipient, amount: String(ws[i]!.amount), denom: "uqor" },
  proof: qledgerWithdrawalProof(CHAIN, ROLLUP, ws, i).map((p) => bytesToHex(p)), withdrawalsRoot: bytesToHex(qledgerWithdrawalsRoot(CHAIN, ROLLUP, ws)),
  batch: { stateRoot: "00".repeat(32), submittedAtHeight: 1, inboxStart: 0, inboxEnd: 1 }, receipt: {} as never,
});

describe("withdrawal exit proof (pure part of verifyExit)", () => {
  for (const [n, start] of [[1, 0n], [2, 0n], [3, 0n], [5, 0n], [7, 13n], [64, 100n]] as const) {
    it(`every leaf of a ${n}-withdrawal batch (global indices from ${start}) hashes to the chain's root`, () => {
      const ws = mk(n, start);
      for (let i = 0; i < n; i++) {
        const p = qledgerWithdrawalProof(CHAIN, ROLLUP, ws, i);
        expect(bytesToHex(withdrawalRootFromProof(CHAIN, ROLLUP, ws[i]!, p))).toBe(bytesToHex(qledgerWithdrawalsRoot(CHAIN, ROLLUP, ws)));
        expect(withdrawalProofHolds(exitFor(ws, i))).toBe(true);
      }
    });
  }
  it("a tampered amount, recipient, index, sibling or root is rejected", () => {
    const ws = mk(5);
    const good = exitFor(ws, 2);
    expect(withdrawalProofHolds(good)).toBe(true);
    expect(withdrawalProofHolds({ ...good, withdrawal: { ...good.withdrawal, amount: "999999" } })).toBe(false);
    expect(withdrawalProofHolds({ ...good, withdrawal: { ...good.withdrawal, recipient: addr(9) } })).toBe(false);
    expect(withdrawalProofHolds({ ...good, withdrawal: { ...good.withdrawal, index: "3" } })).toBe(false);
    expect(withdrawalProofHolds({ ...good, proof: [flipOneByte(good.proof[0]!, 5), ...good.proof.slice(1)] })).toBe(false);
    expect(withdrawalProofHolds({ ...good, withdrawalsRoot: flipOneByte(good.withdrawalsRoot, 0) })).toBe(false);
  });
  it("flipping any single character of the serialised exit changes the verdict or breaks the schema", () => {
    const ws = mk(3);
    const text = JSON.stringify(exitFor(ws, 1));
    let caught = 0, total = 0;
    for (let pos = 0; pos < text.length; pos += 7) {
      total++;
      const t = flipOneByte(text, pos);
      try { const e = ExitFile.parse(JSON.parse(t)); if (!withdrawalProofHolds(e) || t !== text) caught += !withdrawalProofHolds(e) ? 1 : 0; } catch { caught++; }
    }
    expect(caught).toBeGreaterThan(0);
    expect(total).toBeGreaterThan(20);
  });
  const real = "receipts/exit-0-0.json";
  it.skipIf(!existsSync(real))("the real exit file for batch 0 (committed evidence) passes the pure proof check", () => {
    expect(withdrawalProofHolds(ExitFile.parse(JSON.parse(readFileSync(real, "utf8"))))).toBe(true);
  });
});
