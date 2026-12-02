import { describe, it, expect, vi, afterEach } from "vitest";
import { qledgerKeypairFromSeed, decodeQledgerTx, bytesToHex } from "@qorechain/rdk";
import { FeeSettler } from "./fees.ts";
import { makeLogger } from "@turnstile/core";

const seller = qledgerKeypairFromSeed("31".repeat(32)), fac = qledgerKeypairFromSeed("32".repeat(32));
const payee = bytesToHex(fac.accountId);
const log = makeLogger("test");
afterEach(() => vi.unstubAllGlobals());

function setup(o: { owed: bigint; settled: bigint; balance: string }) {
  const posted: Uint8Array[] = [], recorded: { amount: bigint; nonce: bigint }[] = [];
  vi.stubGlobal("fetch", async (u: string) => ({ ok: true, json: async () => (u.endsWith("/fees/terms") ? { bps: 2500, payee } : { balance: o.balance, nonce: "4" }) }));
  const s = new FeeSettler({ slug: "x", chainId: "c", rollupId: "r", facilitatorUrl: "http://f", account: { ...seller, accountIdHex: bytesToHex(seller.accountId) }, minUqor: 200_000n, log,
    post: async (b) => { posted.push(b); return { tx: "AB" }; }, summary: async () => ({ earned: o.owed * 4n, owed: o.owed, settled: o.settled }),
    record: async (r) => { recorded.push(r); } });
  return { s, posted, recorded };
}
describe("FeeSettler", () => {
  it("pays the unsettled fee as one transfer to the facilitator account at the live nonce", async () => {
    const { s, posted, recorded } = setup({ owed: 500_000n, settled: 100_000n, balance: "9000000" });
    const r = await s.tick();
    expect(r?.amount).toBe(400_000n);
    const tx = decodeQledgerTx(posted[0]!)!;
    expect(tx.amount).toBe(400_000n); expect(tx.nonce).toBe(4n); expect(bytesToHex(tx.to!)).toBe(payee);
    expect(recorded[0]!.amount).toBe(400_000n);
  });
  it("waits until the unsettled fee reaches the minimum", async () => {
    const { s, posted } = setup({ owed: 250_000n, settled: 100_000n, balance: "9000000" });
    expect(await s.tick()).toBeUndefined(); expect(posted.length).toBe(0);
  });
  it("never pays more than the seller holds on the rollup", async () => {
    const { s } = setup({ owed: 900_000n, settled: 0n, balance: "300000" });
    expect((await s.tick())?.amount).toBe(300_000n);
  });
});
