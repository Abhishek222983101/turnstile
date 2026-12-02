// P3.1 — independent replay of one rollup. For every batch the chain publishes: fetch its inbox range, re-execute it from our own
// ledger (RollupReplayer, packages/core), compare state + withdrawals roots, record the decision latency, and (for our rollup, and
// only when the local fraud check says so) challenge. Other rollups are read-only: detections are logged, never challenged.
import { createHash } from "node:crypto";
import type { BatchView, RestClient, RdkTxClient } from "@qorechain/rdk";
import { RollupReplayer, type BatchReplay } from "@turnstile/core/replay";
import * as ops from "@turnstile/core/ops";
import type { WatchStore } from "./store.ts";
import type { HeadFeed } from "./sync.ts";
import { buildFraudCase } from "./challenge.ts";

export interface WatchDeps { rest: RestClient; restUrl: string; store: WatchStore; log: ops.Logger; feed: HeadFeed; chainId: string; tx?: Pick<RdkTxClient, "challengeBatch" | "address">; windowSecs: number }

const CHALLENGE_GAS = process.env.CHALLENGE_GAS ?? "1200000";
const CHALLENGE_FEE = { amount: [{ denom: "uqor", amount: String(Math.ceil(Number(CHALLENGE_GAS) * 0.15)) }], gas: CHALLENGE_GAS };

export class RollupWatch {
  readonly id: string;
  readonly ours: boolean;
  readonly canChallenge: boolean;
  readonly replayer: RollupReplayer;
  readonly d: WatchDeps;
  synced = false;
  checked = 0;
  mismatches = 0;
  lastCheckAt = 0;
  lastError?: string;
  skipped?: string;
  readonly handled = new Set<number>();          // mismatching batches we already acted on (never act twice)
  readonly challenged = new Map<number, { tx: string; sentMs: number; balanceBefore: bigint }>();
  private busy = false;
  private again = false;
  constructor(d: WatchDeps, id: string, ours: boolean, canChallenge: boolean) {
    this.d = d; this.id = id; this.ours = ours; this.canChallenge = canChallenge;
    this.replayer = new RollupReplayer(d.rest, { chainId: d.chainId, rollupId: id }, { restUrl: d.restUrl });
  }

  private lastWarm = 0;
  private warming = false;
  /** Read new inbox entries into memory (called on every block) so a batch is judged without a transaction-index search on the critical path. */
  async warm(): Promise<void> {
    if (this.warming || Date.now() - this.lastWarm < 1200) return; // one read in flight at a time: a full index search takes seconds
    this.warming = true; this.lastWarm = Date.now();
    try { const i = await this.d.rest.getInbox(this.id); await this.replayer.prefetch(Number(i.headSequence)); }
    catch (e) { this.d.log.warn({ event: "prefetch_failed", rollup: this.id, err: ops.errText(e) }); }
    finally { this.warming = false; }
  }

  /** Check for new batches; coalesces overlapping triggers (a block arriving mid-check schedules exactly one more pass). */
  async check(): Promise<void> {
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    try { do { this.again = false; await this.pass(); } while (this.again); }
    catch (e) { this.lastError = ops.errText(e); this.d.log.error({ event: "watch_error", rollup: this.id, err: this.lastError }); }
    finally { this.busy = false; this.lastCheckAt = Date.now(); }
  }

  private async pass() {
    const { rest, log } = this.d;
    const batches = await rest.listBatches(this.id, { startIndex: this.replayer.next });
    await this.trackChallenges(batches);
    for (const b of [...batches].sort((a, c) => a.batchIndex - c.batchIndex)) {
      if (b.batchIndex < this.replayer.next || this.handled.has(b.batchIndex)) continue;
      if (/reject/i.test(b.status)) { this.handled.add(b.batchIndex); continue; }
      await this.decide(b);
      if (this.handled.has(b.batchIndex)) break; // a mismatch stops the line: later batches build on a root we do not accept
    }
    if (!this.synced) { this.synced = true; log.info({ event: "synced", rollup: this.id, nextBatch: this.replayer.next, ours: this.ours }); }
  }

  private async blockTimeMs(height: number): Promise<number | undefined> {
    const cached = this.d.feed.times.get(height);
    if (cached) return cached;
    try {
      const j = (await (await fetch(`${this.d.restUrl}/cosmos/base/tendermint/v1beta1/blocks/${height}`)).json()) as { block?: { header?: { time?: string } } };
      const t = Date.parse(j.block?.header?.time ?? "");
      return Number.isNaN(t) ? undefined : t;
    } catch { return undefined; }
  }

  private async decide(b: BatchView) {
    const { store, log } = this.d;
    const seenMs = Date.now();
    const bt = await this.blockTimeMs(b.submittedAt);
    const r = await this.replayer.advance(b);
    const decidedMs = Date.now();
    const rawLag = bt ? Math.max(0, decidedMs - bt) : undefined;
    const live = rawLag !== undefined && rawLag < 300_000; // older than 5 min = catching up on history, not a decision latency
    const lagMs = live ? rawLag : undefined;
    this.checked++;
    const base = { rollupId: this.id, batchIndex: b.batchIndex, l1Height: b.submittedAt };
    if (this.ours && live) void store.event({ ...base, kind: "batch_seen", postedRoot: b.stateRoot, lagMs: Math.max(0, seenMs - (bt ?? seenMs)), detail: { entries: r.entries.length } });
    if (r.ok) {
      if (this.ours || live) await store.event({ ...base, kind: "replay_ok", expectedRoot: r.computed.stateRoot, postedRoot: r.published.stateRoot, lagMs, detail: { entries: r.entries.length, replay_ms: decidedMs - seenMs, ...(live ? {} : { backfill: true }) } });
      await store.setLastBatch(this.id, b.batchIndex);
      log.info({ event: "replay_ok", rollup: this.id, batch: b.batchIndex, entries: r.entries.length, ms: decidedMs - seenMs, lag_ms: lagMs, backfill: live ? undefined : true });
      return;
    }
    this.mismatches++;
    this.handled.add(b.batchIndex);
    // the challenge is a race against other watchers: start it BEFORE any log line or database write (those cost seconds to a remote database)
    const challengeNow = this.canChallenge && this.d.tx ? this.challenge(b, r, bt, rawLag) : undefined;
    log.warn({ event: "replay_mismatch", rollup: this.id, batch: b.batchIndex, mismatch: r.mismatch, detect_ms: rawLag, expected: r.computed.stateRoot, posted: r.published.stateRoot });
    await store.event({ ...base, kind: "replay_mismatch", expectedRoot: r.computed.stateRoot, postedRoot: r.published.stateRoot, lagMs, detail: { mismatch: r.mismatch, ours: this.ours, detect_ms: lagMs, replay_ms: decidedMs - seenMs } });
    if (!challengeNow) { log.warn({ event: "fraud_detected_not_challenged", rollup: this.id, batch: b.batchIndex, why: this.ours ? "no key" : "other rollup: log only" }); return; }
    await challengeNow;
  }

  private async challenge(b: BatchView, r: BatchReplay, bt: number | undefined, detectMs: number | undefined) {
    const { tx, rest, store, log } = this.d;
    if (!tx) return;
    if (!/submitted|challenged/i.test(b.status)) return;
    let fc;
    try { fc = buildFraudCase({ chainId: this.d.chainId, rollupId: this.id }, b, r); }
    catch (e) { log.error({ event: "fraud_proof_failed", rollup: this.id, batch: b.batchIndex, err: ops.errText(e) }); return; }
    if (!fc.fraud) { log.error({ event: "challenge_refused_locally", rollup: this.id, batch: b.batchIndex, why: "checkQledgerFraud says the batch is honest; never send a challenge that would lose" }); return; }
    const beforeP = rest.getBalance(tx.address).then(BigInt); // read in parallel with the send: nothing waits for it
    const t0 = Date.now();
    // fixed fee: no gas simulation round trip on the critical path (the last challenge used 355,084 gas)
    let o: ops.Outcome;
    try { o = ops.txOutcome(await tx.challengeBatch({ rollupId: this.id, batchIndex: b.batchIndex, proof: fc.proof }, { fee: CHALLENGE_FEE })); } catch (e) { o = ops.thrownOutcome(e); }
    const doneMs = Date.now();
    const challengeMs = bt ? Math.max(0, doneMs - bt) : undefined;
    const detail = { detect_ms: detectMs, challenge_ms: challengeMs, send_ms: doneMs - t0, proof_bytes: fc.proof.length, ok: o.ok, kind: o.kind, err: o.error, height: o.height, honest_root: ops.hexNo0x(Buffer.from(fc.honest.stateRoot).toString("hex")) };
    log[o.ok ? "warn" : "error"]({ event: o.ok ? "challenge_sent" : "challenge_failed", rollup: this.id, batch: b.batchIndex, tx: o.tx || undefined, ...detail, ms: doneMs - t0 });
    await store.event({ rollupId: this.id, batchIndex: b.batchIndex, kind: "challenge_sent", expectedRoot: Buffer.from(fc.honest.stateRoot).toString("hex"), postedRoot: b.stateRoot, lagMs: challengeMs, detail, l1Height: o.height || undefined });
    if (o.ok) {
      this.challenged.set(b.batchIndex, { tx: o.tx, sentMs: doneMs, balanceBefore: await beforeP.catch(() => 0n) });
      await store.challenge({ rollupId: this.id, batchIndex: b.batchIndex, challenger: tx.address, proofHash: createHash("sha256").update(fc.proof).digest(), l1Tx: o.tx, outcome: "pending" });
    }
  }

  /** After a challenge: watch the batch flip to rejected, then record the win and the reward actually received. */
  private async trackChallenges(batches: BatchView[]) {
    const { rest, store, log, tx } = this.d;
    for (const [idx, c] of [...this.challenged]) {
      const b = batches.find((x) => x.batchIndex === idx) ?? (await rest.getBatch(this.id, idx).catch(() => undefined));
      if (!b || /submitted/i.test(b.status)) continue;
      this.challenged.delete(idx);
      const won = /reject/i.test(b.status);
      const after = tx ? BigInt(await rest.getBalance(tx.address)) : c.balanceBefore;
      const reward = (after - c.balanceBefore).toString();
      log.warn({ event: won ? "challenge_won" : "challenge_lost", rollup: this.id, batch: idx, tx: c.tx, status: b.status, balance_delta_uqor: reward, ms: Date.now() - c.sentMs });
      await store.event({ rollupId: this.id, batchIndex: idx, kind: won ? "challenge_won" : "challenge_lost", detail: { status: b.status, balance_delta_uqor: reward, since_challenge_ms: Date.now() - c.sentMs } });
      await store.setChallengeOutcome(c.tx, won ? "won" : "lost", won ? reward : undefined);
    }
  }
}
