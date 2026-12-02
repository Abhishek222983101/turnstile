// Ask the deployed TurnstileReceipts contract (QoreChain EVM) to verify a settlement receipt's ML-DSA-87 anchor with the chain's pqcVerify
// precompile. A read (eth_call): free, no key, nothing is stored. The contract rebuilds the signed message from the fields, so a changed
// field fails inside the chain, not in our code.
import "server-only";
import { createPublicClient, defineChain, http, parseAbi } from "viem";
import { EVM_RPC, RECEIPTS_CONTRACT } from "@/data/evidence";

const chain = defineChain({ id: 9800, name: "QoreChain testnet", nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 }, rpcUrls: { default: { http: [EVM_RPC] } } });
const client = createPublicClient({ chain, transport: http(EVM_RPC) });
const abi = parseAbi([
  "function verify(string chainId, string layerId, uint64 layerHeight, bytes32 stateRoot, bytes validatorSetHash, uint64 transactionCount, bytes compressedStateProof, bytes signature) view returns (bool)",
  "function creatorKey() view returns (bool registered, uint8 algorithmId, bool proven, uint256 pubkeyBytes)",
]);
const hex = (v: unknown) => { const s = String(v ?? "").replace(/^0x/, ""); return (`0x${s}`) as `0x${string}`; };

export interface EvmVerdict { verified: boolean; contract: string; creatorKey: { registered: boolean; algorithmId: number; proven: boolean; pubkeyBytes: string }; messageBytes: number; error?: string }
export async function verifyOnEvm(r: Record<string, unknown>): Promise<EvmVerdict> {
  const base = { contract: RECEIPTS_CONTRACT };
  const [registered, algorithmId, proven, pubkeyBytes] = await client.readContract({ address: RECEIPTS_CONTRACT as `0x${string}`, abi, functionName: "creatorKey" });
  const creatorKey = { registered, algorithmId, proven, pubkeyBytes: pubkeyBytes.toString() };
  try {
    const root = hex(r.stateRoot);
    if (root.length !== 66) return { ...base, verified: false, creatorKey, messageBytes: 144, error: "state root is not 32 bytes" };
    const ok = await client.readContract({ address: RECEIPTS_CONTRACT as `0x${string}`, abi, functionName: "verify",
      args: [String(r.chainId), String(r.layerId), BigInt(String(r.layerHeight ?? 0)), root, hex(r.validatorSetHash), BigInt(String(r.transactionCount ?? 0)), hex(r.compressedStateProof), hex(r.pqcSignature)] });
    return { ...base, verified: ok, creatorKey, messageBytes: 144 };
  } catch (e) { return { ...base, verified: false, creatorKey, messageBytes: 144, error: String((e as Error).message).split("\n")[0]!.slice(0, 160) }; }
}
