import { test, after } from "node:test";
import assert from "node:assert/strict";
import { proveFee, verifyFee, feeOf, closeZk } from "../src/index.mjs";

test("a correct fee proves and verifies; public signals are commitment, bps, fee only", async () => {
  const amounts = [120000, 120000, 2000, 2000, 119999];
  const r = await proveFee({ amounts, bps: 2500 });
  assert.equal(r.publicSignals.length, 3);
  assert.equal(r.publicSignals[1], "2500"); assert.equal(r.publicSignals[2], feeOf(amounts, 2500).toString());
  assert.ok(await verifyFee(r.proof, r.publicSignals));
});
test("a wrong fee cannot be proven", async () => {
  await assert.rejects(() => import("snarkjs").then(async (s) => s.groth16.fullProve({ amounts: ["100", ...Array(15).fill("0")], salt: "1", feeBps: "2500", fee: "26" },
    new URL("../build/fee_audit_js/fee_audit.wasm", import.meta.url).pathname, new URL("../build/fee_audit.zkey", import.meta.url).pathname)));
});
test("changing a public signal breaks verification", async () => {
  const r = await proveFee({ amounts: [120000, 120000], bps: 2500 });
  const bad = [...r.publicSignals]; bad[2] = String(BigInt(bad[2]) - 1n);
  assert.equal(await verifyFee(r.proof, bad), false);
});

after(closeZk);
