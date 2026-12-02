// P0.3 — deterministic replay of a qledger-v1 rollup (docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md §8.1).
// One implementation shared by the facilitator (effective state before posting), operator (batch
// planning cross-check) and watchtower (independent verification). Never uses transitionRootValidator.
import {
  QledgerLedger, executeQledger, fetchQledgerEntries, qledgerAccumulate, bytesToHex, postedDataHash,
  type QledgerEntry, type QledgerResult, type QledgerWithdrawal, type RestClient, type BatchView,
} from "@qorechain/rdk";

export interface ReplayEnv { chainId: string; rollupId: string }

export interface BatchReplay {
  batchIndex: number;
  entries: QledgerEntry[];
  result: QledgerResult;
  /** hex roots we computed vs what the chain batch published */
  computed: { stateRoot: string; withdrawalsRoot: string };
  published: { stateRoot: string; withdrawalsRoot: string };
  ok: boolean;
  /** which root disagrees, when !ok */
  mismatch: ("state" | "withdrawals")[];
  /** state before this batch and the inbox accumulator at its start: exactly what a fraud proof needs */
  parent: QledgerLedger;
  accFrom: string;
}

const hex = (b: Uint8Array) => bytesToHex(b).toLowerCase();
const norm = (s: string) => s.replace(/^0x/, "").toLowerCase();

/** The batch's inbox range: `inboxStart` is exclusive, `inboxEnd` inclusive. */
export function batchRange(b: BatchView): { from: number; to: number } {
  const r = b as unknown as { inboxStart?: number | string; inboxEnd?: number | string };
  if (r.inboxStart === undefined || r.inboxEnd === undefined) throw new Error(`batch ${b.batchIndex} has no inbox range (not a based rollup?)`);
  return { from: Number(r.inboxStart), to: Number(r.inboxEnd) };
}

/** Apply entries to a ledger in order; return the roots a batch over exactly these entries must publish. */
export function applyEntries(env: ReplayEnv, ledger: QledgerLedger, entries: QledgerEntry[]): QledgerResult {
  return executeQledger(env, ledger, entries);
}

/**
 * Replays a rollup batch by batch from its first inbox entry. Holds the ledger after the last
 * batch it replayed; `advance` must be called with consecutive batches, in order.
 */
export class RollupReplayer {
  ledger = new QledgerLedger();
  /** inbox accumulator after the last replayed batch ("" = start of the inbox) */
  acc = "";
  next = 0;
  /** withdrawals each replayed batch committed (global indices), by batch index */
  withdrawals = new Map<number, QledgerWithdrawal[]>();
  private rest: RestClient;
  readonly env: ReplayEnv;
  /** reads the transactions of one block (REST `/cosmos/tx/v1beta1/txs/block/{height}`); injectable for tests */
  private blockTxs: (height: number) => Promise<{ messages: Record<string, unknown>[] }[]>;
  constructor(rest: RestClient, env: ReplayEnv, o: { restUrl?: string; blockTxs?: (height: number) => Promise<{ messages: Record<string, unknown>[] }[]> } = {}) { // no parameter properties: plain `node` strips types
    this.rest = rest; this.env = env;
    this.blockTxs = o.blockTxs ?? (async (h) => {
      if (!o.restUrl) throw new Error("no restUrl for block reads");
      const j = (await (await fetch(`${o.restUrl}/cosmos/tx/v1beta1/txs/block/${h}`, { signal: AbortSignal.timeout(8000) })).json()) as { txs?: { body?: { messages?: Record<string, unknown>[] } }[] };
      return (j.txs ?? []).map((t) => ({ messages: t.body?.messages ?? [] }));
    });
  }

  /** New inbox entries one by one: the posted-data view gives height, poster, payload hash and the accumulator at that sequence; the payload is read from that block only. */
  async incremental(from: number, to: number, accFrom: string): Promise<QledgerEntry[]> {
    const out: QledgerEntry[] = [], blocks = new Map<number, Promise<{ messages: Record<string, unknown>[] }[]>>();
    let acc = accFrom, want = "";
    const seqs = Array.from({ length: Math.max(0, to - from) }, (_, i) => from + 1 + i);
    const views = await Promise.all(seqs.map((seq) => this.rest.getPostedData(this.env.rollupId, seq))); // in parallel: they are independent reads
    for (const pv of views) if (!blocks.has(pv.height)) blocks.set(pv.height, this.blockTxs(pv.height));
    for (const pv of views) {
      const seq = pv.sequence, txs = await blocks.get(pv.height)!;
      let payload: Uint8Array | undefined;
      for (const t of txs) for (const m of t.messages) {
        if (m["@type"] !== "/qorechain.rdk.v1.MsgPostRollupData" || String(m.poster) !== pv.poster) continue;
        const d = Uint8Array.from(Buffer.from(String(m.data ?? ""), "base64"));
        if (bytesToHex(postedDataHash(d)).toLowerCase() === pv.dataHash.replace(/^0x/, "").toLowerCase()) payload = d;
      }
      if (!payload) throw new Error(`entry ${seq}: payload not found in block ${pv.height} (a deposit, or not indexed yet)`);
      out.push({ height: pv.height, poster: pv.poster, payload });
      want = pv.inboxAcc;
    }
    if (out.length) {
      const got = hex(qledgerAccumulate({ ...this.env, from, accFrom: acc, entries: out }));
      if (got !== norm(want)) throw new Error("incremental read does not match the chain's accumulator");
    }
    void acc; return out;
  }

  // Prefetch: entries after inbox sequence `pf.base`, already read and accumulator-checked, so a new batch is judged from memory instead of a
  // full transaction-index search on the critical path. `pf.acc` is the accumulator after the last prefetched entry.
  private pf: { base: number; baseAcc: string; seq: number; acc: string; entries: QledgerEntry[] } = { base: 0, baseAcc: "", seq: 0, acc: "", entries: [] };
  private pfLock: Promise<unknown> = Promise.resolve();
  private lastFull = 0;
  prefetchedSeq() { return this.pf.seq; }
  /** Read inbox entries up to `headSeq` into memory. Safe to call on every block; never overlaps itself; a failure only means the next batch is fetched the slow way. */
  prefetch(headSeq: number): Promise<number> {
    const run = this.pfLock.then(async () => {
      if (headSeq <= this.pf.seq) return 0;
      const from = this.pf.seq;
      let entries: QledgerEntry[];
      try { entries = await this.incremental(from, headSeq, this.pf.acc); }
      catch { // anything unusual (a deposit entry, a block not indexed yet): the full search, at most once per 30 s
        if (Date.now() - this.lastFull < 30_000) return 0;
        this.lastFull = Date.now(); entries = await fetchQledgerEntries(this.rest, { ...this.env, from, to: headSeq, accFrom: this.pf.acc });
      }
      this.pf = { ...this.pf, seq: headSeq, acc: hex(qledgerAccumulate({ ...this.env, from, accFrom: this.pf.acc, entries })), entries: [...this.pf.entries, ...entries] };
      return entries.length;
    });
    this.pfLock = run.catch(() => undefined);
    return run;
  }
  /** inbox sequence at the end of the last replayed batch */
  private boundarySeq = 0;
  private async entriesFor(from: number, to: number): Promise<QledgerEntry[]> {
    await this.pfLock; // an in-flight prefetch is nearly always the faster way to the entries
    const p = this.pf;
    if (from === this.boundarySeq && p.base === from && to <= p.seq && p.baseAcc === this.acc) return p.entries.slice(0, to - from);
    return to > from ? fetchQledgerEntries(this.rest, { ...this.env, from, to, accFrom: this.acc }) : [];
  }

  async advance(batch: BatchView): Promise<BatchReplay> {
    // a rejected batch frees its index for the next one; accepted batches replay in order
    if (batch.batchIndex < this.next) throw new Error(`expected batch ${this.next}, got ${batch.batchIndex}`);
    const { from, to } = batchRange(batch);
    const parent = this.ledger.clone();
    const accFrom = this.acc;
    const entries = to > from ? await this.entriesFor(from, to) : [];
    const result = executeQledger(this.env, this.ledger, entries);
    const accNext = qledgerAccumulate({ ...this.env, from, accFrom: this.acc, entries });
    const computed = { stateRoot: hex(result.stateRoot), withdrawalsRoot: hex(result.withdrawalsRoot) };
    const published = { stateRoot: norm(batch.stateRoot), withdrawalsRoot: norm(batch.withdrawalsRoot ?? "") };
    const mismatch: BatchReplay["mismatch"] = [];
    if (computed.stateRoot !== published.stateRoot) mismatch.push("state");
    if (computed.withdrawalsRoot !== published.withdrawalsRoot) mismatch.push("withdrawals");
    // advance only on agreement: after a mismatch our ledger would diverge from a (possibly honest) successor
    if (mismatch.length) this.ledger = parent; // keep the parent: the batch is (maybe) fraud, not our state
    else {
      this.acc = hex(accNext); this.next = batch.batchIndex + 1; this.withdrawals.set(batch.batchIndex, result.withdrawals);
      if (from === this.boundarySeq && this.pf.base === from && to <= this.pf.seq) this.pf = { base: to, baseAcc: this.acc, seq: this.pf.seq, acc: this.pf.acc, entries: this.pf.entries.slice(to - from) }; // drop what was consumed
      else this.pf = { base: to, baseAcc: this.acc, seq: to, acc: this.acc, entries: [] }; // cache did not line up: start again from here
      this.boundarySeq = to;
    }
    return { batchIndex: batch.batchIndex, entries, result, computed, published, ok: !mismatch.length, mismatch, parent, accFrom };
  }

  /** Replay every batch in `batches` not yet replayed (rejected ones are skipped); stops at the first mismatch. */
  async sync(batches: BatchView[]): Promise<BatchReplay[]> {
    const out: BatchReplay[] = [];
    for (const b of [...batches].sort((a, c) => a.batchIndex - c.batchIndex)) {
      if (b.batchIndex < this.next || /reject/i.test(b.status)) continue;
      const r = await this.advance(b);
      out.push(r);
      if (!r.ok) break;
    }
    return out;
  }
}
