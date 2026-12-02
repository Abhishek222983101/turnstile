// Effective L2 state: the qledger ledger obtained by replaying the WHOLE inbox (batched or not) in order.
// A batch executes the inbox in this exact order, so this is the state the next batch will commit to.
// The facilitator checks every payment against it before posting, because a wrong-nonce or underfunded
// qledger tx is silently skipped on chain (TRD §11) and must never be posted.
import {
  QledgerLedger, executeQledger, fetchQledgerEntries, qledgerAccumulate, bytesToHex,
  type QledgerEntry, type RestClient,
} from "@qorechain/rdk";
import type { ReplayEnv } from "./ledger-replay.ts";

/** What the ledger needs from the chain; the real one wraps `RestClient`, tests use an in-memory inbox. */
export interface InboxSource {
  head(): Promise<{ headSequence: number; headAcc: string }>;
  entries(from: number, to: number, accFrom: string): Promise<QledgerEntry[]>;
}

export const restInbox = (rest: RestClient, env: ReplayEnv): InboxSource => ({
  async head() { const i = await rest.getInbox(env.rollupId); return { headSequence: Number(i.headSequence), headAcc: i.headAcc }; },
  entries: (from, to, accFrom) => fetchQledgerEntries(rest, { ...env, from, to, accFrom }),
});

const norm = (s: string) => s.replace(/^0x/, "").toLowerCase();

export class EffectiveLedger {
  readonly ledger = new QledgerLedger();
  /** inbox accumulator after `seq` ("" = before the first entry) */
  acc = "";
  seq = 0;
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private src: InboxSource, readonly env: ReplayEnv) {}

  /** Serialise every mutation (post confirmation, tail sync) so the ledger is never read half-applied. */
  private lock<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }

  /** Replay everything the chain holds beyond what we have. Returns the number of entries applied. */
  sync(): Promise<number> { return this.lock(() => this.syncUnlocked()); }

  private async syncUnlocked(): Promise<number> {
    const { headSequence } = await this.src.head();
    if (headSequence <= this.seq) return 0;
    const entries = await this.src.entries(this.seq, headSequence, this.acc);
    executeQledger(this.env, this.ledger, entries);
    this.acc = bytesToHex(qledgerAccumulate({ ...this.env, from: this.seq, accFrom: this.acc, entries })).toLowerCase();
    this.seq = headSequence;
    return entries.length;
  }

  /**
   * Account for a post we just made, without re-reading the chain: `seq` and `inboxAcc` come from the
   * `rdk_data_posted` event of our own tx. If other entries slipped in before ours, fall back to a full sync.
   * Returns whether the accumulator we computed equals the chain's (it must).
   */
  confirmPost(p: { seq: number; inboxAcc: string; poster: string; height: number; payload: Uint8Array }): Promise<boolean> {
    return this.lock(async () => {
      if (p.seq === this.seq + 1) {
        const e: QledgerEntry = { height: p.height, poster: p.poster, payload: p.payload };
        const acc = bytesToHex(qledgerAccumulate({ ...this.env, from: this.seq, accFrom: this.acc, entries: [e] })).toLowerCase();
        if (acc === norm(p.inboxAcc)) {
          executeQledger(this.env, this.ledger, [e]);
          this.acc = acc; this.seq = p.seq;
          return true;
        }
      }
      await this.syncUnlocked();
      return this.seq >= p.seq && (this.seq > p.seq || this.acc === norm(p.inboxAcc));
    });
  }

  account(id: Uint8Array) { return this.ledger.get(id); }
}
