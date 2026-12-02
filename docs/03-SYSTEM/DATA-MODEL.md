---
doc: data-model
purpose: Every table Turnstile stores in Neon Postgres (T-01..T-19): columns, keys, indexes, ownership, retention, migrations.
status: active
last_updated: 2026-12-02
reads_with: [CANON.md, TRD.md, API.md]
---
# Data model (Neon Postgres + Drizzle)

> **The chain is the source of truth.** Neon is a fast, queryable mirror plus the off-chain state x402 needs (quotes, vouchers, rate limits). Every row that reflects a chain fact stores the L1 tx hash and height, so any row can be checked on the explorer. The whole mirror can be rebuilt by the indexer replaying `turnstile-1` from its creation height.
> Code: `packages/db/src/schema.ts` (Drizzle), migrations in `packages/db/drizzle/`. Names per [CANON.md](CANON.md).

## Conventions
| Rule | Detail |
|---|---|
| Keys | `id uuid` v7 default `gen_random_uuid()` unless a natural key exists (hash, rollup id) |
| Hashes | `bytea` in DB, lower-case hex in APIs. L1 tx hashes are upper-case hex `text` (explorer format) |
| Money | `numeric(39,0)` in uqor (u64-safe); never float |
| Accounts | qledger account id `bytea(32)` (`account`); QoreChain address `text` (`address`, bech32 `qor1…`) |
| Time | `timestamptz` default `now()`; chain heights `bigint` |
| Status | Postgres enums (below); transitions enforced in code + a `CHECK` where cheap |
| Soft facts | Nothing secret is ever stored: no mnemonics, seeds, plaintext answers or raw IPs |

### Enums
| Enum | Values |
|---|---|
| `scheme` | `exact`, `batch_settlement` |
| `payment_status` | `verified`, `queued`, `posted`, `batched`, `final`, `skipped`, `voided`, `refunded`, `failed` |
| `session_status` | `opening`, `open`, `redeeming`, `closed`, `blocked` |
| `batch_status` | `submitted`, `challenged`, `final`, `reverted` |
| `withdrawal_status` | `committed`, `claimable`, `executed` |
| `post_kind` | `exact_payment`, `voucher_redeem`, `session_fund`, `deposit`, `withdraw`, `other` |
| `watch_kind` | `batch_seen`, `replay_ok`, `replay_mismatch`, `challenge_sent`, `challenge_won`, `challenge_lost`, `lag` |

## ER diagram
```mermaid
erDiagram
  sellers ||--o{ resources : offers
  resources ||--o{ quotes : prices
  quotes ||--o| payments : "settled by (exact)"
  sellers ||--o{ sessions : serves
  sessions ||--o{ vouchers : accumulates
  sessions ||--o{ redemptions : redeems
  redemptions ||--|| inbox_posts : "posted as"
  payments ||--o| inbox_posts : "posted as"
  inbox_posts }o--o| batches : "consumed by"
  batches ||--o{ withdrawals : commits
  batches ||--o| receipts : "anchored as"
  payments ||--o| receipts : "proved by"
  batches ||--o{ watch_events : observed
  batches ||--o{ challenges : disputed
  rollups_watched ||--o{ watch_events : about
```

## Tables

### T-01 `sellers`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | v7 | PK |
| slug | text | no | | unique (`rating`, `pqready`, `oracle`) |
| name | text | no | | |
| address | text | no | | seller's qor1 (signs quotes, ML-DSA-87 key registered on chain) |
| pay_to | bytea(32) | no | | qledger account id; unique |
| kem_fingerprint | bytea | yes | | from `kemKeyFingerprint` |
| base_url | text | no | | |
| registered_sig | text | no | | QoreSign signature over the registration message (verified with `verifyMessageWithChain`) |
| active | boolean | no | true | |
| created_at | timestamptz | no | now() | |

### T-02 `resources` (priced routes)
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | v7 | PK |
| seller_id | uuid | no | | FK → sellers, on delete cascade |
| method | text | no | `GET` | |
| path | text | no | | route pattern, e.g. `/v1/rating/:rollupId` |
| price_uqor | numeric(39,0) | no | | `CHECK > 0` |
| schemes | scheme[] | no | `{exact,batch_settlement}` | |
| description | text | no | | shown in `PAYMENT-REQUIRED.resource` and MCP tool list |
| mime_type | text | no | `application/json` | |
| output_schema | jsonb | yes | | JSON Schema of the answer |
| active | boolean | no | true | |
Unique (`seller_id`, `method`, `path`).

### T-03 `quotes`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | | PK = `extra.quoteId` |
| resource_id | uuid | no | | FK → resources |
| scheme | scheme | no | | |
| request_hash | bytea(32) | no | | |
| payer | bytea(32) | yes | | if known |
| expected_nonce | numeric(20,0) | yes | | |
| amount_uqor | numeric(39,0) | no | | |
| requirements | jsonb | no | | the exact `PaymentRequirements` issued (V2 compares byte-for-byte) |
| quote_sig | text | no | | ML-DSA-87 |
| expires_at | timestamptz | no | | |
| consumed_at | timestamptz | yes | | set atomically by `/settle` |
| created_at | timestamptz | no | now() | |
Index (`expires_at`) for cleanup; partial index on unconsumed.

### T-04 `payments` (scheme `exact`)
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | bytea(32) | no | | PK = `paymentId` = sha256(encoded tx) |
| quote_id | uuid | no | | FK → quotes, **unique** (one payment per quote) |
| payer | bytea(32) | no | | |
| pay_to | bytea(32) | no | | |
| nonce | numeric(20,0) | no | | |
| amount_uqor | numeric(39,0) | no | | |
| tx_bytes | bytea | no | | the signed qledger tx (public data) |
| status | payment_status | no | `verified` | |
| post_id | uuid | yes | | FK → inbox_posts |
| answer_hash | bytea(32) | yes | | sha256 of sealed envelope |
| response_sig | text | yes | | seller signature on `PAYMENT-RESPONSE` |
| refund_tx | bytea(32) | yes | | |
| error | text | yes | | decoded chain refusal |
| created_at / updated_at | timestamptz | no | now() | |
Unique (`payer`, `nonce`) **where status not in (`voided`,`skipped`,`failed`)** — prevents posting two payments at one nonce. Index (`payer`, `created_at desc`), (`pay_to`, `created_at desc`), (`status`).

### T-05 `sessions` (scheme `batch-settlement`)
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | v7 | PK = `sessionId` |
| seller_id | uuid | no | | FK → sellers |
| payer | bytea(32) | no | | buyer's main account |
| session_account | bytea(32) | no | | unique; vouchers are signed by this account |
| pay_to | bytea(32) | no | | |
| credit_limit_uqor | numeric(39,0) | no | | seller's max exposure |
| redeem_every_uqor | numeric(39,0) | no | | |
| epoch | integer | no | 0 | increments after each redemption |
| epoch_nonce | numeric(20,0) | no | | session-account nonce vouchers use in this epoch |
| cumulative_uqor | numeric(39,0) | no | 0 | latest accepted voucher amount (this epoch) |
| redeemed_uqor | numeric(39,0) | no | 0 | total across epochs |
| calls | integer | no | 0 | |
| status | session_status | no | `opening` | |
| fund_post_id | uuid | yes | | FK → inbox_posts |
| expires_at | timestamptz | no | | TTL |
| created_at / updated_at | timestamptz | no | now() | |
`CHECK (cumulative_uqor <= credit_limit_uqor + redeem_every_uqor)`.

### T-06 `vouchers`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | bytea(32) | no | | PK = sha256(encoded tx) |
| session_id | uuid | no | | FK → sessions |
| epoch | integer | no | | |
| nonce | numeric(20,0) | no | | |
| cumulative_uqor | numeric(39,0) | no | | |
| call_index | integer | no | | |
| request_hash | bytea(32) | no | | |
| answer_hash | bytea(32) | yes | | |
| tx_bytes | bytea | no | | |
| equivocation_of | bytea(32) | yes | | FK → vouchers.id: a different valid tx at the same (account, nonce) |
| created_at | timestamptz | no | now() | |
Unique (`session_id`, `epoch`, `call_index`); index (`session_id`, `epoch`, `cumulative_uqor desc`).

### T-07 `redemptions`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | v7 | PK |
| session_id | uuid | no | | FK |
| epoch | integer | no | | unique (`session_id`, `epoch`) |
| voucher_id | bytea(32) | no | | FK → vouchers (the latest) |
| amount_uqor | numeric(39,0) | no | | |
| post_id | uuid | yes | | FK → inbox_posts |
| status | payment_status | no | `queued` | `skipped` ⇒ buyer front-ran (seller loss ≤ credit) |
| created_at / updated_at | timestamptz | no | now() | |

### T-08 `inbox_posts` (every `MsgPostRollupData` we send or observe)
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | v7 | PK |
| rollup_id | text | no | `turnstile-1` | |
| kind | post_kind | no | | |
| poster | text | no | | qor1 or `deposit:<addr>` |
| payload_hash | bytea(32) | no | | sha256(data) |
| bytes | integer | no | | |
| l1_tx | text | yes | | L1 tx hash, **unique** when set |
| l1_height | bigint | yes | | |
| inbox_seq | bigint | yes | | sequence in the rollup inbox |
| batch_index | bigint | yes | | FK → batches (set by indexer) |
| applied | boolean | yes | | from replay: did `executeQledger` apply it? |
| fee_uqor | numeric(39,0) | yes | | |
| status | text | no | `queued` | queued → sending → posted → batched / failed |
| attempts | integer | no | 0 | |
| created_at / updated_at | timestamptz | no | now() | |
Worker pattern: `SELECT … WHERE status='queued' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1`. Index (`rollup_id`, `inbox_seq`), (`status`, `created_at`).

### T-09 `batches`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| rollup_id | text | no | | PK part |
| batch_index | bigint | no | | PK part |
| submitter | text | no | | |
| state_root | bytea(32) | no | | |
| withdrawals_root | bytea | no | | empty when none |
| inbox_from / inbox_to | bigint | no | | consumed range |
| entries | integer | no | | ≤ 64 |
| l1_tx | text | no | | unique |
| l1_height | bigint | no | | |
| window_ends_at | timestamptz | no | | |
| anchor_sig | bytea | yes | | ML-DSA-87 |
| status | batch_status | no | `submitted` | |
| created_at | timestamptz | no | now() | |

### T-10 `withdrawals`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| rollup_id, batch_index | | no | | FK → batches |
| w_index | bigint | no | | global index; PK (`rollup_id`, `w_index`) |
| recipient | text | no | | qor1 |
| amount_uqor | numeric(39,0) | no | | |
| proof | jsonb | yes | | sibling path (`qledgerWithdrawalProof`) |
| status | withdrawal_status | no | `committed` | |
| exec_tx | text | yes | | unique |
| created_at / updated_at | timestamptz | no | now() | |

### T-11 `receipts`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | v7 | PK (public `receiptId`) |
| rollup_id, batch_index | | no | | FK → batches |
| payment_id | bytea(32) | yes | | FK → payments (null = batch-only receipt) |
| redemption_id | uuid | yes | | FK → redemptions |
| settlement_receipt | jsonb | no | | rdk `SettlementReceipt` v2 |
| payment_receipt | jsonb | yes | | TRD §10.9 |
| verified_chain_at | timestamptz | yes | | last `verifySettlementReceipt` mode `chain` → valid |
| verified_evm_tx | text | yes | | `ReceiptVerifier` call tx |
| created_at | timestamptz | no | now() | |

### T-12 `watch_events`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | bigserial | no | | PK |
| rollup_id | text | no | | FK → rollups_watched |
| batch_index | bigint | yes | | |
| kind | watch_kind | no | | |
| expected_root / posted_root | bytea(32) | yes | | |
| lag_ms | integer | yes | | batch landed → watchtower decision |
| detail | jsonb | yes | | |
| l1_height | bigint | yes | | |
| created_at | timestamptz | no | now() | |
Index (`rollup_id`, `created_at desc`).

### T-13 `challenges`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | v7 | PK |
| rollup_id, batch_index | | no | | |
| challenger | text | no | | qor1 (ours or another team's) |
| proof_hash | bytea(32) | no | | sha256(encodeQledgerFraudProof) |
| l1_tx | text | no | | unique |
| outcome | text | yes | | `won` / `lost` / `pending` |
| reward_uqor | numeric(39,0) | yes | | 50% of bond on win |
| drill | boolean | no | false | true for our scheduled fraud drill |
| created_at | timestamptz | no | now() | |

### T-14 `rate_limits`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| bucket | text | no | | e.g. `demo:ip:<hmac>`, `demo:day` |
| window_start | timestamptz | no | | PK (`bucket`, `window_start`) |
| count | integer | no | 0 | |
| spent_uqor | numeric(39,0) | no | 0 | for the daily demo budget |
Upsert-increment in one statement; rows older than 48 h deleted hourly.

### T-15 `idempotency_keys`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| key | text | no | | PK (client `Idempotency-Key` header, or `paymentId` hex) |
| scope | text | no | | `settle`, `demo_pay`, `redeem` |
| request_hash | bytea(32) | no | | same key + different body → 409 |
| response | jsonb | yes | | replayed on retry |
| created_at | timestamptz | no | now() | TTL 24 h |

### T-16 `chain_cursor`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| name | text | no | | PK (`indexer:turnstile-1`, `watchtower:<rollup>`) |
| height | bigint | no | | last fully processed L1 height |
| updated_at | timestamptz | no | now() | |

### T-17 `kem_keys` (registry cache)
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| address | text | no | | PK |
| algorithm_id | integer | no | 2 | ML-KEM-1024 |
| public_key | bytea | no | | 1,568 B |
| fingerprint | bytea | no | | |
| fetched_at | timestamptz | no | now() | TTL 10 min; always re-fetched before sealing if older |

### T-18 `rollups_watched`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| rollup_id | text | no | | PK |
| owner | text | yes | | qor1 creator |
| execution_vm | text | no | | only `qledger-v1` can be replayed |
| ours | boolean | no | false | |
| active | boolean | no | true | |
| last_batch_index | bigint | yes | | |
| added_at | timestamptz | no | now() | |

### T-19 `buyer_links` (rollup account ↔ qor1 owner of the KEM key)
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| account_id | bytea | no | | PK, 32-byte qledger account (payer or session account) |
| address | text | no | | qor1 address whose registry ML-KEM key answers are sealed to |
| link_sig | jsonb | no | | QoreSign `MessageSignature` over `turnstile/link/v1\n<chainId>\n<rollupId>\n<accountIdHex>` |
| verified_at | timestamptz | no | now() | after `verifyMessageWithChain({ requirePq: true })` succeeds |
Index: `(address)`. First link per account wins and is never updated (TH-27). Written by facilitator (on first payment carrying `link`) and sellers (session open); read by sellers.

## Ownership and authorization
| Writer (service role) | Tables it writes | Readers |
|---|---|---|
| sellers | T-01 (own row), T-02, T-03, T-06, T-05 (counters), T-19 (session-account links) | facilitator, web |
| facilitator | T-03 (`consumed_at`), T-04, T-05 (status), T-07, T-08, T-14, T-15, T-19 (first link) | web, sellers |
| operator | T-08 (batch link), T-09, T-10, T-11 | web |
| watchtower | T-12, T-13, T-16 (`watchtower:*`), T-18 | web |
| indexer | T-08, T-09, T-10, T-13, T-16, T-17 | all |
| web (`/api/v1`) | T-14, T-15 only (demo) | everything else read-only |
Each service connects with its **own Postgres role** granted only these tables (`packages/db/sql/roles.sql`) [DECISION]. Public API never exposes `tx_bytes` of unposted payments or any `ip` data.

## Validation (in addition to types)
- `amount_uqor > 0`; `price_uqor ≤ 100 QOR` (demo guard).
- Account ids exactly 32 bytes; addresses pass `isCanonicalQorAddress`.
- `requirements` JSON validated with `@x402/core/schemas` `PaymentRequirementsV2Schema` before insert.
- Status transitions only forward (checked in the repository layer; illegal transition throws).

## Retention and deletion
| Data | Keep |
|---|---|
| Chain mirrors (T-08..T-13) | forever (public data; rebuildable) |
| Quotes | 7 days after expiry, unless referenced by a payment |
| Vouchers | until the session is closed + 30 days (keep the redeemed one forever) |
| Rate limits | 48 h |
| Idempotency keys | 24 h |
| KEM cache | refreshed, never authoritative |
Cleanup runs in the operator every hour.

## Migrations and seed
| Step | Command |
|---|---|
| Generate | `pnpm --filter @turnstile/db drizzle-kit generate` |
| Apply | `pnpm --filter @turnstile/db migrate` (uses `DATABASE_URL_UNPOOLED`) |
| Seed | `pnpm --filter @turnstile/db seed` → 3 sellers (rating, pqready, oracle), their resources and prices, `rollups_watched` = `turnstile-1` + other public qledger rollups found by the indexer |
| Rebuild mirror | `pnpm --filter @turnstile/indexer backfill --from <creation height>` |
Migrations are forward-only, reviewed in PRs, applied to Neon `dev` first, then `main`.

## T-20 fee_settlements (added 3 Dec 2026)
| Column | Type | Note |
|---|---|---|
| id | uuid pk | |
| seller_id | uuid fk sellers | |
| amount_uqor | numeric(39,0) | the fee transferred |
| fee_bps | int | the rate in force (2500) |
| earned_uqor | numeric(39,0) | the seller's earnings when it settled |
| nonce | numeric(20,0) | the seller's rollup nonce used |
| l1_tx | text unique | the seller's L1 post that carried the transfer |
| to_account | bytea | the facilitator's rollup account |
| created_at | timestamptz | |
