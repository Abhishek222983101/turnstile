import { describe, expect, it } from "vitest";
import { PolicyError } from "@turnstile/buyer";
import { TOOLS, TurnstileMcp } from "./tools.ts";

const fake = (impl: () => Promise<unknown>) => ({ key: { address: "qor1test" }, spend: { spentToday: 0n }, fetch: impl }) as never;
const rating = TOOLS.find((t) => t.name === "rollup_risk_rating")!;

describe("turnstile MCP tools", () => {
  it("exposes the paid tools with described arguments", () => {
    expect(TOOLS.map((t) => t.name)).toEqual(["rollup_risk_rating", "pq_readiness", "chain_oracle"]);
    for (const t of TOOLS) { expect(t.description.length).toBeGreaterThan(40); expect(Object.keys(t.args).length).toBeGreaterThan(0); }
  });
  it("a missing argument is a tool error and nothing is paid", async () => {
    const m = new TurnstileMcp(fake(async () => { throw new Error("must not be called"); }), "exact");
    const r = await m.call(rating, {});
    expect(r.isError).toBe(true); expect(r.text).toContain("rollupId");
  });
  it("a spending-policy refusal comes back as a readable error that says nothing was paid", async () => {
    const m = new TurnstileMcp(fake(async () => { throw new PolicyError("per_call_cap", "price 50000 uqor exceeds the per-call cap 10000"); }), "exact");
    const r = await m.call(rating, { rollupId: "turnstile-1" });
    expect(r.isError).toBe(true); expect(r.text).toMatch(/spending policy \(per_call_cap\).*Nothing was paid/);
  });
  it("a paid call returns the answer plus the proof line", async () => {
    const m = new TurnstileMcp(fake(async () => ({ data: { score: 100 }, paid: { amountUqor: "50000", l1Tx: "ABC123" } })), "exact");
    const r = await m.call(rating, { rollupId: "turnstile-1" });
    expect(r.isError).toBeUndefined(); expect(r.text).toContain('"score": 100'); expect(r.text).toContain("explorer/tx/ABC123");
  });
});
