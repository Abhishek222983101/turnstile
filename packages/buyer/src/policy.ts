// Buyer budget policy (docs/01-BUSINESS/COMPETITOR-DELTA.md: spend limits an agent cannot exceed).
// Enforced BEFORE anything is signed, so a refused call costs nothing. Refusals are typed errors.
export interface Policy {
  /** refuse any single call priced above this (uqor) */
  perCallMaxUqor?: bigint;
  /** refuse once today's spend (UTC day) would exceed this (uqor) */
  dailyMaxUqor?: bigint;
  /** only pay these seller qor1 addresses (empty/undefined = any seller whose quote verifies) */
  allowSellers?: string[];
}
export type PolicyCode = "per_call_cap" | "daily_cap" | "seller_not_allowed";
export class PolicyError extends Error {
  constructor(readonly code: PolicyCode, message: string) { super(message); this.name = "PolicyError"; }
}
export class Spend {
  private day = ""; private total = 0n;
  constructor(private p: Policy = {}, private now: () => Date = () => new Date()) {}
  private roll() { const d = this.now().toISOString().slice(0, 10); if (d !== this.day) { this.day = d; this.total = 0n; } }
  /** throws PolicyError; call after the quote is verified (seller is authentic) and before signing */
  check(amount: bigint, seller: string) {
    this.roll();
    if (this.p.allowSellers?.length && !this.p.allowSellers.includes(seller)) throw new PolicyError("seller_not_allowed", `seller ${seller} is not on the allow-list`);
    if (this.p.perCallMaxUqor !== undefined && amount > this.p.perCallMaxUqor) throw new PolicyError("per_call_cap", `price ${amount} uqor exceeds the per-call cap ${this.p.perCallMaxUqor}`);
    if (this.p.dailyMaxUqor !== undefined && this.total + amount > this.p.dailyMaxUqor) throw new PolicyError("daily_cap", `today's spend ${this.total} + ${amount} would exceed the daily cap ${this.p.dailyMaxUqor}`);
  }
  record(amount: bigint) { this.roll(); this.total += amount; }
  get spentToday() { this.roll(); return this.total; }
}
