import { describe, expect, it } from "vitest";
import { harness } from "./harness.ts";

describe("facilitator queue: per-payer nonce order, one L1 post at a time", () => {
  it("two concurrent payments from one buyer (nonce n, n+1) serialise and both execute in order", async () => {
    const h = await harness({ latencyMs: 20 });
    const c = h.client(); // shared client keeps its own nonce counter, like the buyer SDK
    const r1 = h.quote(), r2 = h.quote();
    const [p1, p2] = [await h.payload(r1, c), await h.payload(r2, c)];
    expect([p1.payload.nonce, p2.payload.nonce]).toEqual(["0", "1"]);
    const pay = async (p: typeof p1, r: typeof r1) => { const v = await h.fac.verify(p, r); return v.isValid ? h.fac.settle(p, r) : v; };
    const [a, b] = await Promise.all([pay(p1, r1), pay(p2, r2)]);
    expect(a).toMatchObject({ success: true });
    expect(b).toMatchObject({ success: true });
    expect(h.eff.account(h.A.accountId)).toEqual({ balance: 900_000n, nonce: 2n });
    expect(h.payTo.accountId && h.eff.account(h.payTo.accountId).balance).toBe(100_000n);
    expect(h.poster.posts.length).toBe(2);
  });

  it("n+1 settled BEFORE n: it waits for n, so the chain never skips a post", async () => {
    const h = await harness({ latencyMs: 20 });
    const c = h.client();
    const r1 = h.quote(), r2 = h.quote();
    const p1 = await h.payload(r1, c), p2 = await h.payload(r2, c);
    expect((await h.fac.verify(p1, r1)).isValid).toBe(true); // reserves nonce 0
    expect((await h.fac.verify(p2, r2)).isValid).toBe(true); // reserves nonce 1 (pending-aware)
    const s2 = h.fac.settle(p2, r2); // arrives first
    await new Promise((r) => setTimeout(r, 30));
    const s1 = h.fac.settle(p1, r1);
    const [a, b] = await Promise.all([s1, s2]);
    expect(a.success && b.success).toBe(true);
    const order = h.chain.list.filter((e) => e.poster === h.poster.address).map((e) => e.payload.length);
    expect(order.length).toBe(2);
    expect(h.eff.account(h.A.accountId).nonce).toBe(2n);
    expect(Number(a.extra!.inboxSeq)).toBeLessThan(Number(b.extra!.inboxSeq)); // nonce 0 posted first
  });

  it("same nonce twice: second payment is rejected nonce_mismatch while the first is pending", async () => {
    const h = await harness();
    const r1 = h.quote(), r2 = h.quote("40000");
    const p1 = await h.payload(r1, h.client()), p2 = await h.payload(r2, h.client()); // both sign nonce 0
    expect((await h.fac.verify(p1, r1)).isValid).toBe(true);
    expect(await h.fac.verify(p2, r2)).toMatchObject({ isValid: false, invalidReason: "nonce_mismatch" });
    expect(await h.fac.verify(p1, r1)).toMatchObject({ isValid: true }); // re-verify of the same payment is fine
  });

  it("queue depth per payer is bounded (TH-11)", async () => {
    const h = await harness({ balance: 10_000_000n });
    const c = h.client();
    const results: string[] = [];
    for (let i = 0; i < 5; i++) { const r = h.quote(); const v = await h.fac.verify(await h.payload(r, c), r); results.push(v.isValid ? "OK" : v.invalidReason!); }
    expect(results).toEqual(["OK", "OK", "OK", "OK", "queue_full"]);
  });

  it("ten payments from ten sequential calls keep exact balances", async () => {
    const h = await harness({ balance: 10_000_000n });
    const c = h.client();
    for (let i = 0; i < 10; i++) { const r = h.quote(); const p = await h.payload(r, c); expect((await h.fac.settle(p, r)).success).toBe(true); }
    expect(h.eff.account(h.A.accountId)).toEqual({ balance: 9_500_000n, nonce: 10n });
  });
});
