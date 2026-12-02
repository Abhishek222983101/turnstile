// Prove and verify the Turnstile fee audit (Groth16, BN254). The proof says: fee = floor(total * feeBps / 10000) for a total the prover
// committed to with Poseidon, and reveals only (commitment, feeBps, fee). Amounts and total stay private.
import * as snarkjs from "snarkjs";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "build");
export const N = 16;
export const feeOf = (amounts, bps) => (amounts.reduce((a, x) => a + BigInt(x), 0n) * BigInt(bps)) / 10000n;
export async function proveFee({ amounts, bps, salt = BigInt("0x" + randomBytes(31).toString("hex")) }) {
  if (amounts.length > N) throw new Error(`at most ${N} payments per proof`);
  const padded = [...amounts.map(String), ...Array(N - amounts.length).fill("0")];
  const fee = feeOf(amounts, bps);
  const input = { amounts: padded, salt: salt.toString(), feeBps: String(bps), fee: fee.toString() };
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(input, path.join(dir, "fee_audit_js", "fee_audit.wasm"), path.join(dir, "fee_audit.zkey"));
  const calldata = JSON.parse(`[${await snarkjs.groth16.exportSolidityCallData(proof, publicSignals)}]`);
  return { proof, publicSignals, calldata, fee: fee.toString(), salt: salt.toString() };
}
export async function verifyFee(proof, publicSignals) {
  return snarkjs.groth16.verify(JSON.parse(readFileSync(path.join(dir, "vkey.json"), "utf8")), publicSignals, proof);
}
export const closeZk = async () => { await globalThis.curve_bn128?.terminate(); };
