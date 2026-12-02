---
doc: trd
purpose: Technical requirements for Turnstile, and the normative x402 binding for QoreChain (schemes `exact` and `batch-settlement` on `cosmos:qorechain-diana`).
status: active
last_updated: 2026-12-02
owner: Abhishek
reads_with: [CANON.md, DECISIONS.md, API.md, DATA-MODEL.md, THREAT-MODEL.md, INTEGRATIONS.md]
---
# TRD: Turnstile

> Names and IDs follow [CANON.md](CANON.md). Locked choices are in [DECISIONS.md](../04-DELIVERY/DECISIONS.md).
> Truth labels: **[OBSERVED]** checked in the published package types/code or by running it · **[ASSUMED]** our inference, to be tested · **[UNKNOWN]** open, tracked in OPEN-QUESTIONS.
> "Verified in" means the published npm package at that exact version: `@qorechain/rdk@0.9.0`, `@qorechain/qoreseal@0.1.0`, `@qorechain/qoresign@0.2.0`, `@x402/core@2.33.0`.

## Contents
1. Platforms · 2. Frontend and hosting · 3. Backend and database · 4. Authentication and roles · 5. External services · 6. Architecture summary · 7. Security and privacy · 8. Performance and reliability · 9. Environments and delivery · 10. **x402 QoreChain binding (normative spec)** · 11. Ground-truth facts that shape the design · 12. Key decisions and trade-offs

---

## 1. Platforms
| Surface | Target | Notes |
|---|---|---|
| Web app | Evergreen desktop + mobile browsers (393 px and up), light + dark | Landing, live network view, receipt verifier, seller console |
| Buyer SDK / CLI | Node ≥ 22 (ESM) | `packages/buyer`, binary `turnstile` |
| Seller middleware | Hono (Node) and Next.js route handlers | `packages/seller` |
| MCP | Any MCP client (Claude Code, Claude Desktop, Cursor) over stdio or Streamable HTTP | `packages/mcp` |
| Contracts | QoreChain EVM (chain id 9800) | `contracts/ReceiptVerifier.sol` |

## 2. Frontend and hosting
| Item | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, Tailwind 4, shadcn (restyled), motion |
| Hosting | Vercel (project `turnstile`), function region `sin1` (Singapore), next to Neon `aws-ap-southeast-1` (D-17) and Railway region `asia-southeast1` |
| Data access | Server components read Neon through `packages/db`; the browser never calls QoreChain REST directly (it sends no CORS headers [OBSERVED in earlier probes]); `/api/v1/*` exposes a read API with CORS on |
| In-browser crypto | Receipt verification runs client-side too (rdk `verifySettlementReceipt` in `chain` mode via our CORS proxy) |

## 3. Backend and database
| Item | Choice |
|---|---|
| Services | `services/facilitator`, `operator`, `watchtower`, `indexer`, `sellers` (Hono on Node 22), one Railway service each |
| Database | Neon Postgres 17, project `turnstile`, branches `main` (prod) + `dev`; Drizzle ORM + drizzle-kit migrations; pooled URL for HTTP handlers, unpooled for migrations and long-lived loops |
| Queues | No broker. Postgres is the queue: `inbox_posts` and `redemptions` rows with `status` + `FOR UPDATE SKIP LOCKED` workers [DECISION: fewer moving parts] |
| Chain access | REST (reads), RPC/WebSocket (new-block subscription for the watchtower), signing via rdk `connectTx` with `gasPrice: "0.15uqor"` |

## 4. Authentication and roles
| Actor | How it authenticates | Can do |
|---|---|---|
| Buyer (agent) | Its ML-DSA-44 qledger signature on each payment; optionally SIWQ (QoreSign `signSiwq`) to read its own history | Pay, open sessions, read own receipts |
| Seller | ML-DSA-87 via QoreSign `signMessage` on quotes; seller registration is a signed message checked with `verifyMessageWithChain` against the key registered on chain | List resources, receive payments, redeem vouchers |
| Facilitator | Its own QoreChain account signs `MsgPostRollupData` | Post buyer-signed payments; never moves buyer funds on its own |
| Operator | Rollup creator + bonded submitter | Submit batches, execute withdrawals |
| Watchtower | Separate account and key (D-09) | Challenge bad batches |
| Public | None; rate-limited by IP | Read API, `POST /demo/pay` within caps |
| Admin | None in the app. Ops only through Railway/Neon consoles | — |

## 5. External services
Full table (limits, credential owner, failure mode): [INTEGRATIONS.md](INTEGRATIONS.md).

## 6. Architecture summary
```mermaid
flowchart LR
  B[Buyer agent / CLI / MCP client] -- 1. GET resource --> S[Seller API + seller middleware]
  S -- 2. 402 PAYMENT-REQUIRED (signed quote) --> B
  B -- 3. retry with PAYMENT-SIGNATURE (ML-DSA-44 qledger transfer) --> S
  S -- 4. /verify, /settle --> F[Facilitator]
  F -- 5. MsgPostRollupData (pays L1 gas) --> Q[(QoreChain L1: turnstile-1 inbox)]
  S -- 6. 200 + PAYMENT-RESPONSE + ML-KEM-sealed answer --> B
  O[Operator] -- batches (ML-DSA-87 anchored) --> Q
  W[Watchtower, own key] -- replay; challenge if wrong --> Q
  I[Indexer] -- events --> D[(Neon)]
  F & S & O & W --> D
  WEB[apps/web on Vercel] --> D
```
Detail, deployment and module internals: [SYSTEM-ARCHITECTURE.md](SYSTEM-ARCHITECTURE.md).

## 7. Security and privacy
| Data | Sensitivity | Control |
|---|---|---|
| Mnemonics / L2 seeds | Secret | `~/.config/turnstile/*.json` (0600) locally; Railway per-service variables in prod; never in git, logs, Neon or API responses |
| Paid answers | Private to the buyer | Sealed with ML-KEM-1024 (QoreSeal `mlkem` mode) to the buyer's on-chain KEM key; the facilitator and Neon only store the envelope hash |
| Payments, batches, receipts | Public (on chain) | Mirrored in Neon for speed; the chain is the source of truth |
| IP addresses | Personal data | Only as an HMAC (`ip_hash`) in `rate_limits`; rows deleted after 48 h |
Threats and mitigations: [THREAT-MODEL.md](THREAT-MODEL.md).

## 8. Performance and reliability targets
| Metric | Target | Basis |
|---|---|---|
| 402 challenge (quote) | p95 < 150 ms | local signing, no chain call |
| `/verify` | p95 < 250 ms | signature check + Neon read + cached L2 state |
| `exact` call end to end (pay → answer) | p95 < 2.5 s | answer released after the post is in a block (≈1.46 s block) |
| `batch-settlement` call (after session open) | p95 < 300 ms | voucher check only, no chain write |
| Posted → batched | ≤ ~60 s | `QLEDGER_FRESH_POST_BLOCKS = 20` lets a batch skip posts younger than 20 blocks (~29 s) [OBSERVED constant] |
| Batched → final | 3,600 s | challenge window (rollup param) |
| Watchtower reaction | < 10 s after a bad batch lands | WebSocket new-block subscription, pre-synced state |
| Availability | services restart on crash (Railway restart policy), `/health` on each | single region; no SLA claimed |
| Backups | Neon point-in-time restore (free plan window) | chain is the source of truth; Neon is rebuildable by the indexer from height 0 of the rollup |

## 9. Environments and delivery
| Env | Where | DB | Chain |
|---|---|---|---|
| local | laptop, `pnpm dev` | Neon branch `dev` | testnet `qorechain-diana` (needs `NODE_OPTIONS="--dns-result-order=ipv4first --no-network-family-autoselection"` on the owner's machine) |
| preview | Vercel preview per PR | Neon branch `dev` | testnet, read-only |
| prod | Vercel `main` + Railway services | Neon `main` | testnet `qorechain-diana`, rollup `turnstile-1` |
CI (GitHub Actions): `pnpm verify` = typecheck + lint + unit tests + build on every push; contracts `forge test`; a secret scan. Tests never touch the chain or any paid API; chain behaviour is tested with rdk `MockTxClient` and `QledgerLedger` [OBSERVED both exported].

---

## 10. x402 QoreChain binding (normative)

The key words MUST, SHOULD, MAY are used as in RFC 2119. This section is the reference the code in `packages/x402-qorechain` implements.

### 10.1 Network, asset, units
| Field | Value |
|---|---|
| x402 version | `2` |
| `network` | `cosmos:qorechain-diana` (CAIP-2). [OBSERVED] `@x402/core@2.33.0` validates V2 networks with `/^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}$/`; `cosmos:qorechain-diana` passes and a full `PaymentRequired` with it validates. |
| `caipFamily` (facilitator) | `cosmos:*` (pattern used by the core for `eip155:*` / `solana:*` [OBSERVED]) |
| `asset` | `uqor` (the rollup's withdrawal denom is `uqor` [OBSERVED `QLEDGER_WITHDRAWAL_DENOM`]) |
| `amount` | decimal string of uqor (1 QOR = 1,000,000 uqor) |
| `payTo` | the seller's 32-byte qledger account id, lower-case hex (64 chars) |
| Headers | `PAYMENT-REQUIRED` (402 response), `PAYMENT-SIGNATURE` (client retry), `PAYMENT-RESPONSE` (200 response); each a base64 JSON object [OBSERVED header names in `@x402/core/http`] |

### 10.2 The qledger transaction (what the buyer signs) [OBSERVED in `@qorechain/rdk@0.9.0`]
```ts
interface QledgerTx { scheme: number; publicKey: Uint8Array; kind: number; nonce: bigint;
  to?: Uint8Array; recipient?: string; amount: bigint; signature: Uint8Array }
```
| Fact | Consequence for x402 |
|---|---|
| Fields are only scheme, key, kind (1 transfer / 2 withdraw), nonce, to/recipient, amount, signature. **No memo, no expiry, no fee field.** | Payment ↔ request binding cannot live inside the tx. We bind it **by construction** (§10.4): the signed quote pins `(payer account, nonce, payTo, amount)`, so exactly one transaction can satisfy it. Expiry is enforced off-chain by the facilitator and on-chain by the buyer voiding the nonce (§10.7). |
| Signature: ML-DSA-44 (`QLEDGER_SCHEME_MLDSA44`) over `qledgerSigningMessage(chainId, rollupId, unsigned)` | A payment signed for `turnstile-1` on `qorechain-diana` cannot be replayed on another rollup or chain. |
| Signing is deterministic (`signQledgerTx`) | Same inputs → same bytes → stable `paymentId = sha256(encodeQledgerTx(tx))`. Idempotency key for free. |
| Execution (`executeQledger`): a tx applies only if `tx.nonce === account.nonce`, `amount > 0`, `balance ≥ amount`; otherwise it is **silently skipped** | "Posted" is not "paid". The facilitator simulates against current L2 state before posting, and `/settle` reports success only after inclusion; the indexer later confirms it applied in a batch. |
| Strict sequential nonce per account | One buyer account has one payment in flight per nonce. The facilitator keeps a per-account FIFO and posts in nonce order from a single L1 signer (ordered by its L1 account sequence) [ASSUMED ordering holds across consecutive L1 txs of one sender: test in P-spike]. |
| A transfer to oneself only bumps the nonce | Buyers have a **void** primitive: post a self-transfer at nonce N to cancel any outstanding payment or voucher at N. |
| Encoded transfer size **3,783 bytes** (pk 1,312 + sig 2,420 + fields) [OBSERVED by encoding one]; max post `QLEDGER_MAX_POST_BYTES = 6,144` [OBSERVED]; one tx per post | One payment per `MsgPostRollupData`. ≤ 64 entries per batch (`QLEDGER_MAX_BATCH_ENTRIES`) [OBSERVED]. |

### 10.3 Quote (inside `PAYMENT-REQUIRED`)
`PaymentRequired` (x402 v2 shape [OBSERVED schema]): `{ x402Version: 2, error?, resource: { url, description?, mimeType?, serviceName?, tags?, iconUrl? }, accepts: PaymentRequirements[] }`.
Each `PaymentRequirements` = `{ scheme, network, amount, asset, payTo, maxTimeoutSeconds, extra }`. Our `extra`:

| `extra` key | Type | Meaning |
|---|---|---|
| `rollupId` | string | `turnstile-1` |
| `chainId` | string | `qorechain-diana` |
| `quoteId` | string (uuid v7) | unique per 402 |
| `requestHash` | hex32 | sha256 of canonical request (method, path, query, body hash) — binds the answer to this request |
| `payer` | hex32, optional | buyer account if known (from a previous call or SIWQ) |
| `nonce` | string, optional | the payer nonce this quote expects (`exact`); absent → client uses its next nonce and the facilitator checks it |
| `facilitator` | URL | facilitator that will settle |
| `facilitatorFee` | uqor string | included in `amount`; shown separately for transparency |
| `sealTo` | `"registry"` | answer is sealed to the buyer's on-chain ML-KEM key |
| `seller` | qor1 address | seller's QoreChain account (signer of the quote) |
| `quoteSig` | base64 | QoreSign `signMessage` ML-DSA-87 signature over the canonical JSON of `{quoteId, requestHash, scheme, network, amount, asset, payTo, maxTimeoutSeconds, expiresAt, rollupId}` |
| `expiresAt` | unix seconds | now + `maxTimeoutSeconds` |
| `session` (batch-settlement only) | object | `{ creditLimit, redeemEvery, sessionTtl }` — §10.6 |

Clients MUST verify `quoteSig` with QoreSign `verifyMessageWithChain` against the ML-DSA-87 key registered on chain for `seller` [OBSERVED function exported in `@qorechain/qoresign@0.2.0`], and MUST refuse if it fails, if `payTo` differs from the seller's registered `payTo`, or if `expiresAt` has passed.

### 10.4 Scheme `exact`
**Client payload** (`PAYMENT-SIGNATURE`, base64 JSON, x402 v2 `PaymentPayload` = `{ x402Version, resource, accepted, payload, extensions }` [OBSERVED keys]):
```json
{ "x402Version": 2,
  "resource": { "url": "https://sellers.turnstile.../v1/rating/turnstile-1" },
  "accepted": { "scheme": "exact", "network": "cosmos:qorechain-diana", "amount": "50000", "asset": "uqor",
                "payTo": "59e9…", "maxTimeoutSeconds": 60, "extra": { "quoteId": "…", "requestHash": "…", "…": "…" } },
  "payload": { "tx": "<base64 encodeQledgerTx>", "payer": "<hex32 account id>", "nonce": "17",
               "buyer": "<qor1 address that owns the registry ML-KEM key (D-19)>",
               "link": "<base64 JSON QoreSign MessageSignature; required only until T-19 has this payer>" },
  "extensions": {} }
```
**Facilitator `/verify` rules** (each a numbered check; a failure returns `isValid:false` with `invalidReason`):

| # | Check | `invalidReason` |
|---|---|---|
| V1 | `x402Version == 2`, scheme `exact`, network `cosmos:qorechain-diana` | `unsupported_scheme` / `unsupported_network` |
| V2 | `accepted` equals one of the seller's issued requirements for `quoteId` (stored in `quotes`, T-03) byte-for-byte; quote not expired; quote not already consumed | `quote_mismatch` / `quote_expired` / `quote_used` |
| V3 | `decodeQledgerTx(tx)` returns exactly one tx; `kind == 1` (transfer) | `invalid_payload` |
| V4 | `verifyQledgerTx(tx, chainId, rollupId)` | `invalid_signature` |
| V5 | `qledgerAccountId(tx.publicKey) == payer`; `tx.to == payTo`; `tx.amount == amount` | `recipient_mismatch` / `amount_mismatch` / `payer_mismatch` |
| V6 | `tx.nonce` equals the payer's **effective next nonce** = L2 nonce after applying the facilitator's own queued, not-yet-batched posts | `nonce_mismatch` |
| V7 | payer's effective balance ≥ amount | `insufficient_funds` |
| V8 | `paymentId` not seen before (T-15 idempotency, T-04 unique) | `duplicate_payment` |
| V9 | buyer account not on the equivocation blocklist | `payer_blocked` |
| V10 | `buyer` is linked to `payer` in T-19, or `link` verifies with `verifyMessageWithChain({ chainId, signer: buyer, data: linkText(payer), signature, requirePq: true })` and the account has no other link (D-19, TH-27); `buyer` has a registered ML-KEM key (`fetchMlkemPublicKey`) | `buyer_unlinked` / `buyer_no_kem_key` |

**`/settle`**: re-runs V1–V10 under a row lock, inserts `payments` (status `queued`), posts `MsgPostRollupData{rollupId, data: tx}` from the facilitator account, waits for the L1 tx to be in a block, sets `posted`, and returns x402 `SettleResponse` `{ success, payer, transaction: <L1 tx hash>, network, amount }` [OBSERVED type shape]. The indexer later moves the row to `batched` (batch index) and `final` (window closed).
**Seller rule (A402-style binding of payment ↔ execution):** the seller MUST execute the request only after `/settle` returns `success:true`, and MUST seal the answer with `aad = sha256(quoteId ‖ requestHash ‖ paymentId)`. The `PAYMENT-RESPONSE` carries `{ success, transaction, network, payer, paymentId, quoteId, answerHash }`, signed by the seller (`responseSig`). A buyer can therefore prove: *this* payment bought *this* answer for *this* request.

### 10.5 Fee math (per post) 
| Item | Value | Label |
|---|---|---|
| Posted-data fee | 10 uqor/byte, min 1 KiB billed → 3,783 B ≈ **37,830 uqor (0.0378 QOR)** | [OBSERVED param × measured size] |
| L1 gas for `MsgPostRollupData` at 0.15 uqor/gas | gas units [UNKNOWN] — measured in P-spike, recorded in PROOF | |
| Consequence | `exact` is for calls priced ≥ ~0.05 QOR; cheap high-frequency calls use `batch-settlement` (one post per redemption, not per call) | [DECISION D-03] |
| Facilitator fee | `facilitatorFee` in `extra`, paid inside the rollup by the seller in a periodic sweep transfer to the facilitator's L2 account (the buyer's tx pays the seller only, because a qledger tx has a single recipient) | [DECISION] |

### 10.6 Scheme `batch-settlement` (bounded-credit vouchers)
**Why not capital-backed:** qledger-v1 has no escrow or lock: the only operations are transfer and withdraw [OBSERVED `executeQledger`]. A buyer always keeps the power to spend or void its next nonce. So we implement the x402 batch-settlement idea with **bounded credit**: the seller's maximum loss is a per-session `creditLimit` it chooses. (D-03 records this.)

| Step | What happens |
|---|---|
| Open | Buyer creates a **session account** (fresh ML-DSA-44 key from its seed + session index) and funds it with an ordinary qledger transfer (`exact`-style, posted by the facilitator). `sessions` row: `{sessionId, payer, sessionAccount, seller, payTo, creditLimit, redeemEvery, epoch: 0, nonce: <session account nonce>}` |
| Call k | Buyer sends voucher `v_k` = a qledger transfer **from the session account at nonce `n_e` (the epoch's nonce) to `payTo` for the cumulative amount `C_k = C_{k-1} + price_k`**, signed. The seller's middleware checks V3–V5, `C_k == C_{k-1} + price_k`, `C_k ≤ balance(sessionAccount)` and `C_k − redeemed ≤ creditLimit`, stores it, serves the answer. No chain write. |
| Redeem | When `C_k − C_redeemed ≥ redeemEvery`, on session close, or on TTL: the seller hands the **latest** voucher to the facilitator `/settle` → posted → applied → nonce advances to `n_e + 1` → new epoch, vouchers restart cumulative from 0 at the new nonce. |
| Close | Buyer or seller closes; seller redeems the latest voucher; buyer withdraws the rest of the session account. |
| Equivocation | Two **different** valid txs from the same account at the same nonce (both pass `verifyQledgerTx`) are a self-contained proof. The facilitator stores both (`vouchers.equivocation_of`), blocks the account (V9) and shows it on the public page. |
| Buyer voids / front-runs | Buyer posts a self-transfer or a lower voucher at `n_e` before the seller redeems → the seller's voucher is skipped. Seller loss ≤ `creditLimit`. Detectable (the void is on chain), then the session is blocked. |
| Seller over-claims | Impossible: the seller can only post vouchers the buyer signed, and only one applies per nonce. |

Voucher `invalidReason`s (in addition to V3–V5, V9, V10): `voucher_not_cumulative`, `credit_exceeded`, `session_closed`, `equivocation`. Shapes: CONTRACTS.md §4.

### 10.7 Expiry and voiding
- Facilitator MUST NOT post an `exact` payment after `expiresAt + 30 s`.
- A buyer whose call failed after paying can void the nonce if it was never posted (self-transfer at N, amount ≥ 1). The SDK does this automatically after `maxTimeoutSeconds` with no `PAYMENT-RESPONSE`.
- Refund policy for a paid call whose answer failed: the seller returns the amount with an L2 transfer and records it in `payments.refund_tx`. [DECISION]

### 10.8 Sealed answers (QoreSeal) [OBSERVED in `@qorechain/qoreseal@0.1.0`]
| Item | Value |
|---|---|
| Call | `seal({ chainId: "qorechain-diana", purpose: "turnstile/answer/v1", mode: "mlkem", recipients: [buyerKem], plaintext, aad })`; buyer opens with `open({ chainId, purpose, envelope, keys, aad })` |
| Recipient key | The linked `buyer` qor1 (T-19, D-19) → `fetchMlkemPublicKey({ rest, address: buyer })` from the chain KEM registry; **never** taken from request headers (prevents a man-in-the-middle swapping the key) |
| `aad` | `sha256(quoteId ‖ requestHash ‖ paymentId)` |
| Size | `envelopeSize = header + recipients × entry + nonce + plaintext + tag`; measured: 1 recipient, 0-byte plaintext → **1,688 B**; 1 KiB → 2,712 B; 2 recipients + 1 KiB → 4,344 B |
| Where it travels | HTTP body (no size limit we rely on). If a sealed **usage record** is posted on chain it must fit one post: ≤ 6,144 B → plaintext ≤ ~4,456 B for one recipient. Whether `qledger-v1` accepts a non-tx post (it is skipped by execution, not refused) is **[UNKNOWN]**: spike before relying on it |
| KEM registration | Each buyer and seller registers its ML-KEM-1024 key (`registerKemKeyMsg`, algorithm id 2); KEM ciphertext and encapsulation key are 1,568 B [OBSERVED constants] |

### 10.9 Receipts
Two layers, both verifiable without trusting Turnstile:
| Layer | Built with | Proves |
|---|---|---|
| **Batch receipt** | rdk `buildSettlementReceipt` → `SettlementReceipt` v2 (`chainId, rollupId, layerId, batchIndex, creator, algorithm: "ML-DSA-87", stateRoot, batchStateRoot, mainChainHeight, pqcSignature, transactionCount, …`) [OBSERVED] | The batch's state root is anchored on QoreChain with an ML-DSA-87 signature. `verifySettlementReceipt` in `chain` mode is the only mode that returns `valid: true`; `signature-only` always returns `valid: false` [OBSERVED doc comment] — we show both honestly. |
| **Payment receipt** (Turnstile) | `{ paymentId, quoteId, requestHash, answerHash, payer, payTo, amount, nonce, postTx, postHeight, inboxSeq, batchIndex, batchReceipt, l2Proof }` + seller `responseSig` | This payment was posted, applied in batch N (replay of the batch inputs with `executeQledger` shows the payer's nonce advanced and the payee credited), and that batch is anchored. Verified in the CLI (`turnstile verify`), in the browser (`/verify`), and on EVM by `ReceiptVerifier.sol` (ML-DSA-87 check through the chain's PQC precompile) |

### 10.10 Error codes (HTTP + x402)
| HTTP | When | Body |
|---|---|---|
| 402 | no or invalid payment | `PAYMENT-REQUIRED` header + JSON `{ error, accepts }` (`error` = an `invalidReason` from §10.4 on a retry) |
| 409 | `nonce_mismatch`, `quote_used`, `duplicate_payment` | x402 error + `expectedNonce` |
| 422 | malformed payload | `invalid_payload` |
| 429 | rate limit | `Retry-After` |
| 502 | facilitator could not post (chain refused) | rdk `decodeRdkTxError` message |
| 503 | chain unreachable | retry hint |
Chain refusals are decoded with rdk `decodeRdkTxError` and surfaced verbatim in logs and `/settle` `errorMessage`.

---

## 11. Ground-truth facts that shape the design (all [OBSERVED] in `@qorechain/rdk@0.9.0` unless marked)
| Fact | Value | Design impact |
|---|---|---|
| `QLEDGER_MAX_POST_BYTES` | 6,144 | one ML-DSA-44 tx (3,783 B) per post |
| `QLEDGER_MAX_BATCH_ENTRIES` | 64 | operator batches ≤ 64 inbox entries; at 10 batches/block the inbox, not the batcher, is the limit |
| `QLEDGER_FRESH_POST_BLOCKS` | 20 | posts < 20 blocks old may wait for the next batch |
| `QLEDGER_SLASH_BURN_PERCENT` | 50 | a successful challenge burns 50% of the 1,000 QOR bond, the challenger gets the rest |
| `MIN_ROLLUP_DEPOSIT_UQOR` | 1,000,000 (1 QOR) | smallest L1 → L2 deposit |
| `RECEIPT_VERSION` / `RECEIPT_ALGORITHM` | 2 / ML-DSA-87 | receipts carry `chainId` |
| `MAX_PENDING_OPTIMISTIC_BATCHES` | 4,096 | not a constraint at our volume |
| `DEFAULT_RDK_PARAMS.defaultChallengeWindow` | 604,800 s (library default) | the live chain param is 3,600 s (CANON) — always read params from chain, never from defaults |
| x402 `PaymentFlowName` | `authorization` \| `upfront` \| `escrow` [OBSERVED `@x402/core`] | `exact` → `upfront`; `batch-settlement` → `authorization` |
| x402 interfaces [OBSERVED] | Client: `scheme`, `createPaymentPayload(x402Version, requirements, ctx)`. Server: `scheme`, `defaultAssetTransferMethod`, `paymentFlows`, `parsePrice(price, network)`. Facilitator: `scheme`, `caipFamily`, `getExtra(network)`, `getSigners(network)`, `verify(payload, req)`, `settle(payload, req)`. `SupportedResponse = { kinds, extensions, signers }` | `packages/x402-qorechain` implements these three for both schemes and registers them with the stock `x402Client` / resource server / facilitator, so standard x402 tooling works unchanged |

## 12. Key decisions and trade-offs
| Choice | Reason | Alternative |
|---|---|---|
| Binding by construction (quote pins payer, nonce, payTo, amount) | qledger tx has no memo | Encode a memo in `amount` low digits (fragile, rejected) |
| Bounded-credit vouchers | no escrow in qledger-v1 | Facilitator-held session keys (custodial, rejected) |
| Facilitator posts, seller pays facilitator fee in-rollup | buyer needs no L1 gas; single-recipient tx | Buyer signs two txs per call (doubles posts) |
| Postgres as queue | one dependency fewer | Redis/BullMQ |
| Seal to registry keys only | stops key-swap MITM | Key in header |
