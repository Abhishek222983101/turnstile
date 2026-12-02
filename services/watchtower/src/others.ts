// P3.4 — every other qledger-v1 rollup on the chain, watched read-only: full replay from its first inbox entry, root comparison per
// batch, detections logged to T-12 and the rollup registered in T-18. No challenge is ever sent on someone else's rollup unless
// WATCH_OTHER_CHALLENGE=true (default off). Rollups with a huge inbox are registered but skipped, and the skip is logged.
import type { RestClient } from "@qorechain/rdk";
import { RollupWatch, type WatchDeps } from "./replay.ts";

export class OtherRollups {
  readonly watches = new Map<string, RollupWatch>();
  readonly skipped = new Map<string, string>();
  private d: WatchDeps;
  private ours: string;
  private maxEntries: number;
  private challengeOthers: boolean;
  constructor(d: WatchDeps, ours: string, opts: { maxEntries?: number; challengeOthers?: boolean } = {}) {
    this.d = d; this.ours = ours; this.maxEntries = opts.maxEntries ?? 3000; this.challengeOthers = opts.challengeOthers ?? false;
  }

  /** Discover qledger-v1 rollups and register new ones. Cheap; run every minute. */
  async discover(rest: RestClient = this.d.rest): Promise<number> {
    const { store, log } = this.d;
    const all = await rest.listRollups();
    let added = 0;
    for (const r of all) {
      if (r.rollupId === this.ours || r.executionVm !== "qledger-v1" || this.watches.has(r.rollupId) || this.skipped.has(r.rollupId)) continue;
      await store.ensureRollup(r.rollupId, r.creator, "qledger-v1", false);
      let head = 0;
      try { head = Number((await rest.getInbox(r.rollupId)).headSequence); } catch { /* treat as small */ }
      if (head > this.maxEntries) {
        this.skipped.set(r.rollupId, `inbox ${head} entries > cap ${this.maxEntries}`);
        log.info({ event: "other_skipped", rollup: r.rollupId, entries: head, cap: this.maxEntries });
        continue;
      }
      this.watches.set(r.rollupId, new RollupWatch(this.d, r.rollupId, false, this.challengeOthers));
      added++;
    }
    if (added) log.info({ event: "others_discovered", added, watching: this.watches.size, skipped: this.skipped.size });
    return added;
  }

  /** One sequential sweep over every watched rollup (new batches only after the first full replay). */
  async sweep(): Promise<void> {
    for (const w of this.watches.values()) await w.check();
  }

  summary() {
    const ws = [...this.watches.values()];
    return { watching: ws.length, synced: ws.filter((w) => w.synced).length, mismatches: ws.reduce((n, w) => n + w.mismatches, 0), skipped: this.skipped.size,
      batchesChecked: ws.reduce((n, w) => n + w.checked, 0) };
  }
}
