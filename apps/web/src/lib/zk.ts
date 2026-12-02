// Ask the deployed FeeAudit contract (QoreChain EVM, BN254 pairing precompile) to verify the stored Groth16 fee proof. A read (eth_call): free, nothing is stored.
import "server-only";
import { createPublicClient, defineChain, http, parseAbi } from "viem";
import proof from "@/data/zk-fee-proof.json";
import { EVM_RPC, FEE_AUDIT_CONTRACT } from "@/data/evidence";

const chain = defineChain({ id: 9800, name: "QoreChain testnet", nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 }, rpcUrls: { default: { http: [EVM_RPC] } } });
const client = createPublicClient({ chain, transport: http(EVM_RPC, { timeout: 15000 }) });
const abi = parseAbi(["function check(uint256[2] a, uint256[2][2] b, uint256[2] c, uint256[3] pub) view returns (bool)", "function count() view returns (uint256)"]);
const big = (x: string) => BigInt(x);

export const storedProof = () => ({ seller: proof.seller, payments: proof.payments, circuit: proof.circuit, publicSignals: proof.publicSignals, proveMs: proof.proveMs });
export async function verifyStored(tamper: boolean) {
  const [a, b, c, pub] = proof.calldata as unknown as [string[], string[][], string[], string[]];
  const p = pub.map(big); if (tamper) p[2] = p[2]! - 1n; // the fee, one uqor lower than what the proof is about
  try {
    const ok = await client.readContract({ address: FEE_AUDIT_CONTRACT as `0x${string}`, abi, functionName: "check", args: [a.map(big) as [bigint, bigint], b.map((r) => r.map(big)) as [[bigint, bigint], [bigint, bigint]], c.map(big) as [bigint, bigint], p as [bigint, bigint, bigint]] });
    return { verified: ok, tampered: tamper, contract: FEE_AUDIT_CONTRACT, feeChecked: p[2]!.toString() };
  } catch (e) { return { verified: false, tampered: tamper, contract: FEE_AUDIT_CONTRACT, feeChecked: p[2]!.toString(), error: String((e as Error).message).split("\n")[0]!.slice(0, 160) }; }
}
