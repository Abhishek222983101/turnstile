// P2.1 — the batcher loop. Every cycle: reconcile with the chain (replay every batch, persist, check anchors), then, if entries
// wait and the interval has passed (or 64 are ready), plan the next batch from the replayed ledger and submit it with the
// ML-DSA-87 anchor required. The chain is the source of truth: planning always starts from the chain's own latest batch, so a
// restart (or a submit whose reply we lost) can never produce a duplicate or a refused submit.
import { planQledgerBatch, type BatchView, type QledgerBatchPlan, type RestClient, type RdkTxClient } from "@qorechain/rdk";
import { RollupReplayer } from "@turnstile/core/replay";
import * as ops from "@turnstile/core/ops";
import { dbBatchStatus, type Store } from "./store.ts";

export interface DrillHook {
  /** true when the next batch must be the (single) drill batch */
  armed(info: { honestBatches: number }): Promise<boolean>;
  /** mutate the plan into the drill batch; returns the input to submit */
  flip(plan: QledgerBatchPlan): QledgerBatchPlan["input"];
  /** called after the drill batch landed (or failed) */
  done(r: { batchIndex: number; tx: string; ok: boolean; error?: string }): Promise<void>;
}

export interface BatcherDeps {
  rest: RestClient; tx: Pick<RdkTxClient, "submitBatch" | "address" | "bondRollupSubmitter">; replayer: RollupReplayer; store: Store; log: ops.Logger;
  chainId: string; rollupId: string; intervalS: number; maxEntries?: number; drill?: DrillHook;
  plan?: typeof planQledgerBatch; now?: () => number;
}

export interface CycleResult { action: "idle" | "waiting" | "deferred" | "submitted" | "failed" | "halted" | "busy"; batchIndex?: number; tx?: string; detail?: string }

export class Batcher {
  readonly d: BatcherDeps;
  busy = false;
  halted = false;
  readonly anchored = new Set<number>();
  readonly txByBatch = new Map<number, string>();
  lastBatch?: { index: number; tx: string; at: number; entries: number };
  lastSubmitAt = 0;
  pending = 0;
  batchesSeen = 0;
  lastError?: string;
  private layerId?: string;
  private loadedKnown = false;
  private persisted = new Map<number, string>();
  private minBond = 1_000_000_000n;
  constructor(d: BatcherDeps) { this.d = d; }
  private now() { return (this.d.now ?? Date.now)(); }

  /** Replay every chain batch (stops and halts on a root mismatch against our own replay), persist, check anchors. */
  async reconcile(): Promise<BatchView[] | undefined> {
    const { rest, replayer, store, log, rollupId } = this.d;
    const batches = await rest.listBatches(rollupId);
    this.batchesSeen = batches.length;
    const replays = await replayer.sync(batches);
    const bad = replays.find((r) => !r.ok);
    if (bad) {
      this.halted = true;
      log.error({ event: "self_replay_mismatch", batch: bad.batchIndex, mismatch: bad.mismatch, note: "our own replay disagrees with the chain; batching halted" });
      return undefined;
    }
    this.halted = false;
    if (!this.loadedKnown) { for (const [i, t] of await store.knownBatchTx(rollupId)) this.txByBatch.set(i, t); this.loadedKnown = true; }
    const window = await this.chainWindow();
    for (const b of batches) {
      if (this.persisted.get(b.batchIndex) === b.status) continue; // unchanged since the last write
      let tx = this.txByBatch.get(b.batchIndex);
      if (!tx) tx = (await ops.findBatchTx(this.dep(), b.submittedAt, rollupId, b.batchIndex)) ?? `unknown:${rollupId}:${b.batchIndex}`;
      this.txByBatch.set(b.batchIndex, tx);
      await store.upsertBatch({
        rollupId, batchIndex: BigInt(b.batchIndex), submitter: this.d.tx.address, stateRoot: Buffer.from(ops.hexNo0x(b.stateRoot), "hex"),
        withdrawalsRoot: Buffer.from(ops.hexNo0x(b.withdrawalsRoot ?? ""), "hex"), inboxFrom: BigInt(b.inboxStart), inboxTo: BigInt(b.inboxEnd),
        entries: b.inboxEnd - b.inboxStart, l1Tx: tx, l1Height: BigInt(b.submittedAt), windowEndsAt: new Date((b.submittedTime + window) * 1000), status: dbBatchStatus(b.status),
      });
      if (!this.persisted.has(b.batchIndex)) await store.markPostsBatched(rollupId, b.inboxStart, b.inboxEnd, b.batchIndex);
      this.persisted.set(b.batchIndex, b.status);
    }
    await this.syncAnchors(batches);
    return batches;
  }

  private rdkRef?: ops.ChainReader["rdk"];
  setRdk(r: ops.ChainReader["rdk"]) { this.rdkRef = r; }
  private dep() { if (!this.rdkRef) throw new Error("rdk not set"); return this.rdkRef; }
  private windowSecs?: number;
  private async chainWindow() { if (this.windowSecs === undefined) this.windowSecs = (await this.d.rest.getRollup(this.d.rollupId)).challengeWindowSec ?? 3600; return this.windowSecs; }

  /** Q-18: the ML-DSA-87 anchor is NOT on the batch view; it is on `rest.getAnchors(layerId)` (matched by state root + main-chain height). */
  async syncAnchors(batches: BatchView[]): Promise<void> {
    const { rest, store, log, rollupId } = this.d;
    const need = batches.filter((b) => !this.anchored.has(b.batchIndex) && !/reject/i.test(b.status));
    if (!need.length) return;
    this.layerId ??= (await rest.getRollup(rollupId)).layerId;
    const anchors = await rest.getAnchors(this.layerId ?? rollupId);
    for (const b of need) {
      const a = anchors.find((x) => ops.hexNo0x(x.stateRoot) === ops.hexNo0x(b.stateRoot) && x.mainChainHeight === b.submittedAt);
      if (!a) continue;
      this.anchored.add(b.batchIndex);
      await store.setAnchor(rollupId, b.batchIndex, Buffer.from(a.pqcSignature, "hex"));
      log.info({ event: "anchor_seen", batch: b.batchIndex, algorithm: "ML-DSA-87", sigBytes: a.pqcSignature.length / 2, mainChainHeight: a.mainChainHeight, txCount: a.transactionCount });
    }
  }

  /** Top the submitter bond back up to the chain minimum (after a slash). */
  async ensureBond(): Promise<boolean> {
    const { rest, tx, log, rollupId } = this.d;
    const params = await rest.getParams();
    this.minBond = BigInt(params.minSubmitterBond ?? "1000000000");
    const have = BigInt((await rest.getSubmitterBond(rollupId, tx.address)).amount);
    if (have >= this.minBond) return true;
    const t0 = Date.now();
    try {
      const o = ops.txOutcome(await tx.bondRollupSubmitter({ rollupId, amount: (this.minBond - have).toString() }, { fee: "auto" }));
      log.warn({ event: "rebond", ok: o.ok, tx: o.tx, ms: Date.now() - t0, have: have.toString(), added: (this.minBond - have).toString(), err: o.error });
      return o.ok;
    } catch (e) { log.error({ event: "rebond_failed", err: ops.errText(e) }); return false; }
  }

  async cycle(): Promise<CycleResult> {
    if (this.busy) return { action: "busy" };
    this.busy = true;
    try { return await this.cycleInner(); }
    catch (e) { this.lastError = ops.errText(e); this.d.log.error({ event: "cycle_error", err: this.lastError }); return { action: "failed", detail: this.lastError }; }
    finally { this.busy = false; }
  }

  private async cycleInner(): Promise<CycleResult> {
    const { rest, tx, replayer, log, rollupId, chainId } = this.d;
    const batches = await this.reconcile();
    if (!batches) return { action: "halted" };
    const inbox = await rest.getInbox(rollupId);
    this.pending = Number(inbox.headSequence) - Number(inbox.consumedSequence);
    if (this.pending <= 0) return { action: "idle" };
    const live = batches.filter((b) => !/reject/i.test(b.status));
    const latest = live.at(-1);
    const lastAt = Math.max(latest ? latest.submittedTime * 1000 : 0, this.lastSubmitAt);
    const maxEntries = this.d.maxEntries ?? 64;
    const drillNow = (await this.d.drill?.armed({ honestBatches: live.length })) ?? false;
    if (!drillNow && this.pending < maxEntries && this.now() - lastAt < this.d.intervalS * 1000) return { action: "waiting", detail: `${this.pending} pending` };
    if (!(await this.ensureBond())) return { action: "deferred", detail: "bond below minimum" };
    let plan: QledgerBatchPlan;
    try { plan = await (this.d.plan ?? planQledgerBatch)(rest, { chainId, rollupId, submitter: tx.address, ledger: replayer.ledger }); }
    catch (e) { const detail = ops.errText(e); log.info({ event: "plan_deferred", pending: this.pending, detail }); return { action: "deferred", detail }; }
    const idx = Number(plan.input.batchIndex);
    // reconcile guard: never submit an index the chain already holds (live), nor skip ahead of it
    if (live.some((b) => b.batchIndex === idx) || (latest && idx !== latest.batchIndex + 1)) {
      log.warn({ event: "plan_conflicts_with_chain", planned: idx, chainLatest: latest?.batchIndex });
      return { action: "deferred", detail: "planned index disagrees with chain; re-reconciling" };
    }
    let input = plan.input;
    let anchor: "require" | "off" = "require";
    if (drillNow && this.d.drill) { input = this.d.drill.flip(plan); anchor = "off"; log.warn({ event: "drill_batch", batch: idx, note: "state root bit flipped on purpose (the one approved fraud drill)" }); }
    const t0 = Date.now();
    this.lastSubmitAt = this.now(); // also covers a lost reply: the next cycle re-reads the chain before deciding anything
    let o: ops.Outcome;
    try { o = ops.txOutcome(await tx.submitBatch(input, { fee: "auto", anchor })); } catch (e) { o = ops.thrownOutcome(e); }
    const ms = Date.now() - t0;
    if (drillNow) await this.d.drill?.done({ batchIndex: idx, tx: o.tx, ok: o.ok, error: o.error });
    if (!o.ok) { this.lastError = o.error; log.error({ event: "batch_failed", batch: idx, tx: o.tx || undefined, kind: o.kind, err: o.error, ms }); return { action: "failed", batchIndex: idx, detail: o.error }; }
    this.txByBatch.set(idx, o.tx);
    this.lastBatch = { index: idx, tx: o.tx, at: this.now(), entries: plan.entries.length };
    log.info({ event: "batch_submitted", batch: idx, tx: o.tx, height: o.height, ms, entries: plan.entries.length, withdrawals: plan.result.withdrawals.length, anchor, drill: drillNow || undefined });
    return { action: "submitted", batchIndex: idx, tx: o.tx };
  }

  health(balanceUqor?: string) {
    const live = this.batchesSeen;
    const ageS = this.lastBatch ? Math.round((this.now() - this.lastBatch.at) / 1000) : undefined;
    const stuck = this.pending > 0 && this.lastSubmitAt > 0 && this.now() - this.lastSubmitAt > 600_000;
    return {
      lastBatch: this.lastBatch, lastBatchAgeS: ageS, pending: this.pending, batches: live, anchored: this.anchored.size,
      halted: this.halted, lastError: this.lastError, balanceUqor, degraded: this.halted || stuck,
    };
  }
}
