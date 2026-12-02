// Neon persistence for the watchtower (T-12 watch_events, T-13 challenges, T-16 chain_cursor, T-18 rollups_watched). Best effort.
import { db, watchEvents, challenges, rollupsWatched, chainCursor, eq, sql } from "@turnstile/db";
import * as ops from "@turnstile/core/ops";

type Ev = { rollupId: string; batchIndex?: number; kind: "batch_seen" | "replay_ok" | "replay_mismatch" | "challenge_sent" | "challenge_won" | "challenge_lost" | "lag";
  expectedRoot?: string; postedRoot?: string; lagMs?: number; detail?: Record<string, unknown>; l1Height?: number };

export interface WatchStore {
  enabled: boolean;
  ensureRollup(id: string, owner: string | undefined, vm: string, ours: boolean): Promise<void>;
  event(e: Ev): Promise<void>;
  challenge(c: { rollupId: string; batchIndex: number; challenger: string; proofHash: Buffer; l1Tx: string; outcome: string; rewardUqor?: string; drill?: boolean }): Promise<void>;
  setChallengeOutcome(l1Tx: string, outcome: string, rewardUqor?: string): Promise<void>;
  setLastBatch(rollupId: string, idx: number): Promise<void>;
  setCursor(name: string, height: number): Promise<void>;
}

const hex = (s?: string) => (s ? Buffer.from(ops.hexNo0x(s), "hex") : null);

export function makeWatchStore(log: ops.Logger, url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL): WatchStore {
  if (!url) {
    log.warn({ event: "db_disabled", reason: "DATABASE_URL not set" });
    const none = async () => undefined;
    return { enabled: false, ensureRollup: none, event: none, challenge: none, setChallengeOutcome: none, setLastBatch: none, setCursor: none };
  }
  const d = db(url);
  const safe = async (what: string, fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { log.error({ event: "db_error", what, err: ops.errText(e) }); } };
  return {
    enabled: true,
    ensureRollup: (id, owner, vm, ours) => safe("ensureRollup", () => d.insert(rollupsWatched).values({ rollupId: id, owner: owner ?? null, executionVm: vm, ours }).onConflictDoNothing()),
    event: (e) => safe("event", () => d.insert(watchEvents).values({
      rollupId: e.rollupId, batchIndex: e.batchIndex === undefined ? null : BigInt(e.batchIndex), kind: e.kind, expectedRoot: hex(e.expectedRoot), postedRoot: hex(e.postedRoot),
      lagMs: e.lagMs ?? null, detail: e.detail ?? null, l1Height: e.l1Height === undefined ? null : BigInt(e.l1Height) })),
    challenge: (c) => safe("challenge", () => d.insert(challenges).values({ rollupId: c.rollupId, batchIndex: BigInt(c.batchIndex), challenger: c.challenger, proofHash: c.proofHash, l1Tx: c.l1Tx,
      outcome: c.outcome, rewardUqor: c.rewardUqor ?? null, drill: c.drill ?? false }).onConflictDoNothing()),
    setChallengeOutcome: (l1Tx, outcome, reward) => safe("setChallengeOutcome", () => d.update(challenges).set({ outcome, ...(reward ? { rewardUqor: reward } : {}) }).where(eq(challenges.l1Tx, l1Tx))),
    setLastBatch: (id, idx) => safe("setLastBatch", () => d.update(rollupsWatched).set({ lastBatchIndex: BigInt(idx) }).where(eq(rollupsWatched.rollupId, id))),
    setCursor: (name, h) => safe("setCursor", () => d.insert(chainCursor).values({ name, height: BigInt(h) }).onConflictDoUpdate({ target: chainCursor.name, set: { height: BigInt(h), updatedAt: sql`now()` } })),
  };
}
