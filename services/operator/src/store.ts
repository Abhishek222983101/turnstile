// Neon persistence for the operator (T-08/T-09/T-10/T-11/T-16/T-18). Best-effort: the chain is the source of truth,
// so a DB outage is logged and never stops batching. Every write is an idempotent upsert keyed like the schema.
import { db, batches, withdrawals, receipts, rollupsWatched, inboxPosts, chainCursor, sql, eq, and, gt, lte } from "@turnstile/db";
import * as ops from "@turnstile/core/ops";
import type { Logger } from "@turnstile/core/ops";

export type BatchRow = typeof batches.$inferInsert;
const STATUS: Record<string, "submitted" | "challenged" | "final" | "reverted"> = { submitted: "submitted", challenged: "challenged", finalized: "final", rejected: "reverted" };
export const dbBatchStatus = (chain: string) => STATUS[chain] ?? "submitted";

export interface Store {
  enabled: boolean;
  ensureRollup(id: string, owner: string): Promise<void>;
  upsertBatch(r: BatchRow): Promise<void>;
  setBatchStatus(rollupId: string, idx: number, status: string): Promise<void>;
  setAnchor(rollupId: string, idx: number, sig: Buffer): Promise<void>;
  markPostsBatched(rollupId: string, from: number, to: number, idx: number): Promise<void>;
  upsertWithdrawal(r: typeof withdrawals.$inferInsert): Promise<void>;
  executedWithdrawals(rollupId: string): Promise<Set<string>>;
  markExecuted(rollupId: string, wIndex: string, tx: string | null): Promise<void>;
  knownBatchTx(rollupId: string): Promise<Map<number, string>>;
  upsertReceipt(r: { rollupId: string; batchIndex: number; settlement: unknown; exit: unknown | null; verified: boolean }): Promise<void>;
  setCursor(name: string, height: number): Promise<void>;
  getCursor(name: string): Promise<number | undefined>;
}

export function makeStore(log: Logger, url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL): Store {
  if (!url) {
    log.warn({ event: "db_disabled", reason: "DATABASE_URL not set" });
    const none = async () => undefined as never;
    return { enabled: false, ensureRollup: none, upsertBatch: none, setBatchStatus: none, setAnchor: none, markPostsBatched: none, upsertWithdrawal: none,
      executedWithdrawals: async () => new Set(), markExecuted: none, knownBatchTx: async () => new Map(), upsertReceipt: none, setCursor: none, getCursor: async () => undefined };
  }
  const d = db(url);
  const safe = async <T>(what: string, fn: () => Promise<T>, fallback?: T): Promise<T> => {
    try { return await fn(); } catch (e) { log.error({ event: "db_error", what, err: ops.errText(e) }); return fallback as T; }
  };
  return {
    enabled: true,
    ensureRollup: (id, owner) => safe("ensureRollup", async () => { await d.insert(rollupsWatched).values({ rollupId: id, owner, executionVm: "qledger-v1", ours: true }).onConflictDoNothing(); }),
    upsertBatch: (r) => safe("upsertBatch", async () => {
      await d.insert(batches).values(r).onConflictDoUpdate({ target: [batches.rollupId, batches.batchIndex], set: { status: r.status, ...(r.anchorSig ? { anchorSig: r.anchorSig } : {}) } });
      await d.update(rollupsWatched).set({ lastBatchIndex: r.batchIndex }).where(eq(rollupsWatched.rollupId, r.rollupId));
    }),
    setBatchStatus: (rollupId, idx, status) => safe("setBatchStatus", async () => { await d.update(batches).set({ status: dbBatchStatus(status) }).where(and(eq(batches.rollupId, rollupId), eq(batches.batchIndex, BigInt(idx)))); }),
    setAnchor: (rollupId, idx, sig) => safe("setAnchor", async () => { await d.update(batches).set({ anchorSig: sig }).where(and(eq(batches.rollupId, rollupId), eq(batches.batchIndex, BigInt(idx)))); }),
    markPostsBatched: (rollupId, from, to, idx) => safe("markPostsBatched", async () => {
      await d.update(inboxPosts).set({ batchIndex: BigInt(idx), status: "batched", updatedAt: new Date() })
        .where(and(eq(inboxPosts.rollupId, rollupId), gt(inboxPosts.inboxSeq, BigInt(from)), lte(inboxPosts.inboxSeq, BigInt(to))));
    }),
    upsertWithdrawal: (r) => safe("upsertWithdrawal", async () => {
      await d.insert(withdrawals).values(r).onConflictDoUpdate({ target: [withdrawals.rollupId, withdrawals.wIndex], set: { status: r.status, execTx: r.execTx ?? sql`${withdrawals.execTx}`, updatedAt: new Date() } });
    }),
    executedWithdrawals: (rollupId) => safe("executedWithdrawals", async () => {
      const rows = await d.select({ w: withdrawals.wIndex }).from(withdrawals).where(and(eq(withdrawals.rollupId, rollupId), eq(withdrawals.status, "executed")));
      return new Set(rows.map((r) => String(r.w)));
    }, new Set<string>()),
    markExecuted: (rollupId, wIndex, tx) => safe("markExecuted", async () => {
      await d.update(withdrawals).set({ status: "executed", ...(tx ? { execTx: tx } : {}), updatedAt: new Date() }).where(and(eq(withdrawals.rollupId, rollupId), eq(withdrawals.wIndex, BigInt(wIndex))));
    }),
    knownBatchTx: (rollupId) => safe("knownBatchTx", async () => {
      const rows = await d.select({ i: batches.batchIndex, t: batches.l1Tx }).from(batches).where(eq(batches.rollupId, rollupId));
      return new Map(rows.map((r) => [Number(r.i), r.t]));
    }, new Map<number, string>()),
    upsertReceipt: (r) => safe("upsertReceipt", async () => {
      const exitWi = r.exit ? String((r.exit as { withdrawal: { index: string } }).withdrawal.index) : null;
      // one row per (batch, withdrawal exit) and one batch-only row; replace in place so re-runs never duplicate
      await d.delete(receipts).where(and(eq(receipts.rollupId, r.rollupId), eq(receipts.batchIndex, BigInt(r.batchIndex)),
        exitWi === null ? sql`${receipts.exitFile} is null` : sql`${receipts.exitFile}->'withdrawal'->>'index' = ${exitWi}`));
      await d.insert(receipts).values({ rollupId: r.rollupId, batchIndex: BigInt(r.batchIndex), settlementReceipt: r.settlement as object, exitFile: r.exit as object | null, verifiedChainAt: r.verified ? new Date() : null });
    }),
    setCursor: (name, height) => safe("setCursor", async () => { await d.insert(chainCursor).values({ name, height: BigInt(height) }).onConflictDoUpdate({ target: chainCursor.name, set: { height: BigInt(height), updatedAt: new Date() } }); }),
    getCursor: (name) => safe("getCursor", async () => { const r = await d.select().from(chainCursor).where(eq(chainCursor.name, name)); return r[0] ? Number(r[0].height) : undefined; }, undefined),
  };
}
