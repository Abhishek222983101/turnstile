// Facilitator fee split. The facilitator posts every payment for the seller, so the seller owes it a fee: FEE_BPS of what it earned.
// The fee is settled the same way every Turnstile payment is: one ML-DSA-44 qledger transfer inside the rollup, from the seller's rollup
// account to the facilitator's, posted with the seller's own L1 key. Batched: it only pays once the unsettled fee reaches `minUqor`.
import { signQledgerTx, encodeQledgerTx } from "@qorechain/rdk";
import { ev, type Logger } from "@turnstile/core";

export interface FeeTerms { bps: number; payee: string }
export interface FeeOwed { earned: bigint; owed: bigint; settled: bigint }
export interface FeeSettlerCfg {
  slug: string; chainId: string; rollupId: string; facilitatorUrl: string;
  account: { publicKey: Uint8Array; secretKey: Uint8Array; accountIdHex: string };
  /** posts bytes into the rollup inbox with the seller's own L1 key */
  post: (bytes: Uint8Array) => Promise<{ tx: string }>;
  summary: () => Promise<FeeOwed>;
  record: (r: { amount: bigint; earned: bigint; bps: number; nonce: bigint; tx: string; to: string }) => Promise<void>;
  minUqor: bigint; log: Logger;
}

export class FeeSettler {
  private busy = false;
  constructor(readonly cfg: FeeSettlerCfg) {}

  async terms(): Promise<FeeTerms | undefined> {
    const r = await fetch(`${this.cfg.facilitatorUrl}/fees/terms`, { signal: AbortSignal.timeout(10_000) }).catch(() => undefined);
    if (!r?.ok) return undefined;
    const j = await r.json() as { bps: number; payee: string };
    return /^[0-9a-f]{64}$/.test(j.payee) ? { bps: j.bps, payee: j.payee } : undefined;
  }

  /** One settlement pass. Returns the transfer if one was posted. Safe to call on a timer: never overlaps itself. */
  async tick(): Promise<{ tx: string; amount: bigint } | undefined> {
    if (this.busy) return undefined;
    this.busy = true;
    try {
      const c = this.cfg, t = await this.terms();
      if (!t) return undefined;
      const s = await c.summary(), unsettled = s.owed > s.settled ? s.owed - s.settled : 0n;
      if (unsettled < c.minUqor) return undefined;
      const a = await (await fetch(`${c.facilitatorUrl}/account/${c.account.accountIdHex}`, { signal: AbortSignal.timeout(10_000) })).json() as { balance: string; nonce: string };
      const amount = unsettled < BigInt(a.balance) ? unsettled : BigInt(a.balance);
      if (amount < c.minUqor) { ev(c.log, "fee.skipped", { slug: c.slug, reason: "rollup balance below the fee", unsettled: unsettled.toString(), balance: a.balance }); return undefined; }
      const nonce = BigInt(a.nonce);
      const wire = encodeQledgerTx(signQledgerTx({ chainId: c.chainId, rollupId: c.rollupId, secretKey: c.account.secretKey, publicKey: c.account.publicKey, nonce, amount, to: t.payee }));
      const { tx } = await c.post(wire);
      await c.record({ amount, earned: s.earned, bps: t.bps, nonce, tx, to: t.payee });
      ev(c.log, "fee.settled", { slug: c.slug, amountUqor: amount.toString(), bps: t.bps, tx, nonce: nonce.toString() });
      return { tx, amount };
    } catch (e) { ev(this.cfg.log, "fee.failed", { slug: this.cfg.slug, error: (e as Error).message.slice(0, 200) }); return undefined; }
    finally { this.busy = false; }
  }
}
