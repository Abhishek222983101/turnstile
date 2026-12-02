// Neon Postgres schema. Source of truth: docs/03-SYSTEM/DATA-MODEL.md (T-01..T-18).
import { sql } from "drizzle-orm";
import { pgTable, pgEnum, uuid, text, boolean, timestamp, numeric, integer, bigint, bigserial, jsonb, customType, primaryKey, uniqueIndex, index, check } from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });
const uqor = (n: string) => numeric(n, { precision: 39, scale: 0 });
const nonce = (n: string) => numeric(n, { precision: 20, scale: 0 });
const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const scheme = pgEnum("scheme", ["exact", "batch_settlement"]);
export const paymentStatus = pgEnum("payment_status", ["verified", "queued", "posted", "batched", "final", "skipped", "voided", "refunded", "failed"]);
export const sessionStatus = pgEnum("session_status", ["opening", "open", "redeeming", "closed", "blocked"]);
export const batchStatus = pgEnum("batch_status", ["submitted", "challenged", "final", "reverted"]);
export const withdrawalStatus = pgEnum("withdrawal_status", ["committed", "claimable", "executed"]);
export const postKind = pgEnum("post_kind", ["exact_payment", "voucher_redeem", "session_fund", "deposit", "withdraw", "other"]);
export const watchKind = pgEnum("watch_kind", ["batch_seen", "replay_ok", "replay_mismatch", "challenge_sent", "challenge_won", "challenge_lost", "lag"]);

// T-01
export const sellers = pgTable("sellers", {
  id: id(), slug: text("slug").notNull().unique(), name: text("name").notNull(), address: text("address").notNull(),
  payTo: bytea("pay_to").notNull().unique(), kemFingerprint: bytea("kem_fingerprint"), baseUrl: text("base_url").notNull(),
  registeredSig: text("registered_sig").notNull(), active: boolean("active").notNull().default(true), createdAt: created(),
});
// T-02
export const resources = pgTable("resources", {
  id: id(), sellerId: uuid("seller_id").notNull().references(() => sellers.id, { onDelete: "cascade" }),
  method: text("method").notNull().default("GET"), path: text("path").notNull(), priceUqor: uqor("price_uqor").notNull(),
  schemes: scheme("schemes").array().notNull().default(sql`'{exact,batch_settlement}'`), description: text("description").notNull(),
  mimeType: text("mime_type").notNull().default("application/json"), outputSchema: jsonb("output_schema"), active: boolean("active").notNull().default(true),
}, (t) => [uniqueIndex("resources_route").on(t.sellerId, t.method, t.path), check("price_pos", sql`${t.priceUqor} > 0`)]);
// T-03
export const quotes = pgTable("quotes", {
  id: uuid("id").primaryKey(), resourceId: uuid("resource_id").notNull().references(() => resources.id), scheme: scheme("scheme").notNull(),
  requestHash: bytea("request_hash").notNull(), payer: bytea("payer"), expectedNonce: nonce("expected_nonce"), amountUqor: uqor("amount_uqor").notNull(),
  requirements: jsonb("requirements").notNull(), quoteSig: text("quote_sig").notNull(), expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }), createdAt: created(),
}, (t) => [index("quotes_expires").on(t.expiresAt), index("quotes_unconsumed").on(t.expiresAt).where(sql`${t.consumedAt} is null`)]);
// T-08 (before payments: FK target)
export const inboxPosts = pgTable("inbox_posts", {
  id: id(), rollupId: text("rollup_id").notNull().default("turnstile-1"), kind: postKind("kind").notNull(), poster: text("poster").notNull(),
  payloadHash: bytea("payload_hash").notNull(), bytes: integer("bytes").notNull(), l1Tx: text("l1_tx").unique(), l1Height: bigint("l1_height", { mode: "bigint" }),
  inboxSeq: bigint("inbox_seq", { mode: "bigint" }), batchIndex: bigint("batch_index", { mode: "bigint" }), applied: boolean("applied"),
  feeUqor: uqor("fee_uqor"), status: text("status").notNull().default("queued"), attempts: integer("attempts").notNull().default(0), createdAt: created(), updatedAt: updated(),
}, (t) => [index("inbox_seq").on(t.rollupId, t.inboxSeq), index("inbox_queue").on(t.status, t.createdAt)]);
// T-04
export const payments = pgTable("payments", {
  id: bytea("id").primaryKey(), quoteId: uuid("quote_id").notNull().unique().references(() => quotes.id), payer: bytea("payer").notNull(), payTo: bytea("pay_to").notNull(),
  nonce: nonce("nonce").notNull(), amountUqor: uqor("amount_uqor").notNull(), txBytes: bytea("tx_bytes").notNull(), status: paymentStatus("status").notNull().default("verified"),
  postId: uuid("post_id").references(() => inboxPosts.id), answerHash: bytea("answer_hash"), responseSig: text("response_sig"), refundTx: bytea("refund_tx"), error: text("error"),
  createdAt: created(), updatedAt: updated(),
}, (t) => [
  uniqueIndex("payments_payer_nonce_live").on(t.payer, t.nonce).where(sql`${t.status} not in ('voided','skipped','failed')`),
  index("payments_payer").on(t.payer, t.createdAt.desc()), index("payments_payto").on(t.payTo, t.createdAt.desc()), index("payments_status").on(t.status),
]);
// T-05
export const sessions = pgTable("sessions", {
  id: id(), sellerId: uuid("seller_id").notNull().references(() => sellers.id), payer: bytea("payer").notNull(), sessionAccount: bytea("session_account").notNull().unique(),
  payTo: bytea("pay_to").notNull(), creditLimitUqor: uqor("credit_limit_uqor").notNull(), redeemEveryUqor: uqor("redeem_every_uqor").notNull(),
  epoch: integer("epoch").notNull().default(0), epochNonce: nonce("epoch_nonce").notNull(), cumulativeUqor: uqor("cumulative_uqor").notNull().default("0"),
  redeemedUqor: uqor("redeemed_uqor").notNull().default("0"), calls: integer("calls").notNull().default(0), status: sessionStatus("status").notNull().default("opening"),
  buyer: text("buyer"), priceUqor: uqor("price_uqor").notNull().default("0"),
  fundPostId: uuid("fund_post_id").references(() => inboxPosts.id), expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(), createdAt: created(), updatedAt: updated(),
}, (t) => [check("session_credit", sql`${t.cumulativeUqor} <= ${t.creditLimitUqor} + ${t.redeemEveryUqor}`)]);
// T-06
export const vouchers = pgTable("vouchers", {
  id: bytea("id").primaryKey(), sessionId: uuid("session_id").notNull().references(() => sessions.id), epoch: integer("epoch").notNull(), nonce: nonce("nonce").notNull(),
  cumulativeUqor: uqor("cumulative_uqor").notNull(), callIndex: integer("call_index").notNull(), requestHash: bytea("request_hash").notNull(), answerHash: bytea("answer_hash"),
  txBytes: bytea("tx_bytes").notNull(), equivocationOf: bytea("equivocation_of"), createdAt: created(),
}, (t) => [uniqueIndex("vouchers_call").on(t.sessionId, t.epoch, t.callIndex), index("vouchers_latest").on(t.sessionId, t.epoch, t.cumulativeUqor.desc())]);
// T-07
export const redemptions = pgTable("redemptions", {
  id: id(), sessionId: uuid("session_id").notNull().references(() => sessions.id), epoch: integer("epoch").notNull(), voucherId: bytea("voucher_id").notNull(),
  amountUqor: uqor("amount_uqor").notNull(), postId: uuid("post_id").references(() => inboxPosts.id), status: paymentStatus("status").notNull().default("queued"),
  createdAt: created(), updatedAt: updated(),
}, (t) => [uniqueIndex("redemptions_epoch").on(t.sessionId, t.epoch)]);
// T-09
export const batches = pgTable("batches", {
  rollupId: text("rollup_id").notNull(), batchIndex: bigint("batch_index", { mode: "bigint" }).notNull(), submitter: text("submitter").notNull(),
  stateRoot: bytea("state_root").notNull(), withdrawalsRoot: bytea("withdrawals_root").notNull(), inboxFrom: bigint("inbox_from", { mode: "bigint" }).notNull(),
  inboxTo: bigint("inbox_to", { mode: "bigint" }).notNull(), entries: integer("entries").notNull(), l1Tx: text("l1_tx").notNull().unique(),
  l1Height: bigint("l1_height", { mode: "bigint" }).notNull(), windowEndsAt: timestamp("window_ends_at", { withTimezone: true }).notNull(), anchorSig: bytea("anchor_sig"),
  status: batchStatus("status").notNull().default("submitted"), createdAt: created(),
}, (t) => [primaryKey({ columns: [t.rollupId, t.batchIndex] }), check("batch_entries", sql`${t.entries} <= 64`)]);
// T-10
export const withdrawals = pgTable("withdrawals", {
  rollupId: text("rollup_id").notNull(), batchIndex: bigint("batch_index", { mode: "bigint" }).notNull(), wIndex: bigint("w_index", { mode: "bigint" }).notNull(),
  recipient: text("recipient").notNull(), amountUqor: uqor("amount_uqor").notNull(), proof: jsonb("proof"), status: withdrawalStatus("status").notNull().default("committed"),
  execTx: text("exec_tx").unique(), createdAt: created(), updatedAt: updated(),
}, (t) => [primaryKey({ columns: [t.rollupId, t.wIndex] })]);
// T-11
export const receipts = pgTable("receipts", {
  id: id(), rollupId: text("rollup_id").notNull(), batchIndex: bigint("batch_index", { mode: "bigint" }).notNull(), paymentId: bytea("payment_id"),
  redemptionId: uuid("redemption_id").references(() => redemptions.id), settlementReceipt: jsonb("settlement_receipt").notNull(), paymentReceipt: jsonb("payment_receipt"),
  verifiedChainAt: timestamp("verified_chain_at", { withTimezone: true }), verifiedEvmTx: text("verified_evm_tx"),
  exitFile: jsonb("exit_file"), // Lane B: self-contained withdrawal exit (proof + receipt + batch ref), one row per withdrawal
  createdAt: created(),
});
// T-18
export const rollupsWatched = pgTable("rollups_watched", {
  rollupId: text("rollup_id").primaryKey(), owner: text("owner"), executionVm: text("execution_vm").notNull(), ours: boolean("ours").notNull().default(false),
  active: boolean("active").notNull().default(true), lastBatchIndex: bigint("last_batch_index", { mode: "bigint" }),
});
// T-12
export const watchEvents = pgTable("watch_events", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(), rollupId: text("rollup_id").notNull().references(() => rollupsWatched.rollupId), batchIndex: bigint("batch_index", { mode: "bigint" }),
  kind: watchKind("kind").notNull(), expectedRoot: bytea("expected_root"), postedRoot: bytea("posted_root"), lagMs: integer("lag_ms"), detail: jsonb("detail"),
  l1Height: bigint("l1_height", { mode: "bigint" }), createdAt: created(),
}, (t) => [index("watch_recent").on(t.rollupId, t.createdAt.desc())]);
// T-13
export const challenges = pgTable("challenges", {
  id: id(), rollupId: text("rollup_id").notNull(), batchIndex: bigint("batch_index", { mode: "bigint" }).notNull(), challenger: text("challenger").notNull(),
  proofHash: bytea("proof_hash").notNull(), l1Tx: text("l1_tx").notNull().unique(), outcome: text("outcome"), rewardUqor: uqor("reward_uqor"),
  drill: boolean("drill").notNull().default(false), createdAt: created(),
});
// T-14
export const rateLimits = pgTable("rate_limits", {
  bucket: text("bucket").notNull(), windowStart: timestamp("window_start", { withTimezone: true }).notNull(), count: integer("count").notNull().default(0),
  spentUqor: uqor("spent_uqor").notNull().default("0"),
}, (t) => [primaryKey({ columns: [t.bucket, t.windowStart] })]);
// T-15
export const idempotencyKeys = pgTable("idempotency_keys", {
  key: text("key").primaryKey(), scope: text("scope").notNull(), requestHash: bytea("request_hash").notNull(), response: jsonb("response"), createdAt: created(),
});
// T-16
export const chainCursor = pgTable("chain_cursor", {
  name: text("name").primaryKey(), height: bigint("height", { mode: "bigint" }).notNull(), updatedAt: updated(),
});
// T-17
export const kemKeys = pgTable("kem_keys", {
  address: text("address").primaryKey(), algorithmId: integer("algorithm_id").notNull().default(2), publicKey: bytea("public_key").notNull(),
  fingerprint: bytea("fingerprint").notNull(), fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
});
// T-19 (D-19): rollup account ↔ qor1 owner of the KEM key. First link per account wins; never updated.
export const buyerLinks = pgTable("buyer_links", {
  accountId: bytea("account_id").primaryKey(), address: text("address").notNull(), linkSig: jsonb("link_sig").notNull(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("buyer_links_address").on(t.address)]);
// T-20: facilitator fee settlements. A seller pays the facilitator its fee (FEE_BPS of what the seller earned) as an ordinary
// qledger transfer inside the rollup, posted with the seller's own L1 key. One row per transfer; the tx hash is the proof.
export const feeSettlements = pgTable("fee_settlements", {
  id: id(), sellerId: uuid("seller_id").notNull().references(() => sellers.id), amountUqor: uqor("amount_uqor").notNull(), feeBps: integer("fee_bps").notNull(),
  earnedUqor: uqor("earned_uqor").notNull(), nonce: nonce("nonce").notNull(), l1Tx: text("l1_tx").notNull().unique(), toAccount: bytea("to_account").notNull(), createdAt: created(),
}, (t) => [index("fee_settlements_seller").on(t.sellerId, t.createdAt.desc())]);
