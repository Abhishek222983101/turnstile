// Server-only data layer for the read API and the pages. Chain facts come from QoreChain REST; everything we index comes from Neon.
// Every number shown on the site is produced here, with its source (chain or neon) and an `asOf` time.
import "server-only";
import { createRdkClient, RestClient, type BatchView } from "@qorechain/rdk";
import { db, sql } from "@turnstile/db";
import { ops } from "@turnstile/core";
import { fetchMlkemPublicKey } from "@qorechain/qoreseal/network";
import { EVIDENCE, EXPLORER } from "@/data/evidence";

export const ROLLUP = process.env.ROLLUP_ID ?? "turnstile-1";
const rdk = createRdkClient({ network: "testnet" });
export const REST_URL = process.env.QORE_REST ?? rdk.network.endpoints.rest;
export const rest = new RestClient(REST_URL);
export const SERVICES = {
  facilitator: process.env.FACILITATOR_URL ?? "https://facilitator-production-7f4aa7c5.up.railway.app",
  sellers: process.env.SELLERS_URL ?? "https://sellers-production-9b830a21.up.railway.app",
  watchtower: process.env.WATCHTOWER_URL ?? "https://watchtower-production-0e253ec0.up.railway.app",
  operator: process.env.OPERATOR_URL ?? "",
  indexer: process.env.INDEXER_URL ?? "",
} as const;

type Row = Record<string, unknown>;
const rows = async (q: ReturnType<typeof sql>): Promise<Row[]> => (await db().execute(q)).rows as Row[];
const one = async (q: ReturnType<typeof sql>): Promise<Row | undefined> => (await rows(q))[0];
const n = (v: unknown) => Number(v ?? 0);
const s = (v: unknown) => (v === null || v === undefined ? undefined : String(v));
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : undefined);

async function health(url: string): Promise<{ ok: boolean; version?: string; detail?: Record<string, unknown> }> {
  if (!url) return { ok: false };
  try {
    const r = await fetch(`${url}/health`, { signal: AbortSignal.timeout(4000), cache: "no-store" });
    const j = (await r.json()) as Record<string, unknown>;
    return { ok: r.ok && j.ok !== false, version: s(j.version), detail: j };
  } catch { return { ok: false }; }
}

export async function chainTip() {
  const j = (await (await fetch(`${REST_URL}/cosmos/base/tendermint/v1beta1/blocks/latest`, { signal: AbortSignal.timeout(6000), cache: "no-store" })).json()) as { block: { header: { height: string; time: string } } };
  return { height: Number(j.block.header.height), time: j.block.header.time };
}

export async function getStatus() {
  const [tip, f, sl, w, o, ix, c] = await Promise.all([
    chainTip().catch(() => ({ height: 0, time: "" })), health(SERVICES.facilitator), health(SERVICES.sellers), health(SERVICES.watchtower), health(SERVICES.operator), health(SERVICES.indexer),
    one(sql`select (select count(*) from payments where status not in ('voided','failed','skipped')) calls,
                   (select coalesce(sum(amount_uqor),0) from payments where status not in ('voided','failed','skipped')) volume,
                   (select count(*) from batches) batches, (select count(*) from batches where anchor_sig is not null) anchored,
                   (select count(*) from batches where status='final') final_batches,
                   (select count(*) from withdrawals) withdrawals, (select count(*) from withdrawals where status='executed') executed,
                   (select count(*) from sessions) sessions, (select coalesce(sum(calls),0) from sessions) session_calls, (select count(*) from redemptions) redemptions, (select count(*) from challenges) challenges,
                   (select count(*) from inbox_posts) posts, (select coalesce(height,0) from chain_cursor where name='indexer:turnstile-1') indexer_height, (select coalesce(height,0) from chain_cursor where name='inbox:turnstile-1') inbox_head`),
  ]);
  const wt = w.detail as { synced?: boolean; headLag?: number; rollupsWatched?: number } | undefined;
  return {
    ok: f.ok && sl.ok && w.ok,
    chain: { chainId: "qorechain-diana", height: tip.height, blockTimeMs: 1460 },
    services: {
      facilitator: { ok: f.ok, version: f.version }, sellers: { ok: sl.ok, version: sl.version },
      watchtower: { ok: w.ok, lagBlocks: wt?.headLag, synced: wt?.synced, rollupsWatched: wt?.rollupsWatched },
      operator: { ok: SERVICES.operator ? o.ok : undefined }, indexer: { ok: SERVICES.indexer ? ix.ok : undefined },
    },
    indexerHeight: n(c?.indexer_height),
    totals: {
      calls: n(c?.calls), volumeUqor: String(c?.volume ?? "0"), batches: n(c?.batches), anchored: n(c?.anchored), finalBatches: n(c?.final_batches),
      withdrawals: n(c?.withdrawals), withdrawalsExecuted: n(c?.executed), sessions: n(c?.sessions), sessionCalls: n(c?.session_calls), redemptions: n(c?.redemptions), inboxHead: n(c?.inbox_head), paidCalls: n(c?.calls) + n(c?.session_calls), challenges: n(c?.challenges), inboxRows: n(c?.posts),
    },
    asOf: new Date().toISOString(),
  };
}

export async function getRollup() {
  const [r, bs, t] = await Promise.all([rest.getRollup(ROLLUP), rest.listBatches(ROLLUP), getStatus()]);
  const last = (bs as BatchView[]).at(-1);
  const bond = await rest.getSubmitterBond(ROLLUP, r.creator).catch(() => undefined);
  return {
    rollupId: ROLLUP, status: String(r.status).replace("ROLLUP_STATUS_", "").toLowerCase(), executionVm: "qledger-v1", sequencing: "based", creator: r.creator,
    stakeUqor: String(r.stakeAmount), submitterBondUqor: bond ? String(bond.amount) : undefined, challengeWindowS: r.challengeWindowSec ?? 3600,
    batches: bs.length, lastBatch: last ? { index: last.batchIndex, stateRoot: last.stateRoot, final: /FINAL/i.test(last.status), status: last.status } : undefined,
    totals: t.totals, asOf: new Date().toISOString(),
  };
}

export async function listBatches(limit = 20, before?: number) {
  const r = await rows(sql`select batch_index, submitter, encode(state_root,'hex') state_root, encode(withdrawals_root,'hex') withdrawals_root, inbox_from, inbox_to, entries, l1_tx, l1_height,
      window_ends_at, status, anchor_sig is not null as anchored,
      (select id from receipts where receipts.rollup_id=batches.rollup_id and receipts.batch_index=batches.batch_index limit 1) receipt_id
    from batches where rollup_id=${ROLLUP} ${before !== undefined ? sql`and batch_index < ${before}` : sql``} order by batch_index desc limit ${limit + 1}`);
  const items = r.slice(0, limit).map(batchItem);
  return { items, nextCursor: r.length > limit ? String(items.at(-1)!.index) : null };
}
const batchItem = (b: Row) => ({
  index: n(b.batch_index), submitter: s(b.submitter), stateRoot: s(b.state_root), withdrawalsRoot: s(b.withdrawals_root), inboxFrom: n(b.inbox_from), inboxTo: n(b.inbox_to), entries: n(b.entries),
  l1Tx: s(b.l1_tx), l1Height: n(b.l1_height), windowEndsAt: iso(b.window_ends_at), status: String(b.status), anchored: !!b.anchored, receiptId: s(b.receipt_id),
});

export async function getBatch(idx: number) {
  const b = await one(sql`select batch_index, submitter, encode(state_root,'hex') state_root, encode(withdrawals_root,'hex') withdrawals_root, inbox_from, inbox_to, entries, l1_tx, l1_height, window_ends_at, status,
      anchor_sig is not null as anchored, (select id from receipts where receipts.rollup_id=batches.rollup_id and receipts.batch_index=batches.batch_index limit 1) receipt_id from batches where rollup_id=${ROLLUP} and batch_index=${idx}`);
  if (!b) return undefined;
  const [posts, wds, watch] = await Promise.all([
    rows(sql`select kind, poster, bytes, l1_tx, l1_height, inbox_seq, applied, status from inbox_posts where rollup_id=${ROLLUP} and batch_index=${idx} order by inbox_seq`),
    rows(sql`select w_index, recipient, amount_uqor, status, exec_tx from withdrawals where rollup_id=${ROLLUP} and batch_index=${idx} order by w_index`),
    rows(sql`select id, kind, lag_ms, created_at, detail from watch_events where rollup_id=${ROLLUP} and batch_index=${idx} order by id`),
  ]);
  return {
    ...batchItem(b),
    posts: posts.map((p) => ({ kind: String(p.kind), poster: s(p.poster), bytes: n(p.bytes), l1Tx: s(p.l1_tx), l1Height: p.l1_height === null ? undefined : n(p.l1_height), inboxSeq: p.inbox_seq === null ? undefined : n(p.inbox_seq), applied: p.applied ?? undefined, status: String(p.status) })),
    withdrawals: wds.map((w) => ({ index: n(w.w_index), recipient: String(w.recipient), amountUqor: String(w.amount_uqor), status: String(w.status), execTx: s(w.exec_tx) })),
    watch: watch.map((e) => ({ id: String(e.id), kind: String(e.kind), lagMs: e.lag_ms === null ? undefined : n(e.lag_ms), at: iso(e.created_at) })),
  };
}

export async function listPayments(a: { account: string; role?: "payer" | "payee" | "any"; limit?: number }) {
  const role = a.role ?? "any", acc = a.account.toLowerCase();
  const cond = role === "payer" ? sql`encode(p.payer,'hex')=${acc}` : role === "payee" ? sql`encode(p.pay_to,'hex')=${acc}` : sql`(encode(p.payer,'hex')=${acc} or encode(p.pay_to,'hex')=${acc})`;
  const r = await rows(sql`select encode(p.id,'hex') id, encode(p.payer,'hex') payer, encode(p.pay_to,'hex') pay_to, p.nonce, p.amount_uqor, p.status, p.quote_id, p.created_at,
      i.l1_tx post_tx, i.inbox_seq, i.batch_index, s.slug seller, rs.path
    from payments p left join inbox_posts i on i.id=p.post_id left join quotes q on q.id=p.quote_id left join resources rs on rs.id=q.resource_id left join sellers s on s.id=rs.seller_id
    where ${cond} order by p.created_at desc limit ${a.limit ?? 20}`);
  return { items: r.map((p) => ({ paymentId: String(p.id), scheme: "exact", payer: String(p.payer), payTo: String(p.pay_to), amountUqor: String(p.amount_uqor), nonce: String(p.nonce), status: String(p.status), quoteId: String(p.quote_id), resource: p.seller ? `${p.seller} ${p.path}` : undefined, postTx: s(p.post_tx), inboxSeq: p.inbox_seq === null ? undefined : n(p.inbox_seq), batchIndex: p.batch_index === null ? undefined : n(p.batch_index), createdAt: iso(p.created_at) })), nextCursor: null };
}

export async function recentPayments(limit = 12) {
  const r = await rows(sql`select encode(p.id,'hex') id, p.amount_uqor, p.status, p.created_at, i.l1_tx, i.inbox_seq, i.batch_index, s.slug seller
    from payments p left join inbox_posts i on i.id=p.post_id left join quotes q on q.id=p.quote_id left join resources rs on rs.id=q.resource_id left join sellers s on s.id=rs.seller_id order by p.created_at desc limit ${limit}`);
  return r.map((p) => ({ paymentId: String(p.id), amountUqor: String(p.amount_uqor), status: String(p.status), createdAt: iso(p.created_at), l1Tx: s(p.l1_tx), inboxSeq: p.inbox_seq === null ? undefined : n(p.inbox_seq), batchIndex: p.batch_index === null ? undefined : n(p.batch_index), seller: s(p.seller) }));
}

export async function getReceipt(id: string) {
  const r = await one(sql`select id, rollup_id, batch_index, settlement_receipt, payment_receipt, verified_chain_at, verified_evm_tx from receipts where id::text=${id}`);
  if (!r) return undefined;
  return { receiptId: String(r.id), batchIndex: n(r.batch_index), payment: r.payment_receipt ?? undefined, settlement: r.settlement_receipt, verified: { chainAt: iso(r.verified_chain_at), evmTx: s(r.verified_evm_tx) } };
}
export async function listReceipts() {
  return (await rows(sql`select id, batch_index, verified_chain_at, created_at from receipts where rollup_id=${ROLLUP} order by created_at desc limit 20`)).map((r) => ({ receiptId: String(r.id), batchIndex: n(r.batch_index), verifiedAt: iso(r.verified_chain_at), createdAt: iso(r.created_at) }));
}

export async function listSellers() {
  const r = await rows(sql`select s.slug, s.name, s.address, encode(s.pay_to,'hex') pay_to, s.base_url, rs.method, rs.path, rs.price_uqor, rs.description from sellers s left join resources rs on rs.seller_id=s.id and rs.active order by s.slug`);
  const m = new Map<string, { slug: string; name: string; address: string; payTo: string; baseUrl: string; resources: { method: string; path: string; priceUqor: string; schemes: string[]; description: string }[] }>();
  for (const x of r) {
    const k = String(x.slug);
    if (!m.has(k)) m.set(k, { slug: k, name: String(x.name), address: String(x.address), payTo: String(x.pay_to), baseUrl: String(x.base_url), resources: [] });
    if (x.path) m.get(k)!.resources.push({ method: String(x.method), path: String(x.path), priceUqor: String(x.price_uqor), schemes: ["exact"], description: String(x.description) });
  }
  return [...m.values()];
}

export async function watchEvents(a: { rollup?: string; kind?: string; limit?: number }) {
  const r = await rows(sql`select id, rollup_id, batch_index, kind, lag_ms, detail, created_at from watch_events where true ${a.rollup ? sql`and rollup_id=${a.rollup}` : sql``} ${a.kind ? sql`and kind=${a.kind}::watch_kind` : sql``} order by id desc limit ${a.limit ?? 30}`);
  return { items: r.map((e) => ({ id: String(e.id), rollupId: String(e.rollup_id), batchIndex: e.batch_index === null ? undefined : n(e.batch_index), kind: String(e.kind), lagMs: e.lag_ms === null ? undefined : n(e.lag_ms), detail: e.detail ?? undefined, at: iso(e.created_at) })), nextCursor: null };
}
export async function watchSummary() {
  const r = await one(sql`select count(*) filter (where kind='replay_ok') ok, count(*) filter (where kind='replay_mismatch') mismatch, count(*) filter (where kind='challenge_sent') sent,
      count(distinct rollup_id) rollups, percentile_cont(0.5) within group (order by lag_ms) filter (where lag_ms is not null and lag_ms < 60000 and kind in ('replay_ok','replay_mismatch')) p50 from watch_events`);
  const ch = await rows(sql`select challenger, outcome, drill, l1_tx, batch_index, created_at from challenges order by created_at desc limit 10`);
  return { replayOk: n(r?.ok), mismatches: n(r?.mismatch), challengesSent: n(r?.sent), rollupsWatched: n(r?.rollups), medianLagMs: r?.p50 === null || r?.p50 === undefined ? undefined : Math.round(n(r.p50)),
    challenges: ch.map((c) => ({ challenger: String(c.challenger), outcome: s(c.outcome), drill: !!c.drill, l1Tx: String(c.l1_tx), batchIndex: n(c.batch_index), at: iso(c.created_at) })) };
}

export async function getSession(id: string) {
  const x = await one(sql`select id, encode(session_account,'hex') acct, encode(payer,'hex') payer, credit_limit_uqor, redeem_every_uqor, epoch, cumulative_uqor, redeemed_uqor, calls, status from sessions where id::text=${id}`);
  if (!x) return undefined;
  const red = await rows(sql`select epoch, amount_uqor, status, (select l1_tx from inbox_posts where id=redemptions.post_id) post_tx from redemptions where session_id::text=${id} order by epoch`);
  return { sessionId: String(x.id), sessionAccount: String(x.acct), payer: String(x.payer), creditLimit: String(x.credit_limit_uqor), redeemEvery: String(x.redeem_every_uqor), epoch: n(x.epoch), cumulative: String(x.cumulative_uqor), redeemed: String(x.redeemed_uqor), calls: n(x.calls), status: String(x.status), redemptions: red.map((r) => ({ epoch: n(r.epoch), amount: String(r.amount_uqor), status: String(r.status), postTx: s(r.post_tx) })), equivocations: [] as { voucherA: string; voucherB: string }[] };
}

export function proofList() {
  return EVIDENCE.map((e) => ({ ...e, explorer: e.tx ? EXPLORER + e.tx : undefined }));
}

/** Calls the chain for a transaction and returns whether it exists and its result code: used by the proof page's live "checked" badge. */
export async function txStatus(hash: string) {
  try {
    const r = await fetch(`${REST_URL}/cosmos/tx/v1beta1/txs/${hash}`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return { found: false as const };
    const j = (await r.json()) as { tx_response: { height: string; code: number; timestamp: string } };
    return { found: true as const, height: Number(j.tx_response.height), code: j.tx_response.code, time: j.tx_response.timestamp };
  } catch { return { found: false as const }; }
}

/** Exit file for one withdrawal, encrypted to the recipient's ML-KEM-1024 key from the chain registry (or plain with ?plain=1). */
export async function getExit(batch: number, index: string, sealed: boolean): Promise<{ status: number; body: unknown }> {
  if (!Number.isInteger(batch) || !/^\d+$/.test(index)) return { status: 400, body: { error: { code: "bad_request", message: "batch and withdrawal index must be integers" } } };
  const r = await one(sql`select exit_file from receipts where rollup_id=${ROLLUP} and batch_index=${batch} and exit_file is not null and exit_file->'withdrawal'->>'index'=${index} limit 1`);
  if (!r?.exit_file) return { status: 404, body: { error: { code: "exit_not_found", message: "no exit file for that withdrawal (the batch must be anchored, and the withdrawal committed in it)" } } };
  const exit = ops.ExitFile.parse(r.exit_file);
  if (!sealed) return { status: 200, body: exit };
  try {
    const key = await fetchMlkemPublicKey({ rest: REST_URL, address: exit.withdrawal.recipient });
    return { status: 200, body: ops.sealExit(exit, key) };
  } catch { return { status: 409, body: { error: { code: "kem_key_not_registered", message: `${exit.withdrawal.recipient} has no ML-KEM key in the chain registry, so the file cannot be sealed to it; use ?plain=1 or register a key (registerKemKey)` } } }; }
}

export async function getFees() {
  const { feeSummary, DEFAULT_FEE_BPS } = await import("@turnstile/db");
  const f = await fetch(`${SERVICES.facilitator}/fees/terms`, { signal: AbortSignal.timeout(8000), cache: "no-store" }).then((r) => r.ok ? r.json() : undefined).catch(() => undefined) as { bps: number; payee: string } | undefined;
  const rows = await feeSummary(db(), f?.bps ?? DEFAULT_FEE_BPS);
  const total = rows.reduce((a, r) => a + r.settledUqor, 0n);
  return { bps: f?.bps ?? DEFAULT_FEE_BPS, payee: f?.payee ?? null, settledTotalUqor: total.toString(), sellers: rows.map((r) => ({ slug: r.slug, earnedUqor: r.earnedUqor.toString(), owedUqor: r.owedUqor.toString(), settledUqor: r.settledUqor.toString(), unsettledUqor: r.unsettledUqor.toString(), settlements: r.settlements })) };
}
