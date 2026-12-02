---
doc: api
purpose: Every Turnstile interface (public read API, facilitator, seller APIs, MCP tools, CLI) with request/response shapes, errors, limits and idempotency.
status: active
last_updated: 2026-12-02
reads_with: [TRD.md, DATA-MODEL.md, CANON.md]
---
# API reference

> Shapes are written zod-style; the code's single source is `packages/core/src/schemas/*.ts`. Amounts are uqor decimal strings. Account ids are 64-char lower-case hex. Base URLs: web `PUBLIC_API_URL` (Vercel), facilitator `FACILITATOR_URL`, sellers `https://<sellers>.up.railway.app` (final URLs recorded in README after deploy).

## Common rules
| Rule | Detail |
|---|---|
| Errors | `{ error: { code: string, message: string, details?: object } }`; x402 endpoints use x402 shapes instead (TRD §10.10) |
| Idempotency | `POST` endpoints accept `Idempotency-Key` (≤ 128 chars). Same key + same body → stored response replayed; same key + different body → 409 `idempotency_conflict` (T-15) |
| Rate limits | Public read: 120 req/min per IP. `POST /demo/pay`: `DEMO_PER_IP_PER_HOUR` (default 10) and `DEMO_DAILY_CAP_UQOR` budget. Headers `RateLimit-Limit`, `RateLimit-Remaining`, `Retry-After` |
| CORS | `/api/v1/*` `Access-Control-Allow-Origin: *` for GET; POST allowed from any origin (no cookies used) |
| Caching | Reads: `Cache-Control: public, s-maxage=2, stale-while-revalidate=10` (a block is ~1.46 s). Receipts of final batches: `s-maxage=86400` |
| Versioning | path prefix `/v1`; breaking changes → `/v2` |
| Pagination | `?limit=` (≤ 100, default 20) `&cursor=` opaque; response `{ items, nextCursor }` |

---

## Public read API (`apps/web`, `/api/v1`)

| ID | Method + path | Returns |
|---|---|---|
| API-01 | `GET /api/v1/status` | service health + chain tip |
| API-02 | `GET /api/v1/rollup` | `turnstile-1` summary |
| API-03 | `GET /api/v1/batches` | paged batches |
| API-04 | `GET /api/v1/batches/:n` | one batch with entries, withdrawals, receipt |
| API-05 | `GET /api/v1/payments?account=` | paged payments for a payer or payee |
| API-06 | `GET /api/v1/sessions/:id` | session with epochs and redemptions |
| API-07 | `GET /api/v1/receipts/:id` | payment + settlement receipt |
| API-08 | `POST /api/v1/receipts/verify` | verification result |
| API-09 | `GET /api/v1/sellers` | sellers + priced resources (a machine-readable catalogue) |
| API-10 | `GET /api/v1/watchtower/events` | paged watch events (all watched rollups) |
| API-11 | `GET /api/v1/proof` | evidence list E-xx with explorer links |
| API-12 | `POST /api/v1/demo/pay` | runs one real paid call from the capped demo buyer |

### API-01 `GET /status`
```ts
{ ok: boolean, chain: { chainId: "qorechain-diana", height: number, blockTimeMs: number },
  services: Record<"facilitator"|"operator"|"watchtower"|"indexer"|"sellers", { ok: boolean, lagBlocks?: number, version: string }>,
  indexerHeight: number, asOf: string }
```
### API-02 `GET /rollup`
```json
{ "rollupId": "turnstile-1", "status": "active", "executionVm": "qledger-v1", "sequencing": "based",
  "stakeUqor": "10000000000", "submitterBondUqor": "1000000000", "challengeWindowS": 3600,
  "batches": 42, "lastBatch": { "index": 41, "stateRoot": "…", "l1Tx": "AB12…", "final": false },
  "totals": { "payments": 310, "volumeUqor": "…", "sessions": 12, "withdrawals": 9, "challengesWon": 1 } }
```
### API-03/04 batches
Item: `{ index, submitter, stateRoot, withdrawalsRoot, inboxFrom, inboxTo, entries, l1Tx, l1Height, windowEndsAt, status, receiptId? }`. API-04 adds `posts: InboxPost[]`, `withdrawals: Withdrawal[]`, `watch: WatchEvent[]`. 404 `batch_not_found`.
### API-05 payments
Query: `account` (hex32, required), `role` = `payer|payee|any`, `status?`. Item: `{ paymentId, scheme, payer, payTo, amount, nonce, status, quoteId, resource, postTx?, batchIndex?, receiptId?, createdAt }`. 400 `bad_account`.
### API-06 session
`{ sessionId, seller, payer, sessionAccount, creditLimit, redeemEvery, epoch, cumulative, redeemed, calls, status, redemptions: [{ epoch, amount, postTx, status }], equivocations: [{ voucherA, voucherB }] }`.
### API-07 receipt
`{ receiptId, payment?: PaymentReceipt, settlement: SettlementReceipt, verified: { chainAt?: string, evmTx?: string } }` (types: TRD §10.9).
### API-08 `POST /receipts/verify`
Request: `{ receipt: PaymentReceipt | SettlementReceipt }` (or `{ receiptId }`). Response:
```json
{ "valid": true, "mode": "chain",
  "checks": { "anchorSignature": true, "batchRoot": true, "rollupLayer": true, "chainId": true,
              "paymentIncluded": true, "responseSignature": true },
  "explain": ["ML-DSA-87 anchor signature verifies against layer creator key", "…"] }
```
Uses rdk `verifySettlementReceipt` (`chain` mode) + Turnstile inclusion replay. 422 `receipt_schema` (rdk `receiptSchemaError`).
### API-09 `GET /sellers`
`[{ slug, name, address, payTo, baseUrl, resources: [{ method, path, priceUqor, schemes, description, outputSchema }] }]`. Also served as `/.well-known/x402` style catalogue at the web root [ASSUMED convention; no standard verified].
### API-10 watchtower events
Query `rollup?`, `kind?`. Item = T-12 row (`lagMs` included).
### API-11 `GET /proof`
`[{ id: "E-01", what: "rollup created", tx: "…", explorer: "https://…", height, at }]` generated from Neon + `scripts/proof-gen`.
### API-12 `POST /demo/pay`
Request: `{ resource: "rating" | "pqready" | "oracle", input: string }` + `Idempotency-Key`. Server-side demo buyer (capped budget) runs the full x402 flow against the real seller and facilitator. Response:
```json
{ "steps": [ { "step": "402", "ms": 41, "quoteId": "…" }, { "step": "signed", "ms": 12, "nonce": "17" },
             { "step": "settled", "ms": 1620, "l1Tx": "…" }, { "step": "answer", "ms": 35, "sealedBytes": 2712 } ],
  "answer": { "…": "decrypted for display, demo buyer only" }, "paymentId": "…", "receiptId": "…" }
```
Errors: 429 `rate_limited`, 503 `demo_budget_exhausted`, 502 `facilitator_error`.

---

## Facilitator (`services/facilitator`, x402 v2)

| ID | Method + path | Body | Response |
|---|---|---|---|
| API-13 | `GET /supported` | — | `SupportedResponse` |
| API-14 | `POST /verify` | `{ x402Version: 2, paymentPayload, paymentRequirements }` | `VerifyResponse` |
| API-15 | `POST /settle` | same as verify | `SettleResponse` |
| API-16 | `GET /health` | — | `{ ok, signer, balanceUqor, queueDepth, lastPostHeight }` |

```json
// API-13 GET /supported  (shape [OBSERVED] in @x402/core@2.33.0: { kinds, extensions, signers })
{ "kinds": [
    { "x402Version": 2, "scheme": "exact", "network": "cosmos:qorechain-diana", "extra": { "rollupId": "turnstile-1", "asset": "uqor" } },
    { "x402Version": 2, "scheme": "batch-settlement", "network": "cosmos:qorechain-diana", "extra": { "rollupId": "turnstile-1", "maxCreditUqor": "5000000" } } ],
  "extensions": [],
  "signers": { "cosmos:qorechain-diana": ["qor13wv2fh68ka9f2vdf6v8npcjuxjg56zjh2s6fle"] } }
```
`/verify` → `{ isValid, invalidReason?, invalidMessage?, payer? }`; reasons per TRD §10.4 V1–V10.
`/settle` → `{ success, errorReason?, errorMessage?, payer, transaction: "<L1 tx hash>", network: "cosmos:qorechain-diana", amount }`; for `batch-settlement`, `/settle` takes the latest voucher of a session epoch (`payload.sessionId`, `payload.epoch`).
Auth: sellers call with `Authorization: Bearer <seller token>` issued at seller registration (HMAC of slug, stored hashed) — prevents strangers making the facilitator spend gas. Limits: per seller 60 settles/min. Idempotency: `paymentId` (natural key).

---

## Seller APIs (`services/sellers`, every route behind `packages/seller` middleware)

| ID | Route | Price | What it returns |
|---|---|---|---|
| API-17 | `GET /v1/rating/:rollupId` | 0.05 QOR `exact` / 0.002 QOR per call in a session [DECISION: initial prices, tune after fee measurement] | Risk rating for any QoreChain rollup: batch cadence, finality, challenge history, bond, watchtower coverage, score 0–100 with reasons. Buys inputs from the oracle (agent supply chain) |
| API-18 | `GET /v1/pqready/:address` | same | PQ-readiness report for a `qor1` account: ML-DSA key registered?, KEM key registered?, hybrid vs classical txs in recent history, recommendations |
| API-19 | `GET /v1/oracle/:query` | 0.001 QOR per call (session) | Chain facts as data (`params`, `rollup/<id>`, `batches/<id>`), the rating seller's supplier |

**Flow (each route):**
1. No `PAYMENT-SIGNATURE` → `402` with `PAYMENT-REQUIRED` (base64 `PaymentRequired`, signed quote in `extra`; TRD §10.3). Body repeats it as JSON for humans.
2. With `PAYMENT-SIGNATURE` → middleware calls facilitator `/verify` (or local voucher check in a session) → `/settle` (exact) → handler runs → answer sealed to the buyer's registry KEM key → `200` with `PAYMENT-RESPONSE` and body `{ envelope: "<QoreSeal text>", answerHash, mimeType }`.
3. `?sealed=false` is honoured only for the demo buyer on API-12 (answer shown on the website).
Session endpoints (`batch-settlement`): `POST /v1/session` (open; returns `sessionId`, epoch nonce, credit terms), `POST /v1/session/:id/close`.

---

## MCP tools (`packages/mcp`)
Transport: `@x402/mcp@2.33.0` — a paid tool first returns `isError: true` with the payment requirements; the client retries with the payment in `_meta["x402/payment"]`, and the result carries `_meta["x402/payment-response"]` [OBSERVED: both meta keys and `isError` in the package build; exact flow re-checked against its types when `packages/mcp` is built].

| Tool | Price | Input | Output |
|---|---|---|---|
| `rollup_risk_rating` | as API-17 | `{ rollupId }` | rating JSON |
| `pq_readiness` | as API-18 | `{ address }` | report JSON |
| `chain_oracle` | as API-19 | `{ query }` | data |
| `turnstile_balance` | free | `{}` | buyer L2 balance, open sessions |
| `turnstile_receipt` | free | `{ paymentId }` | receipt + verification |
Config: `turnstile mcp --buyer <keyfile> --budget 1QOR` (hard budget enforced client-side before signing).

---

## CLI (`packages/buyer`, binary `turnstile`)
| Command | Does |
|---|---|
| `turnstile keys` | show own qor1 + L2 account (never secrets) |
| `turnstile deposit <qor>` | L1 → L2 deposit (`depositToRollup`, min 1 QOR) |
| `turnstile register-kem` | register ML-KEM-1024 key on chain |
| `turnstile pay <url>` | one `exact` call end to end; prints answer + receipt id |
| `turnstile session open <seller> --credit <qor>` / `call <url>` / `close` | batch-settlement |
| `turnstile void <nonce>` | self-transfer to cancel an outstanding payment |
| `turnstile receipt <paymentId>` | fetch receipt |
| `turnstile verify <receipt.json>` | offline signature + online chain verification, prints each check |
| `turnstile withdraw <qor>` | L2 → L1 withdrawal; `--execute` after finality |
| `turnstile mcp` | run the MCP server |
Exit codes: 0 ok, 2 payment refused, 3 verification failed, 4 chain unreachable.


---

## Sessions (as built, P4.1) — served by `services/sellers`
| ID | Method + path | Purpose |
|---|---|---|
| API-20 | `POST /v1/session/:slug` | open a session. Body `{ sessionAccount, payer, buyer, link, creditUqor }`; the session account must already hold the credit on the rollup. Returns the seller-signed terms `{ sessionId, sessionAccount, payTo, creditLimitUqor, redeemEveryUqor, priceUqor, epoch, epochNonce, expiresAt, sellerSig }` |
| API-21 | any paid route with headers `x-turnstile-session: <id>` and `x-turnstile-voucher: <base64 qledger tx>` | one call. 200 returns the sealed answer plus `session { epoch, epochNonce, cumulativeUqor, calls }`. Refusals: `amount_mismatch`, `voucher_not_cumulative`, `wrong_nonce` (409, with `expectedCumulative`), `credit_exceeded` (402), `equivocation` (409, session blocked), `wrong_payee`, `wrong_account`, `bad_signature` (400) |
| API-22 | `POST /v1/session/:slug/:id/close` | redeem whatever is outstanding and close |
| API-23 | `GET /v1/session/:slug/:id` | session state |
| API-24 | `POST /api/v1/demo/session` (web) | streams a real 12-call session by the demo buyer; same rate limits as API-12 |

`POST /api/v1/receipts/verify` returns the rdk's six real check names: `rollupLayerBinding`, `batchStateRoot`, `anchorOnChain`, `creatorAuthority`, `pqcSignature`, `chainBinding` (this replaces the names listed under API-08 above).

## Added 3 Dec 2026
| ID | Method and path | What |
|---|---|---|
| API-20 | `POST https://<sellers>/mcp` | Hosted MCP (JSON-RPC 2.0, stateless). `initialize`, `ping`, `tools/list`, `tools/call`. A `tools/call` without payment returns `result.isError=true` and `structuredContent` = the x402 PaymentRequired (signed quote). Retry with `params._meta["x402/payment"]` = PaymentPayload (or a `PAYMENT-SIGNATURE` header); the result is the sealed answer plus `_meta["x402/payment-response"]`. A bad argument is refused with no quote and no charge. Tools: `rollup_risk_rating`, `pq_readiness`, `chain_oracle`. |
| API-21 | `GET https://<facilitator>/fees/terms`, `GET /fees` | Fee schedule (`bps`, `payee` rollup account) and per-seller earned, owed, settled and the settlement transactions. Site proxy: `GET /api/v1/fees`. |
| API-22 | `GET /api/v1/cap/policy/:agent`, `GET /api/v1/cap/check?agent=&seller=&amount=` | The agent's policy read from `AgentSpendCap`, and the contract's answer to "would this payment pass" (`ok`, `reason`: `ok`, `no_policy`, `cap_exceeded`, `cap_seller`, `cap_revoked`, `cap_expired`). Payments the contract refuses are answered by the facilitator with the same `reason` as `invalidReason` / `errorReason`. |
| API-23 | `GET /api/v1/exits/:batch/:index[?plain=1]` | The exit file of one withdrawal, sealed to the recipient's ML-KEM key (409 `kem_key_not_registered` when it has none; `?plain=1` returns the plain file). |
| API-24 | `GET /api/v1/zk`, `GET /api/v1/zk/verify[?tamper=1]` | The stored fee proof's public signals; and the FeeAudit contract's verdict on it (`tamper=1` lowers the fee by 1 uqor). |
