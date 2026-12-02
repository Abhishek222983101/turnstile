import { describe, expect, it } from "vitest";
import { QledgerLedger, qledgerKeypairFromSeed, signQledgerTx, encodeQledgerTx, bytesToHex } from "@qorechain/rdk";
import { applyEntries } from "./ledger-replay.ts";

const env = { chainId: "qorechain-diana", rollupId: "turnstile-test" };
const A = qledgerKeypairFromSeed("11".repeat(32));
const B = qledgerKeypairFromSeed("22".repeat(32));
const tx = (nonce: number, amount: number) => encodeQledgerTx(signQledgerTx({ ...env, ...A, nonce, to: B.accountId, amount }));
const funded = () => { const l = new QledgerLedger(); l.set(A.accountId, 1_000_000n, 0n); return l; };
const entries = (payloads: Uint8Array[]) => payloads.map((payload, i) => ({ height: 100 + i, poster: "qor1poster", payload }));
const root = (l: QledgerLedger, e: ReturnType<typeof entries>) => bytesToHex(applyEntries(env, l, e).stateRoot);

describe("ledger replay (real ML-DSA-44 signatures)", () => {
  it("is deterministic: same inbox, same root", () => {
    const e = entries([tx(0, 50_000), tx(1, 50_000)]);
    expect(root(funded(), e)).toBe(root(funded(), e));
  });
  it("moves value and bumps the nonce", () => {
    const l = funded(); applyEntries(env, l, entries([tx(0, 50_000)]));
    expect(l.get(B.accountId).balance).toBe(50_000n);
    expect(l.get(A.accountId)).toEqual({ balance: 950_000n, nonce: 1n });
  });
  it("skips a wrong-nonce tx silently (no error, no state change)", () => {
    const base = root(funded(), []);
    expect(root(funded(), entries([tx(5, 50_000)]))).toBe(base);
  });
  it("skips an overspend silently", () => {
    expect(root(funded(), entries([tx(0, 2_000_000)]))).toBe(root(funded(), []));
  });
  it("tamper: flipping one payload byte changes the root or is a no-op, never the same transfer", () => {
    const good = tx(0, 50_000); const bad = Uint8Array.from(good); bad[bad.length - 1]! ^= 1;
    expect(root(funded(), entries([bad]))).not.toBe(root(funded(), entries([good])));
  });
  it("order matters: nonce 1 before nonce 0 skips the first", () => {
    expect(root(funded(), entries([tx(1, 10_000), tx(0, 10_000)]))).not.toBe(root(funded(), entries([tx(0, 10_000), tx(1, 10_000)])));
  });
});
