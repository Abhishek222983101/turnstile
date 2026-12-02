// P5.1: reconcile Neon with the chain. Idempotent: every statement is an upsert or a monotone status move, so running a
// cycle twice, or from scratch, gives the same rows. The chain is the source of truth (SYSTEM-ARCHITECTURE principle P2).
import { createHash } from "node:crypto";
import { decodeQledgerTx, fetchQledgerEntries, qledgerAccumulate, bytesToHex, EMPTY_INBOX_ACC, type QledgerEntry } from "@qorechain/rdk";
import type { BatchView, RestClient } from "@qorechain/rdk";
import { db, sql, batches, challenges, chainCursor, eq } from "@turnstile/db";
import { ops } from "@turnstile/core";

type Db = ReturnType<typeof db>;
export type BatchStatusDb = "submitted" | "challenged" | "final" | "reverted";

export function batchStatusOf(chain: string): BatchStatusDb {
  const s = chain.toUpperCase();
  if (ops.isFinalStatus(chain)) return "final";
  if (s.includes("REJECT") || s.includes("REVERT")) return "reverted";
  if (s.includes("CHALLENGE")) return "challenged";
  return "submitted";
}

export interface CycleResult { batchesUpdated: number; paymentsBatched: number; paymentsFinal: number; challengesUpserted: number; inboxHead: number; inboxRows: number; height: number }

export async function cycle(a: { d: Db; rest: RestClient; restUrl: string; rollupId: string; log: (e: Record<string, unknown>) => void; ours?: Set<string> }): Promise<CycleResult> {
  const { d, rest, rollupId } = a;
  // 1. batch status from chain
  const chain = await rest.listBatches(rollupId);
  let batchesUpdated = 0;
  for (const b of chain as BatchView[]) {
    const want = batchStatusOf(b.status);
    const r = await d.update(batches).set({ status: want }).where(sql`${batches.rollupId} = ${rollupId} and ${batches.batchIndex} = ${b.batchIndex} and ${batches.status} <> ${want}`).returning({ i: batches.batchIndex });
    batchesUpdated += r.length;
  }
  // 2. payments follow their batch: posted -> batched -> final (a rejected batch sends them back to posted: the entries are re-batched)
  const pb = await d.execute(sql`update payments p set status='batched', updated_at=now() from inbox_posts i where p.post_id=i.id and i.batch_index is not null and p.status='posted' returning p.id`);
  const pf = await d.execute(sql`update payments p set status='final', updated_at=now() from inbox_posts i, batches b where p.post_id=i.id and b.rollup_id=i.rollup_id and b.batch_index=i.batch_index and b.status='final' and p.status in ('posted','batched') returning p.id`);
  // 3. challenges, from the chain's own transaction log
  let challengesUpserted = 0;
  const drillCur = await d.select().from(chainCursor).where(eq(chainCursor.name, "operator:drill-batch")).limit(1);
  const drillBatch = drillCur[0] ? Number(drillCur[0].height) - 1 : -1;
  const url = `${a.restUrl}/cosmos/tx/v1beta1/txs?query=${encodeURIComponent("message.action='/qorechain.rdk.v1.MsgChallengeBatch'")}&order_by=ORDER_BY_DESC&limit=50`;
  const res = (await (await fetch(url, { signal: AbortSignal.timeout(20_000) })).json()) as { tx_responses?: { txhash: string; code: number; height: string; tx: { body: { messages: Record<string, unknown>[] } } }[] };
  for (const t of res.tx_responses ?? []) {
    const m = t.tx.body.messages[0] ?? {};
    const rid = String(m.rollup_id ?? m.rollupId ?? "");
    if (rid !== rollupId) continue;
    const idx = Number(m.batch_index ?? m.batchIndex);
    const challenger = String(m.challenger ?? "");
    const proofHash = createHash("sha256").update(String(m.proof ?? m.fraud_proof ?? t.txhash)).digest();
    const outcome = t.code === 0 ? "won" : "lost";
    const r = await d.insert(challenges).values({ rollupId, batchIndex: BigInt(idx), challenger, proofHash, l1Tx: t.txhash, outcome, drill: idx === drillBatch })
      .onConflictDoUpdate({ target: challenges.l1Tx, set: { outcome } }).returning({ id: challenges.id });
    challengesUpserted += r.length;
  }
  // 4. reconciliation numbers: chain inbox head vs rows we hold
  const inbox = await rest.getInbox(rollupId);
  const rows = await d.execute(sql`select count(*)::int as n from inbox_posts where rollup_id=${rollupId}`);
  const inboxRows = Number((rows.rows[0] as { n: number }).n);
  const tip = (await (await fetch(`${a.restUrl}/cosmos/base/tendermint/v1beta1/blocks/latest`, { signal: AbortSignal.timeout(10_000) })).json()) as { block?: { header?: { height?: string } } };
  const height = Number(tip.block?.header?.height ?? 0);
  await d.insert(chainCursor).values({ name: `indexer:${rollupId}`, height: BigInt(height) }).onConflictDoUpdate({ target: chainCursor.name, set: { height: BigInt(height), updatedAt: new Date() } });
  return { batchesUpdated, paymentsBatched: pb.rows.length, paymentsFinal: pf.rows.length, challengesUpserted, inboxHead: inbox.headSequence, inboxRows, height };
}


/** Every inbox post gets a row (kind, poster, bytes, height, batch), so batch pages list all of them. Entries are verified against the chain's
 *  inbox accumulator by fetchQledgerEntries; the first pass reads from the start, later passes only the new ones. */
const mem = { entries: [] as QledgerEntry[], acc: "" };
export async function backfillInbox(a: { d: Db; rest: RestClient; rollupId: string; chainId: string; head: number }): Promise<{ inserted: number; have: number }> {
  const { d, rest, rollupId, chainId, head } = a;
  if (head > mem.entries.length) {
    const from = mem.entries.length;
    const fresh = await fetchQledgerEntries(rest, { chainId, rollupId, from, to: head, accFrom: mem.acc || EMPTY_INBOX_ACC });
    mem.acc = bytesToHex(qledgerAccumulate({ chainId, rollupId, from, accFrom: mem.acc || EMPTY_INBOX_ACC, entries: fresh })).toLowerCase();
    mem.entries.push(...fresh);
  }
  const known = new Set(((await d.execute(sql`select inbox_seq from inbox_posts where rollup_id=${rollupId} and inbox_seq is not null`)).rows as { inbox_seq: string }[]).map((r) => Number(r.inbox_seq)));
  const ranges = (await d.execute(sql`select batch_index, inbox_from, inbox_to from batches where rollup_id=${rollupId} and status<>'reverted' order by batch_index`)).rows as { batch_index: string; inbox_from: string; inbox_to: string }[];
  let inserted = 0;
  for (let i = 0; i < mem.entries.length; i++) {
    const seq = i + 1; if (known.has(seq)) continue;
    const e = mem.entries[i]!, tx = e.poster.startsWith("deposit:") ? undefined : decodeQledgerTx(e.payload);
    const kind = e.poster.startsWith("deposit:") ? "deposit" : tx ? (tx.kind === 2 ? "withdraw" : "exact_payment") : "other";
    const batch = ranges.find((r) => seq > Number(r.inbox_from) && seq <= Number(r.inbox_to));
    await d.execute(sql`insert into inbox_posts (rollup_id, kind, poster, payload_hash, bytes, l1_height, inbox_seq, batch_index, status) select ${rollupId}, ${kind}::post_kind, ${e.poster}, decode(${createHash("sha256").update(e.payload).digest("hex")},'hex'), ${e.payload.length}, ${Number(e.height)}, ${seq}, ${batch ? Number(batch.batch_index) : null}, ${batch ? "batched" : "posted"} where not exists (select 1 from inbox_posts where rollup_id=${rollupId} and inbox_seq=${seq})`);
    inserted++;
  }
  await d.execute(sql`insert into chain_cursor (name, height) values (${"inbox:" + rollupId}, ${head}) on conflict (name) do update set height=${head}, updated_at=now()`);
  return { inserted, have: mem.entries.length };
}
