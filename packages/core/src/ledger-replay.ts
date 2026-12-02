// P0.3 — deterministic replay of a qledger-v1 rollup (docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md §8.1).
// One implementation shared by the facilitator (effective state before posting), operator (batch
// planning cross-check) and watchtower (independent verification). Never uses transitionRootValidator.
import {
  QledgerLedger, executeQledger, fetchQledgerEntries, qledgerAccumulate, bytesToHex,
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
  constructor(rest: RestClient, env: ReplayEnv) { this.rest = rest; this.env = env; } // no parameter properties: plain `node` strips types

  async advance(batch: BatchView): Promise<BatchReplay> {
    // a rejected batch frees its index for the next one; accepted batches replay in order
    if (batch.batchIndex < this.next) throw new Error(`expected batch ${this.next}, got ${batch.batchIndex}`);
    const { from, to } = batchRange(batch);
    const parent = this.ledger.clone();
    const accFrom = this.acc;
    const entries = to > from ? await fetchQledgerEntries(this.rest, { ...this.env, from, to, accFrom: this.acc }) : [];
    const result = executeQledger(this.env, this.ledger, entries);
    const accNext = qledgerAccumulate({ ...this.env, from, accFrom: this.acc, entries });
    const computed = { stateRoot: hex(result.stateRoot), withdrawalsRoot: hex(result.withdrawalsRoot) };
    const published = { stateRoot: norm(batch.stateRoot), withdrawalsRoot: norm(batch.withdrawalsRoot ?? "") };
    const mismatch: BatchReplay["mismatch"] = [];
    if (computed.stateRoot !== published.stateRoot) mismatch.push("state");
    if (computed.withdrawalsRoot !== published.withdrawalsRoot) mismatch.push("withdrawals");
    // advance only on agreement: after a mismatch our ledger would diverge from a (possibly honest) successor
    if (mismatch.length) this.ledger = parent; // keep the parent: the batch is (maybe) fraud, not our state
    else { this.acc = hex(accNext); this.next = batch.batchIndex + 1; this.withdrawals.set(batch.batchIndex, result.withdrawals); }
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
