// P2.2 — executes every withdrawal of every final batch exactly once. Idempotent on chain (a second execute is refused with
// `withdrawal_already_done`), so a restart simply re-tries and marks what the chain already paid. After a withdrawal's first
// successful execution we replay the same proof once with an explicit gas limit: the chain must refuse it, and that refused
// tx is the evidence (E-12).
import { qledgerWithdrawalProof, bytesToHex, type BatchView, type RdkTxClient } from "@qorechain/rdk";
import type { RollupReplayer } from "@turnstile/core/replay";
import * as ops from "@turnstile/core/ops";
import type { Store } from "./store.ts";

export interface WithdrawerDeps {
  tx: Pick<RdkTxClient, "executeWithdrawal">; replayer: RollupReplayer; store: Store; log: ops.Logger; chainId: string; rollupId: string;
  probeReplay?: boolean;
}

export class Withdrawer {
  readonly d: WithdrawerDeps;
  readonly executed = new Set<string>();
  private loaded = false;
  private lastRun?: number;
  count = 0;
  constructor(d: WithdrawerDeps) { this.d = d; }

  async run(batches: BatchView[]): Promise<number> {
    const { replayer, store, log, rollupId, chainId, tx } = this.d;
    if (!this.loaded) { for (const w of await store.executedWithdrawals(rollupId)) this.executed.add(w); this.loaded = true; }
    let paid = 0;
    for (const b of batches) {
      if (!ops.isFinalStatus(b.status) || !b.withdrawalsRoot) continue;
      const ws = replayer.withdrawals.get(b.batchIndex);
      if (!ws?.length) continue;
      for (let i = 0; i < ws.length; i++) {
        const w = ws[i]!;
        const key = String(w.index);
        const proof = qledgerWithdrawalProof(chainId, rollupId, ws, i);
        const base = { rollupId, batchIndex: BigInt(b.batchIndex), wIndex: w.index, recipient: w.recipient, amountUqor: w.amount.toString(), proof: proof.map((p) => bytesToHex(p)) };
        if (this.executed.has(key)) continue;
        await store.upsertWithdrawal({ ...base, status: "claimable" });
        const input = { rollupId, batchIndex: b.batchIndex, withdrawalIndex: w.index, recipient: w.recipient, denom: "uqor", amount: w.amount, proof };
        const t0 = Date.now();
        let o: ops.Outcome;
        try { o = ops.txOutcome(await tx.executeWithdrawal(input, { fee: "auto" })); } catch (e) { o = ops.thrownOutcome(e); }
        const ms = Date.now() - t0;
        if (o.ok) {
          this.executed.add(key); this.count++; paid++;
          await store.upsertWithdrawal({ ...base, status: "executed", execTx: o.tx });
          log.info({ event: "withdrawal_executed", tx: o.tx, ms, batch: b.batchIndex, index: key, amount: w.amount.toString(), recipient: w.recipient });
          if (this.d.probeReplay !== false) await this.probe(input, key);
        } else if (o.kind === "withdrawal_already_done") {
          this.executed.add(key);
          await store.upsertWithdrawal({ ...base, status: "executed" });
          log.info({ event: "withdrawal_already_done", batch: b.batchIndex, index: key, note: "chain already paid it (restart reconcile)" });
        } else log.error({ event: "withdrawal_failed", batch: b.batchIndex, index: key, kind: o.kind, err: o.error, ms });
      }
    }
    this.lastRun = Date.now();
    return paid;
  }

  /** Replay the same proof; explicit gas so the refusal is a real on-chain tx with a hash. */
  private async probe(input: Parameters<RdkTxClient["executeWithdrawal"]>[0], key: string) {
    const t0 = Date.now();
    let o: ops.Outcome;
    try { o = ops.txOutcome(await this.d.tx.executeWithdrawal(input, { fee: 400000 })); } catch (e) { o = ops.thrownOutcome(e); }
    this.d.log[o.ok ? "error" : "info"]({ event: o.ok ? "REPLAY_PAID_TWICE" : "withdrawal_replay_refused", tx: o.tx || undefined, ms: Date.now() - t0, index: key, kind: o.kind, err: o.error });
  }
}
