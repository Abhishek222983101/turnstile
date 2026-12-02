// P2.3 — settlement receipts per final batch, exit files per withdrawal. Each exit file is verified in `chain` mode (six rdk checks
// + withdrawal-in-batch + roots-on-chain) before it is stored (T-11) and written to receipts/ so anyone can claim from it.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildSettlementReceipt, type BatchView, type RdkClient } from "@qorechain/rdk";
import type { RollupReplayer } from "@turnstile/core/replay";
import * as ops from "@turnstile/core/ops";
import type { Store } from "./store.ts";

export interface ReceiptsDeps { rdk: RdkClient; replayer: RollupReplayer; store: Store; log: ops.Logger; chainId: string; rollupId: string; dir: string; txOf: (b: number) => string | undefined }

export class Receipts {
  readonly d: ReceiptsDeps;
  readonly done = new Set<number>();
  built = 0;
  constructor(d: ReceiptsDeps) { this.d = d; }

  async run(batches: BatchView[], limit = 25): Promise<number> {
    const { rdk, replayer, store, log, rollupId, chainId, dir } = this.d;
    let n = 0;
    for (const b of batches) {
      if (n >= limit) break;
      if (!ops.isFinalStatus(b.status) || this.done.has(b.batchIndex) || b.batchIndex >= replayer.next) continue;
      const t0 = Date.now();
      try {
        mkdirSync(dir, { recursive: true });
        const settlement = await buildSettlementReceipt(rdk, rollupId, b.batchIndex);
        writeFileSync(path.join(dir, `batch-${b.batchIndex}.json`), JSON.stringify(settlement, null, 2) + "\n");
        await store.upsertReceipt({ rollupId, batchIndex: b.batchIndex, settlement, exit: null, verified: false });
        const ws = replayer.withdrawals.get(b.batchIndex) ?? [];
        for (let i = 0; i < ws.length; i++) {
          const { exit } = await ops.buildExit(rdk, { chainId, rollupId, batchIndex: b.batchIndex, ws, i, submitTx: this.d.txOf(b.batchIndex) });
          const v = await ops.verifyExit(exit, { rdk });
          writeFileSync(path.join(dir, `exit-${b.batchIndex}-${exit.withdrawal.index}.json`), JSON.stringify(exit, null, 2) + "\n");
          await store.upsertReceipt({ rollupId, batchIndex: b.batchIndex, settlement, exit, verified: v.valid });
          log[v.valid ? "info" : "error"]({ event: "receipt_built", batch: b.batchIndex, withdrawal: exit.withdrawal.index, valid: v.valid, failedCheck: v.failedCheck, mode: v.mode, ms: Date.now() - t0 });
        }
        if (!ws.length) log.info({ event: "receipt_built", batch: b.batchIndex, withdrawal: null, ms: Date.now() - t0 });
        this.done.add(b.batchIndex); this.built++; n++;
      } catch (e) { log.warn({ event: "receipt_deferred", batch: b.batchIndex, err: ops.errText(e) }); } // e.g. anchor not visible yet; retried next run
    }
    return n;
  }
}
