import { describe, expect, it, vi, beforeEach } from "vitest";
import { QledgerLedger, qledgerKeypairFromSeed, signQledgerTx, encodeQledgerTx, qledgerAccumulate, executeQledger, bytesToHex } from "@qorechain/rdk";

const chain: { height: number; poster: string; payload: Uint8Array }[] = [];
const calls: [number, number][] = [];
vi.mock("@qorechain/rdk", async (orig) => ({ ...(await orig<typeof import("@qorechain/rdk")>()), fetchQledgerEntries: async (_r: unknown, i: { from: number | bigint; to: number | bigint }) => { calls.push([Number(i.from), Number(i.to)]); return chain.slice(Number(i.from), Number(i.to)); } }));
const { RollupReplayer } = await import("./ledger-replay.ts");

const env = { chainId: "qorechain-diana", rollupId: "t-1" };
const A = qledgerKeypairFromSeed("11".repeat(32)), B = qledgerKeypairFromSeed("22".repeat(32));
beforeEach(() => { chain.length = 0; calls.length = 0; for (let n = 0; n < 6; n++) chain.push({ height: 10 + n, poster: "qor1p", payload: encodeQledgerTx(signQledgerTx({ ...env, ...A, nonce: n, to: B.accountId, amount: 5 })) }); });

function batch(i: number, from: number, to: number, ent: typeof chain, led: QledgerLedger) {
  const r = executeQledger(env, led, ent.slice(from, to));
  return { batchIndex: i, inboxStart: from, inboxEnd: to, stateRoot: bytesToHex(r.stateRoot), withdrawalsRoot: bytesToHex(r.withdrawalsRoot), status: "submitted", submittedAt: 1 } as never;
}
describe("RollupReplayer prefetch", () => {
  it("judges a batch from memory once its entries were prefetched", async () => {
    const rp = new RollupReplayer({} as never, env);
    const mirror = new QledgerLedger(); void mirror;
    // the replayer starts empty; fund A the way a deposit would not (entries skip silently), so roots simply equal the empty-transfer result
    await rp.prefetch(4); expect(calls).toEqual([[0, 4]]);
    const led = new QledgerLedger();
    const r = await rp.advance(batch(0, 0, 4, chain, led));
    expect(r.ok).toBe(true); expect(calls.length).toBe(1);          // no second fetch
    await rp.prefetch(6); expect(calls[1]).toEqual([4, 6]);          // only the new entries are read
    const r2 = await rp.advance(batch(1, 4, 6, chain, led));
    expect(r2.ok).toBe(true); expect(calls.length).toBe(2);
    expect(bytesToHex(qledgerAccumulate({ ...env, from: 0, accFrom: "", entries: chain as never }))).toBe(rp.acc);
  });
  it("falls back to a direct read when nothing was prefetched", async () => {
    const rp = new RollupReplayer({} as never, env);
    const r = await rp.advance(batch(0, 0, 3, chain, new QledgerLedger()));
    expect(r.ok).toBe(true); expect(calls).toEqual([[0, 3]]);
  });
});
