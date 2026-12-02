// The Turnstile MCP tools: an AI assistant (Claude, Cursor) calls a tool, this server PAYS for it with the user's Turnstile account
// (x402 exact, or a session voucher for cheap repeated calls) and returns the opened answer plus the proof link. Spending limits are
// enforced by the buyer SDK before anything is signed; a refusal comes back as a normal tool error the assistant can read.
import { Buyer, BuyerSession, PolicyError, type Policy } from "@turnstile/buyer";

export const SELLERS = process.env.TURNSTILE_SELLERS_URL ?? "https://sellers-production-9b830a21.up.railway.app";
const EXPLORER = "https://dashboard.qorechain.io/explorer/tx/";

export interface Tool { name: string; description: string; seller?: "rating" | "pqready" | "oracle"; path?: (a: Record<string, string>) => string; args: Record<string, { description: string; example: string }> }
export const TOOLS: Tool[] = [
  { name: "rollup_risk_rating", description: "Risk rating (0-100) of a QoreChain rollup from its live batches, anchors, submitter bond, challenge window and whether an independent watchtower replays it. Costs 0.002 QOR in a session (0.05 QOR single).", seller: "rating", path: (a) => `/v1/rating/${encodeURIComponent(a.rollupId!)}`, args: { rollupId: { description: "rollup id, e.g. turnstile-1", example: "turnstile-1" } } },
  { name: "pq_readiness", description: "Post-quantum readiness report for a qor1 account: ML-DSA key, ML-KEM key, and how many recent transactions were hybrid-signed.", seller: "pqready", path: (a) => `/v1/pqready/${encodeURIComponent(a.address!)}`, args: { address: { description: "a qor1 address", example: "qor14hk7glhlegyyhl3lszwyp82jyuvl8a7aszy49p" } } },
  { name: "chain_oracle", description: "Raw QoreChain facts as JSON: params, height, rollups, rollup/<id>, batches/<id>, inbox/<id>, anchors/<id>, balance/<qor1>, pqc/<qor1>.", seller: "oracle", path: (a) => `/v1/oracle/${a.query}`, args: { query: { description: "oracle query, e.g. params or rollup/turnstile-1", example: "params" } } },
];

export class TurnstileMcp {
  private sessions = new Map<string, BuyerSession>();
  private spentUqor = 0n; private calls = 0;
  constructor(readonly buyer: Buyer, readonly mode: "session" | "exact" = (process.env.TURNSTILE_MCP_MODE as "session" | "exact") ?? "session", readonly base = SELLERS) {}

  static fromEnv() {
    const policy: Policy = { perCallMaxUqor: BigInt(process.env.TURNSTILE_PER_CALL_MAX_UQOR ?? "100000"), dailyMaxUqor: BigInt(process.env.TURNSTILE_DAILY_MAX_UQOR ?? "2000000") };
    return new TurnstileMcp(new Buyer({ role: process.env.TURNSTILE_ROLE ?? "buyer-a", policy }));
  }

  async call(t: Tool, args: Record<string, string>): Promise<{ text: string; isError?: boolean }> {
    const missing = Object.keys(t.args).filter((k) => !args[k]);
    if (missing.length) return { isError: true, text: `missing argument: ${missing.join(", ")}` };
    const path = t.path!(args);
    try {
      let proof: string;
      let data: unknown;
      if (this.mode === "session") {
        let s = this.sessions.get(t.seller!);
        if (!s) { s = await BuyerSession.open(this.buyer, this.base, t.seller!, { creditUqor: 200_000n }); this.sessions.set(t.seller!, s); }
        const r = await s.fetch(path); data = r.data; this.spentUqor += BigInt(r.paid!.amountUqor);
        proof = `paid ${r.paid!.amountUqor} uqor by voucher #${r.session.calls} in session ${r.session.id} (funded on chain: ${EXPLORER}${s.fundTx}); redeemed in one post per ${s.terms.redeemEveryUqor} uqor`;
      } else {
        const r = await this.buyer.fetch(this.base + path); data = r.data; this.spentUqor += BigInt(r.paid?.amountUqor ?? 0);
        proof = r.paid ? `paid ${r.paid.amountUqor} uqor, inbox transaction ${EXPLORER}${r.paid.l1Tx}` : "free route";
      }
      this.calls += 1;
      return { text: `${JSON.stringify(data, null, 2)}\n\n— ${proof}` };
    } catch (e) {
      if (e instanceof PolicyError) return { isError: true, text: `refused by your spending policy (${e.code}): ${e.message}. Nothing was paid.` };
      return { isError: true, text: `payment or call failed: ${String((e as Error).message).slice(0, 400)}` };
    }
  }
  status() { return { account: this.buyer.key.address, mode: this.mode, callsThisProcess: this.calls, spentThisProcessUqor: this.spentUqor.toString(), spentToday: this.buyer.spend.spentToday.toString(), openSessions: [...this.sessions.keys()] }; }
  /** redeem every open session (called on exit) */
  async closeAll() { const out = []; for (const [k, s] of this.sessions) { try { out.push({ seller: k, ...(await s.closeAndSweep()) }); } catch (e) { out.push({ seller: k, error: String((e as Error).message) }); } } this.sessions.clear(); return out; }
}
