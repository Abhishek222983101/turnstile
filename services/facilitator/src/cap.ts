// On-chain agent spending caps (contracts/src/AgentSpendCap.sol, QoreChain EVM). The facilitator asks the contract before it verifies or
// settles a payment, so an agent's limit is held by the chain and not by the agent's own code. No policy for an agent means no limit.
import { createPublicClient, defineChain, http, parseAbi } from "viem";

const abi = parseAbi([
  "function check(bytes32 agent, bytes32 seller, uint256 amountUqor, uint256 spent24hUqor) view returns (bool ok, string reason)",
  "function policyOf(bytes32 agent) view returns (address owner, uint128 perCallUqor, uint128 dailyUqor, uint64 expiresAt, bool revoked, bool exists, uint256 sellers)",
]);
export interface CapVerdict { ok: boolean; reason: string }
export interface CapPolicy { owner: string; perCallUqor: string; dailyUqor: string; expiresAt: number; revoked: boolean; exists: boolean; sellers: number }

export class CapGuard {
  private client; private cache = new Map<string, { at: number; p: CapPolicy }>();
  constructor(readonly contract: `0x${string}`, evmRpc: string, private spent24h: (agentHex: string) => Promise<bigint>) {
    this.client = createPublicClient({ chain: defineChain({ id: 9800, name: "QoreChain testnet", nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 }, rpcUrls: { default: { http: [evmRpc] } } }), transport: http(evmRpc, { timeout: 8000 }) });
  }
  async policy(agentHex: string): Promise<CapPolicy> {
    const hit = this.cache.get(agentHex); if (hit && Date.now() - hit.at < 5000) return hit.p;
    const [owner, perCall, daily, expiresAt, revoked, exists, sellers] = await this.client.readContract({ address: this.contract, abi, functionName: "policyOf", args: [`0x${agentHex}`] });
    const p = { owner, perCallUqor: perCall.toString(), dailyUqor: daily.toString(), expiresAt: Number(expiresAt), revoked, exists, sellers: Number(sellers) };
    this.cache.set(agentHex, { at: Date.now(), p }); return p;
  }
  /** Ask the contract. Fails CLOSED only when a policy exists and the chain cannot be read; an unreadable chain for an agent with no policy cannot be told apart, so it fails open (logged by the caller). */
  async check(agentHex: string, sellerHex: string, amountUqor: bigint): Promise<CapVerdict> {
    const spent = await this.spent24h(agentHex);
    const [ok, reason] = await this.client.readContract({ address: this.contract, abi, functionName: "check", args: [`0x${agentHex}`, `0x${sellerHex}`, amountUqor, spent] });
    return { ok, reason };
  }
}
