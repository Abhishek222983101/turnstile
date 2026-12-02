---
doc: system-architecture
purpose: The engineering reference for Turnstile. What every part is, how data and money move, and how it is deployed, secured and observed.
status: active
owner: Abhishek
last_updated: 2026-12-02
reads_with: [03-SYSTEM/CANON.md, 04-DELIVERY/DECISIONS.md, 04-DELIVERY/BUILD-PLAN.md]
---
# Turnstile: System Architecture

> **Turnstile is the x402 payment network for QoreChain, settled by a post-quantum rollup.** Any API adds one middleware and gets paid per call; any AI agent or MCP client pays from **one rollup deposit that pays every seller**, with an ML-DSA-44 signature; answers come back sealed with ML-KEM-1024; batches are anchored with ML-DSA-87, challengeable by an independent watchtower, and paid out by Merkle withdrawal with a verifiable receipt.

## The whole system at a glance

```mermaid
flowchart LR
  subgraph Clients
    A1[AI agent<br/>packages/buyer]:::c
    A2[MCP client<br/>Claude, Cursor]:::c
    A3[Browser buyer<br/>QoreX or demo key]:::c
  end
  subgraph Vercel
    W[apps/web<br/>landing · app · /api/v1]:::v
  end
  subgraph Railway
    S[services/sellers<br/>rating · pqready · oracle]:::r
    F[services/facilitator<br/>/verify /settle]:::r
    O[services/operator<br/>batcher · withdrawals · receipts]:::r
    WT[services/watchtower<br/>own key · replay · challenge]:::r
    I[services/indexer<br/>chain → Neon]:::r
    M[packages/mcp<br/>paid tools]:::r
  end
  DB[(Neon Postgres<br/>T-01…T-19)]:::d
  subgraph QoreChain["QoreChain testnet qorechain-diana"]
    INB[turnstile-1 inbox<br/>MsgPostRollupData]:::q
    BAT[batches + ML-DSA-87 anchors<br/>MsgSubmitBatch]:::q
    REG[PQC + KEM registry]:::q
    WD[MsgExecuteWithdrawal]:::q
    EVM[EVM 9800<br/>ReceiptVerifier.sol]:::q
  end
  A1 -- "HTTP + x402 headers" --> S
  A2 -- "MCP + _meta x402/payment" --> M --> S
  A3 --> W --> S
  S -- verify / settle --> F -- "post signed L2 tx" --> INB
  O -- "replay inbox, plan, anchor" --> BAT
  O -- "Merkle proof" --> WD
  WT -- "replay every batch" --> BAT
  WT -. "challengeBatch on mismatch" .-> BAT
  S -- "KEM key lookup" --> REG
  I --> DB
  W --> DB
  F --> DB
  O --> DB
  WT --> DB
  W -. "verify receipt" .-> EVM
  classDef c fill:#eef,stroke:#557
  classDef v fill:#efe,stroke:#575
  classDef r fill:#fef6e6,stroke:#a73
  classDef d fill:#eef7ff,stroke:#357
  classDef q fill:#f3eaff,stroke:#639
```

## Contents
0. How to use this document · 1. Ground truth · 2. Requirements → modules · 3. Product on one page · 4. Principles · 5. Stack · 6. Repository layout · 7. Diagrams · 8. Modules in depth · 9. Data model · 10. API · 11. Security · 12. Performance · 13. Observability · 14. Environment variables · 15. Deploy and rollback · 16. Not built / limits · 17. References and credits

---

## 0. How to use this document

**For the coding agent:**
1. Read §0–§4 once. For the sub-phase you are on (BUILD-PLAN `P<n>.<m>`), read only the matching module in §8 plus the T-xx / API-xx rows it names.
2. Names (packages, tables, routes, env vars, roles) come from `CANON.md`. If you need a new name, add it to CANON first.
3. Before touching an SDK, read the **installed** types in `node_modules/@qorechain/*/dist/index.d.ts` or `@x402/*`. Never trust memory for RDK 0.9, QoreSeal 0.1, x402 v2.
4. A sub-phase is done only when its acceptance check **ran green**. Update BUILD-PLAN, CURRENT-STATE and (for any chain action) `PROOF.md` in the same commit.
5. Never write keys, mnemonics or seeds into code, docs, logs, Neon or the inbox. Keys load through `packages/core/src/env.ts` only.
6. If code and this doc disagree, stop and fix one of them.

**For humans:** `docs/OVERVIEW.md` explains each part in plain words. This file is the engineering detail.

**Status legend:** ✅ done and verified · 🟡 in progress · ⬜ not started · 🧪 assumption that must be spiked first.

---

## 1. Ground truth (verified 2 Dec 2026, 16:50 IST)

| Fact | Value | How verified |
|---|---|---|
| Network | `qorechain-diana`, EVM chain id 9800, block ≈1.46 s | [OBSERVED] REST + workshop |
| Endpoints | REST `api-testnet.qore.host` (no CORS, rate-limited) · RPC `rpc-testnet.qore.host` · EVM `evm-testnet.qore.host` | [OBSERVED] |
| RDK params | `min_stake_for_rollup` 10,000 QOR (1% burned) · `min_submitter_bond` 1,000 QOR · `default_challenge_window` 3,600 s · `max_posted_data_bytes` 131,072 · `posted_data_fee_per_byte` 10 uqor · `posted_data_retention_blocks` 648,000 · `max_batches_per_block` 10 · `max_rollups` 200 | [OBSERVED] `GET /qorechain/rdk/v1/params` at 16:50 |
| qledger-v1 limits (RDK 0.9.0 constants) | `QLEDGER_MAX_BATCH_ENTRIES` 64 · `QLEDGER_MAX_POST_BYTES` ≈6 KiB · `QLEDGER_FRESH_POST_BLOCKS` 20 · `QLEDGER_MAX_PENDING_BATCHES_PER_SUBMITTER` 1,024 · `QLEDGER_SLASH_BURN_PERCENT` 50 · `MIN_ROLLUP_DEPOSIT_UQOR` 1 QOR | [OBSERVED] `index.d.ts` |
| qledger tx | fields `scheme, publicKey, kind (1 transfer / 2 withdraw), nonce, to?, recipient?, amount, signature`. **No memo, no expiry.** One inbox post = one tx | [OBSERVED] `index.d.ts:1270` |
| qledger nonce rule | a tx executes only if `tx.nonce === account.nonce`, `amount > 0`, `balance ≥ amount`; otherwise it is **skipped (no-op)**, not an error. A self-transfer bumps the nonce | [OBSERVED] `executeQledger` in `index.js` |
| Roles | 8 keys created 16:37 IST by `scripts/keys-new.mjs` into `$TURNSTILE_KEYS_DIR` (default `~/.config/turnstile`, outside the repo), files 0600; addresses in CANON | [OBSERVED] |
| Rollup `turnstile-1` | **active** since height 11143821 (16:53 IST): optimistic, based, qledger-v1, window 3,600 s, escrow 9,900 QOR, layer `turnstile-1` auto-created with a separate 1,000 QOR layer stake (charged in the create tx); operator bonded 1,000; batch 0 at height 11143929 (4 entries, 1 withdrawal). Bank sends from a PQC-registered account must be hybrid-signed (`RdkTxClient.broadcast`, untyped) | [OBSERVED] docs/evidence/chain-log.md |
| Packages (npm, 2 Dec) | `@qorechain/sdk` 0.14.0 · `rdk` 0.9.0 · `qoreseal` 0.1.0 · `qoresign` 0.2.0 · `mcp` 0.1.1 · `qorescan` 0.1.0 · `wallet-adapter` 0.6.0 · `@x402/core` 2.33.0 · `@x402/mcp` 2.33.0 | [OBSERVED] `npm view` |
| Local Node quirk | needs `NODE_OPTIONS="--dns-result-order=ipv4first --no-network-family-autoselection"` to reach qore.host | [OBSERVED] |
| Reference code | Workshop 4 `rollup.mjs` (create, bond, deposit, post, batch, withdraw, receipt, cheat, watchtower) | [OBSERVED] [github.com/qorechain/build-before-qday](https://github.com/qorechain/build-before-qday) `workshop-4/01-rollup` |
| Neon | project `turnstile` exists (aws-ap-southeast-1); URLs in `.env` (0600, git-ignored) | [OBSERVED] D-17 |
| Sizes | signed qledger transfer 3,783 B (one payment per post, ≈0.038 QOR data fee) · sealed-answer overhead 1,688 B (1 recipient) | [OBSERVED] TRD §11 |

✅ `@x402/core` accepts network `cosmos:qorechain-diana` [OBSERVED TRD §10.1]. 🧪 still to spike (BUILD-PLAN P1.1): scheme registration for `cosmos:*` end to end · inbox order of consecutive posts (Q-16) · gas per post (Q-17) · non-tx post acceptance (TRD §10.8) · watchtower WebSocket new-block subscription on `wss://rpc-testnet.qore.host/websocket` [ASSUMED] · `min_anchor_interval` 100 effect on anchoring cadence [UNKNOWN] → OPEN-QUESTIONS.

---

## 2. Requirements → modules (PR table)

Requirement IDs `PR-xx` are owned by `02-PRODUCT/PRD.md`; coverage with evidence lives in `01-BUSINESS/COVERAGE.md`. This table maps each **track requirement** (Protocol Builders brief, word for word in DEEP-CONTEXT) and rubric line to the module that meets it.

| # | Requirement | Met by | Evidence (E-xx in PROOF.md) |
|---|---|---|---|
| R1 | ML-DSA-signed batches | `services/operator` batcher: every `submitBatch` with an ML-DSA-87 anchor (`anchor: "require"`) | batch list, 100% anchored |
| R2 | Withdrawal | operator withdrawal executor: `executeWithdrawal` with a qledger Merkle proof after the 3,600 s window; a replay is refused | ≥10 withdrawals from ≥3 non-operator accounts + 1 refused replay |
| R3 | Verified settlement receipt | operator receipt builder (`buildSettlementReceipt`) → `T-11`, `receipts/*.json`; verified by CLI (`packages/buyer`), browser (`/app/ledger`, tamper toggle) and Solidity (`contracts/ReceiptVerifier.sol`) | receipt files, verify page, EVM call |
| R4 | Watchtower | `services/watchtower`: own key, pre-synced, replays every batch, checks state + withdrawals roots, builds the fraud proof locally, sends `challengeBatch`; `/health`; also watches other qledger rollups (`T-18`) | drill challenge tx won by our key; detection log with timings |
| R5 | ML-KEM data protection | `packages/x402-qorechain` seal step: every paid answer sealed with QoreSeal `mlkem` to the buyer's **registry** KEM key; each settled call's **sealed usage record** (to buyer + seller) posted with `MsgPostRollupData` if the P1.1 spike confirms non-tx posts are accepted; fallback: record in T-11, hash in the signed receipt | `MsgRegisterKEMKey` txs; inbox txs carrying ciphertext |
| R6 | Threat model | `THREAT_MODEL.md` (repo root) generated from `03-SYSTEM/THREAT-MODEL.md` (TH-xx) | file |
| J1 | Works as described (25) | live site, 60-second judge path (`/app/playground`, no wallet), `PROOF.md` regenerated by CI | live URL, video |
| J2 | QoreChain tech usage (25) | SDK, RDK, rdk-cli, QoreSeal, QoreSign, MCP, QoreScan, wallet-adapter (QoreX), PQC registry, EVM PQC precompiles; each exercised from a listed address | Verified list screenshot |
| J3 | PQ correctness (20) | ML-DSA-44 payments, ML-DSA-87 anchors + quotes, ML-KEM answers; no classical fallback; tamper tests; QoreScan CBOM in CI | tests + `cbom.json` |
| J4 | Originality (15) | the only rollup that speaks **x402**: shared ledger for agent payments, `batch-settlement` vouchers, agent supply chain (rating pays oracle inside the rollup) | — |
| J5 | Clarity, UX, docs (15) | NiryatIQ shell, 6-page app, juror table (feature → code line → tx), `llms.txt` + `AGENTS.md` for reviewer agents | — |

---

## 3. The product on one page

| | |
|---|---|
| **Seller** | Adds `@turnstile/seller` middleware to any route with a price. Unpaid requests get **HTTP 402** with a `PAYMENT-REQUIRED` header listing two ways to pay (`exact`, `batch-settlement`) and a quote signed with ML-DSA-87. Earnings accrue inside `turnstile-1`; withdraw to `qor1…` any time after finality. |
| **Buyer** | Any x402 v2 client with our scheme plug-in (`@turnstile/buyer`), or an MCP client through `packages/mcp`. Deposits once into the rollup (`MsgDepositToRollup`, also from QoreX). Each call is paid with an ML-DSA-44-signed qledger transfer. **No L1 gas per call**; the facilitator posts. |
| **Facilitator** | Standard x402 facilitator API (`/supported`, `/verify`, `/settle`) for network `cosmos:qorechain-diana`. Verifies signatures, nonces and balances against the replayed rollup state, posts the signed tx to the inbox, returns the inbox sequence + L1 hash. |
| **Rollup** | `turnstile-1`: qledger-v1, based sequencing (inbox order is the order), optimistic with a 3,600 s challenge window. Operator batches every ~3 min (≤64 entries), each batch ML-DSA-87 anchored. |
| **Watchtower** | Separate key and process. Replays every batch from inbox data; on any mismatch builds the fraud proof and challenges within 1–2 blocks. |
| **Receipts** | One `SettlementReceipt` per finalised batch with withdrawals; anyone can verify (CLI, browser, Solidity). |
| **Demo sellers** | `rating` (rollup risk rating for any RDK rollup), `pqready` (PQ-readiness report for any `qor1`), `oracle` (chain data; `rating` buys from it inside the rollup = agent supply chain). Prices: 0.05 QOR `exact`, 0.001–0.002 QOR per call in a session (API-17..19). |

**Money path, one call (`exact`):** buyer L2 balance −0.05 → seller L2 balance +0.05 (inbox post now, batch in ≤3 min, final after 1 h) → seller withdraws to L1 with a Merkle proof → receipt.

**Money path, a session (`batch-settlement`):** buyer funds a session account; each call signs a cumulative voucher (same nonce, rising total) within a seller-chosen credit limit; the seller redeems the latest with **one** inbox post for N calls, then a new epoch starts at the next nonce.

---

## 4. Architecture principles

| # | Principle | Consequence |
|---|---|---|
| P1 | **Standards first.** Speak x402 v2 exactly; add QoreChain only as a scheme/network binding | Any x402 client can integrate by adding one scheme package |
| P2 | **The chain is the source of truth; Neon is a cache and an index** | Every row that reflects chain state stores the tx hash / inbox sequence; the indexer can rebuild Neon from height 0 of the rollup |
| P3 | **Post-quantum everywhere it matters, classical nowhere it matters** | Payments ML-DSA-44; anchors and quotes ML-DSA-87; answers ML-KEM-1024; L1 txs hybrid (secp256k1 + ML-DSA-87 via RDK). No ECDSA-only path for value |
| P4 | **Keys from the chain, never from headers** | KEM keys from the registry, PQC keys from `pqc` module; a header can't redirect encryption or forge a seller |
| P5 | **Least privilege per role** | 8 keys; the watchtower and operator never share a key or a process |
| P6 | **Idempotent everything** | `T-15 idempotency_keys` on every paid request; settle is safe to retry; the indexer is checkpointed (`T-16`) |
| P7 | **Deterministic replay** | Operator, watchtower and facilitator all compute state with the same `QledgerLedger` code from the same inbox; drift = bug or fraud |
| P8 | **Honest by construction** | Every number in the UI comes from Neon/chain with its source link; mocked data carries a visible "demo data" badge; LIMITS.md lists gaps |
| P9 | **Fail closed on payment, fail open on reads** | If verification can't complete, no answer is served; if Neon is down, read pages fall back to the chain proxy |

---

## 5. The stack

### 5.1 Language map
| Part | Language / runtime | Why |
|---|---|---|
| Web app + read API | TypeScript, Next.js 16 App Router, React 19, Node runtime on Vercel | Owner's NiryatIQ shell; server components read Neon directly |
| Services | TypeScript, Hono on `@hono/node-server`, Node 22 on Railway | Same types as the web app; Hono is small and fast; long-running loops need a real host |
| Contracts | Solidity 0.8.x + Foundry | QoreChain PQC precompiles `pqcVerify` / `pqcKeyStatus` on EVM 9800 |
| Database | Postgres 17 on Neon, Drizzle ORM | Serverless, branchable, owner has it |
| Scripts | Node ESM `.mjs` | Same as Workshop 4 reference |

### 5.2 Versions (checked on npm, 2 Dec 2026)
| Package | Version | Used in |
|---|---|---|
| next | 16.4.6 | apps/web |
| react / react-dom | 19.3.1 | apps/web |
| tailwindcss | 4.3.5 | apps/web |
| motion | 14.14.0 | apps/web |
| hono / @hono/node-server | 4.13.23 / 2.1.11 | services/*, packages/seller |
| drizzle-orm / drizzle-kit | 0.45.4 / 0.31.11 | packages/db |
| @neondatabase/serverless | 1.2.2 | packages/db |
| zod | 4.6.7 | packages/core |
| @x402/core / @x402/mcp | 2.33.0 | packages/x402-qorechain, packages/mcp |
| @modelcontextprotocol/sdk | 1.32.2 | packages/mcp |
| @qorechain/sdk · rdk · qoreseal · qoresign · mcp · qorescan · wallet-adapter | 0.14.0 · 0.9.0 · 0.1.0 · 0.2.0 · 0.1.1 · 0.1.0 · 0.6.0 | see §8 |
| @sentry/node / @sentry/nextjs | 11.22.0 | services, web (only if `SENTRY_DSN` set) |
| pino | 10.4.0 | services logging |
| vitest | 5.1.2 | all packages |
| @playwright/test | 1.65.2 | apps/web e2e |
| typescript | **6.0.3** (pinned; 7.0 native compiler is new and untested with drizzle-kit/Next) [DECISION] | all |
| tsx | 4.23.15 | services dev |

---

## 6. Repository layout

Canonical tree is in `CANON.md`. Per-folder detail:

```
apps/web/
  app/(site)/page.tsx            landing (NiryatIQ shell, hero pipeline retargeted)
  app/app/{overview,playground,sellers,ledger,watchtower,proof}/page.tsx
  app/api/v1/**/route.ts         read API (API.md), demo pay, receipt verify
  app/api/chain/[...path]/route.ts  allow-listed REST proxy (chain REST has no CORS)
  components/{site,ui,app}/      site = 21st.dev components kept intact; app = ours
  lib/{db.ts,chain.ts,format.ts}
services/facilitator/src/{index.ts,verify.ts,settle.ts,nonces.ts,state.ts}
services/operator/src/{index.ts,batcher.ts,withdrawals.ts,receipts.ts,drill.ts,reconcile.ts}
services/watchtower/src/{index.ts,sync.ts,replay.ts,challenge.ts,others.ts,health.ts}
services/indexer/src/{index.ts,blocks.ts,decode.ts,cursor.ts}
services/sellers/src/{index.ts,rating.ts,pqready.ts,oracle.ts}
packages/x402-qorechain/src/{index.ts,network.ts,exact/{client,server,facilitator}.ts,batch/{client,server,facilitator}.ts,quote.ts,seal.ts,types.ts}
packages/seller/src/{hono.ts,next.ts,price.ts}
packages/buyer/src/{index.ts,wallet.ts,session.ts,cli.ts,verify-receipt.ts}
packages/mcp/src/{server.ts,tools.ts}
packages/core/src/{env.ts,schemas.ts,qledger.ts,ledger-replay.ts,receipt.ts,encoding.ts,log.ts}
packages/db/src/{schema.ts,client.ts,queries/*.ts}  packages/db/drizzle/*.sql
contracts/src/ReceiptVerifier.sol  contracts/test/ReceiptVerifier.t.sol
scripts/{keys-new,fund-check,fund-distribute,rollup-create,rollup-status,register-kem,deposit,traffic,drill-flip-root,proof-gen}.mjs
receipts/*.json                 one per finalised batch with withdrawals (committed; public data)
```

---

## 7. Diagrams

### 7.1 Deployment topology
```mermaid
flowchart TB
  U[Judge / user browser] -->|HTTPS| V[Vercel: apps/web<br/>Next.js 16, Node runtime]
  AG[Agents · MCP clients] -->|HTTPS x402| SE
  subgraph RW["Railway project: turnstile (owner's personal account)"]
    SE[sellers :8080]
    FA[facilitator :8081]
    OP[operator<br/>no public port · /health]
    WT[watchtower<br/>no public port · /health]
    IX[indexer<br/>no public port · /health]
    MC[mcp :8082<br/>streamable HTTP]
  end
  V -->|pooled TLS| N[(Neon: turnstile/main)]
  SE --> FA
  MC --> SE
  FA & OP & WT & IX --> N
  FA & OP & WT & IX & SE -->|REST / RPC / WS| Q[QoreChain testnet]
  V -->|REST via proxy| Q
  V -->|eth_call| E[EVM 9800 ReceiptVerifier]
```

### 7.2 Where data lives
| Data | Lives in | Authority | Copy |
|---|---|---|---|
| Balances, nonces, transfers | turnstile-1 state (computed from inbox) | **chain inbox + batches** | Neon `T-04..T-09` (cache) |
| Batches, anchors, challenges | QoreChain RDK module | chain | `T-09`, `T-13` |
| Withdrawals | chain (`MsgExecuteWithdrawal`) | chain | `T-10` |
| Receipts | built from chain data | anyone can rebuild | `T-11`, `receipts/*.json` |
| Sealed usage records | inbox (`MsgPostRollupData`, ciphertext) | chain | `T-08` (ciphertext only) |
| Sealed answers | HTTP response body (never stored by us in clear) | buyer | — |
| Quotes | seller-signed, short-lived | seller | `T-03` |
| Vouchers (unredeemed) | seller | seller | `T-06` |
| KEM / PQC public keys | chain registry | chain | `T-17` (cache, TTL 10 min) |
| Private keys | `$TURNSTILE_KEYS_DIR` (local, outside the repo), Railway env (deployed) | — | **never** in Neon, git, logs, inbox |
| Rate limits, idempotency | Neon `T-14`, `T-15` | Neon | — |

### 7.3 Sequence: one paid call, scheme `exact`
```mermaid
sequenceDiagram
  autonumber
  participant B as Buyer (agent)
  participant S as Seller API
  participant F as Facilitator
  participant Q as QoreChain (inbox)
  participant R as KEM/PQC registry
  B->>S: GET /v1/rating/turnstile-1
  S-->>B: 402 + PAYMENT-REQUIRED {accepts:[exact, batch-settlement], quote signed ML-DSA-87}
  B->>R: seller PQC key (cached)
  B->>B: verify quote sig · nonce from quote<br/>signQledgerTx(transfer payTo, price, nonce) [ML-DSA-44]<br/>quote pins payer·nonce·payTo·amount = binding by construction (TRD §10.4)
  B->>S: retry + PAYMENT-SIGNATURE (base64 JSON)
  S->>F: POST /verify {payload, requirements}
  F->>F: sig ok · tx matches quote · nonce == effective next · balance ≥ price (incl. pending) · quote unexpired · not replayed
  F-->>S: {isValid:true}
  S->>F: POST /settle
  F->>Q: MsgPostRollupData(encodeQledgerTx(tx)) — facilitator pays L1 gas
  Q-->>F: included at height h, inbox seq n
  F->>F: replay prefix ≤ n → executed (not no-op)
  F-->>S: {success:true, transaction: L1 hash, network: cosmos:qorechain-diana, extra:{inboxSeq:n}}
  S->>R: buyer KEM key
  S->>S: answer → seal mlkem to buyer, aad = H(quote) ‖ H(tx)
  S-->>B: 200 + PAYMENT-RESPONSE + sealed body
  B->>B: open() with own KEM secret
  S-)Q: (async) sealed usage record to buyer+seller via facilitator post
```

### 7.4 Sequence: `batch-settlement` session
```mermaid
sequenceDiagram
  autonumber
  participant B as Buyer
  participant S as Seller
  participant F as Facilitator
  participant Q as Inbox
  B->>Q: (once) fund session account K_s from main L2 account (transfer, nonce k)
  B->>S: call #1 + voucher v1 = signed transfer K_s→seller, nonce 0, amount 1×p
  S->>S: verify sig, nonce == K_s.nonce, amount ≤ K_s.balance, amount > last
  S-->>B: 200 sealed answer
  B->>S: call #i + voucher vi (same nonce 0, amount i×p)
  Note over S: keep only the latest voucher (T-06)
  S->>F: settle latest voucher when unredeemed ≥ threshold or on close
  F->>Q: post vN → executes once (nonce rule makes older vouchers no-ops)
  Note over S,Q: two different vouchers for the same nonce = equivocation proof → buyer blacklisted (T-05.status)
```

### 7.5 Sequence: batch → anchor → finality → withdrawal → receipt
```mermaid
sequenceDiagram
  participant O as Operator
  participant Q as QoreChain
  participant U as Seller (owner of L2 account)
  loop every ~3 min or 64 entries
    O->>Q: fetchQledgerEntries(next..)
    O->>O: QledgerLedger replay · planQledgerBatch (≤64, skip posts younger than 20 blocks)
    O->>Q: reconcile (chain head batch == local) then submitBatch {stateRoot, withdrawalsRoot, anchor ML-DSA-87}
  end
  U->>Q: (via facilitator) post withdraw tx (kind 2, recipient qor1…)
  O->>Q: batch includes it → withdrawalsRoot
  Note over Q: 3,600 s challenge window
  O->>Q: executeWithdrawal(batch, index, qledgerWithdrawalProof)
  Q-->>U: uqor to qor1 recipient
  O->>O: buildSettlementReceipt → T-11 + receipts/<batch>.json
  O->>Q: replay executeWithdrawal → refused (evidence for R2)
```

### 7.6 Sequence: fraud drill and challenge
```mermaid
sequenceDiagram
  participant O as Operator (drill mode)
  participant Q as QoreChain
  participant W as Watchtower (own key)
  O->>Q: submitBatch with stateRoot[31] ^= 1 (drill flag, anchor on)
  Q-->>W: new block (WS subscription, polling fallback 1 s)
  W->>Q: fetch batch + inbox range
  W->>W: replay → root mismatch → buildQledgerFraudProof → checkQledgerFraud (local) = fraud
  W->>Q: challengeBatch(proof) [target ≤ 2 blocks after submit]
  Q->>Q: re-executes · batch rejected · bond slashed (50% burned)
  W->>W: log detect_ms, challenge_ms → T-12/T-13
  O->>Q: re-bond 1,000 QOR, reconcile, resume
```

### 7.7 Sequence: MCP paid tool call
```mermaid
sequenceDiagram
  participant C as MCP client (agent)
  participant M as Turnstile MCP server
  participant S as Seller API
  C->>M: tools/call rollup_risk_rating {rollupId}
  M->>S: GET /v1/rating/:id
  S-->>M: 402 PAYMENT-REQUIRED
  M-->>C: result isError:true, _meta["x402/payment-required"]
  C->>C: x402 MCP client signs (buyer key)
  C->>M: tools/call + _meta["x402/payment"]
  M->>S: retry with PAYMENT-SIGNATURE
  S-->>M: 200 sealed + PAYMENT-RESPONSE
  M-->>C: content (sealed envelope + opened text if client holds KEM key) + _meta["x402/payment-response"]
```

### 7.8 State machines
State names are exactly the Postgres enums in `DATA-MODEL.md §Enums` (the code uses those strings; wire scheme `batch-settlement` is stored as enum `batch_settlement`).
```mermaid
stateDiagram-v2
  direction LR
  state "Payment (T-04 payment_status)" as P {
    [*] --> verified: /verify V1–V10 pass
    verified --> queued: /settle takes the per-account lock
    queued --> posted: MsgPostRollupData in a block
    posted --> batched: batch replay shows it executed
    posted --> skipped: replay shows a no-op (nonce or balance moved)
    batched --> final: challenge window passed
    final --> refunded: seller refund transfer
    queued --> failed: chain refused the post
    verified --> voided: buyer self-transfer at that nonce
  }
```
```mermaid
stateDiagram-v2
  direction LR
  state "Session (T-05 session_status)" as S {
    [*] --> opening: funding transfer posted
    opening --> open: funding executed
    open --> redeeming: unredeemed ≥ redeemEvery, or close, or TTL
    redeeming --> open: voucher executed, epoch + 1
    open --> closed
    redeeming --> closed
    open --> blocked: equivocation or void detected
  }
  state "Batch (T-09 batch_status)" as BT {
    [*] --> submitted
    submitted --> final: 3,600 s window passed
    submitted --> challenged: challengeBatch landed
    challenged --> reverted: fraud proven
    challenged --> final: challenge failed
  }
  state "Withdrawal (T-10 withdrawal_status)" as WD {
    [*] --> committed: in a batch withdrawalsRoot
    committed --> claimable: batch final
    claimable --> executed: executeWithdrawal ok
  }
```
Chain status strings (`BATCH_STATUSES`) are mapped to these states in `packages/core/src/qledger.ts`; exact chain names are read from RDK types, not assumed.

---

## 8. Modules in depth

### 8.1 `packages/core`
| | |
|---|---|
| Responsibility | Shared types (zod), env loading, qledger helpers, deterministic state replay, receipt verify, logging |
| Key files | `env.ts` (zod-validated env, loads role keys from env vars only, redacts in errors) · `ledger-replay.ts` (wraps `QledgerLedger`: `replay(entries) → {state, results[]}`; used by facilitator, operator, watchtower, indexer) · `qledger.ts` (account-id hex, status mapping, fee math) · `receipt.ts` (`verifySettlementReceipt` + human-readable check list) · `log.ts` (pino, `redact: ["*.mnemonic","*.seed","*.secretKey"]`) |
| Tests | replay determinism against Workshop 4 fixtures; env redaction; receipt tamper (1 byte flip → invalid) |

### 8.2 `packages/x402-qorechain` (the binding) ★ hardest
| | |
|---|---|
| Responsibility | Implements `@x402/core` `SchemeNetworkClient`, `SchemeNetworkServer`, `SchemeNetworkFacilitator` for `exact` and `batch-settlement` on network `cosmos:qorechain-diana`, asset `uqor` |
| PaymentRequirements | `{scheme, network:"cosmos:qorechain-diana", asset:"uqor", amount, payTo:<seller L2 account id hex>, maxTimeoutSeconds:60, extra}`; `extra` keys exactly as TRD §10.3 (`rollupId, chainId, quoteId, requestHash, payer?, nonce?, facilitator, facilitatorFee, sealTo:"registry", seller, quoteSig, expiresAt, session?`). Paste-ready zod: `CONTRACTS.md §2` |
| `exact` payload | `{tx: base64(encodeQledgerTx(signed)), payer, nonce, …}` exactly as TRD §10; the signed quote pins `(payer, nonce, payTo, amount)`, so exactly one tx can satisfy it (binding by construction, TRD §10.4). Checks V1–V10 in TRD §10.4 (V10 = buyer link, D-19) |
| `batch-settlement` payload | `{sessionId, epoch, voucher: base64(signed qledger tx from the session account at the epoch nonce, cumulative amount), cumulative, buyer}` (CONTRACTS §4); seller keeps the latest; **bounded credit** (`creditLimit`, `redeemEvery`, epochs) because qledger has no escrow (TRD §10.6) |
| Seal | `seal.ts`: linked `buyer` qor1 (T-19) → `fetchMlkemPublicKey({rest, address: buyer})` → `seal({chainId, purpose:"turnstile/answer/v1", mode:"mlkem", recipients:[{mlkemPublicKey}], plaintext, aad: sha256(quoteId‖requestHash‖paymentId)})`; sealed-answer overhead 1,688 B for one recipient (TRD §11); usage record sealed to buyer + seller, `purpose:"turnstile/usage/v1"`, must fit the 6 KiB post |
| Quote | `quote.ts`: QoreSign `signMessage({chainId, signer: seller qor1, data: canonicalJson(q), classicalKey, pqKey})` over `{quoteId, requestHash, scheme, network, amount, asset, payTo, maxTimeoutSeconds, expiresAt, rollupId}` (TRD §10.3); client: `verifyMessageWithChain({..., requirePq: true})` |
| Failure handling | every reject returns one `invalidReason` from TRD §10.4 V1–V10 (`unsupported_scheme`, `unsupported_network`, `quote_mismatch`, `quote_expired`, `quote_used`, `invalid_payload`, `invalid_signature`, `payer_mismatch`, `recipient_mismatch`, `amount_mismatch`, `nonce_mismatch`, `insufficient_funds`, `duplicate_payment`, `payer_blocked`, `buyer_unlinked`, `buyer_no_kem_key`) |
| Tests | round-trip with real ML-DSA-44 keys; tamper each field; nonce race (two calls same nonce → second rejected at verify); size test for usage record |

### 8.3 `packages/seller`
`price(route, amount, opts)` middleware for Hono (`hono.ts`) and Next route handlers (`next.ts`). Emits 402 with both schemes, calls the facilitator, seals the response body, sets `PAYMENT-RESPONSE`, writes `T-03/T-04/T-06`, enforces `T-15` idempotency (`Idempotency-Key` header or hash of payload). Config: `FACILITATOR_URL`, seller key env names.

### 8.4 `packages/buyer`
SDK: `createBuyer({l2Seed, mnemonic, facilitatorUrl})` → `buyer.fetch(url, init?)` handles 402 transparently (exact by default; `buyer.session(sellerUrl, {credit})` for batch-settlement), links the account on first use (D-19), opens sealed answers with seal keys from `deriveSealKeys({mnemonic})`, tracks its own nonce (local replay of the inbox). CLI commands exactly as API.md §CLI (`keys`, `deposit`, `register-kem`, `pay`, `session open|call|close`, `void`, `receipt`, `verify`, `withdraw`, `mcp`).

### 8.5 `packages/mcp`
MCP server (streamable HTTP + stdio) using `@x402/mcp`. Paid tools: `rollup_risk_rating`, `pq_readiness`, `chain_oracle`; free tools: `turnstile_balance`, `turnstile_receipt` (API.md §MCP). Chain reads through `@qorechain/mcp`. Returns `_meta["x402/payment-response"]`.

### 8.6 `packages/db`
Drizzle schema for `T-01..T-19` (full definitions in DATA-MODEL), migrations in `drizzle/`, typed queries. Pooled URL for web/serverless, unpooled for migrations and long-running services.

### 8.7 `services/facilitator`
| | |
|---|---|
| Inputs | `POST /verify`, `POST /settle` (x402 facilitator bodies), `GET /supported` |
| State | in-memory replayed L2 state + pending set `{account → next nonce, reserved amount}`, rebuilt from the inbox on boot (from the latest final batch, then tail) |
| Loop | 1 s tail of inbox → update state; release reservations for posts that executed or became no-ops |
| Settle | serialise per buyer account (mutex) → **check against current replayed state first** (a wrong-nonce or underfunded tx would be skipped silently, so it must never be posted) → `postRollupData` with hybrid L1 signature → wait for inclusion (≤ 3 blocks) → replay → `executed` or `noop` → respond. Retry-safe by `(account, nonce, H(tx))` |
| Failure | L1 broadcast error → 502 with `retryable:true`; account sequence mismatch → refresh and retry once; low facilitator balance (< 10 QOR) → `/health` degraded + alert |
| Fee | one signed transfer = 3,783 B → posted-data fee ≈ 0.038 QOR + gas per post (TRD §11); one payment per post. Sellers reimburse the facilitator with a periodic L2 sweep transfer; the facilitator also sponsors buyers' one-time KEM registration [DECISION D-04] |

### 8.8 `services/operator`
| | |
|---|---|
| Loops | **batcher** every 180 s or when ≥64 entries ready: fetch → replay → `planQledgerBatch` → reconcile with chain head → `submitBatch` (anchor required). **withdrawals** every 60 s: for each final batch with withdrawals, `executeWithdrawal` per leaf (idempotent by `(batch, index)`). **receipts**: after each executed withdrawal batch, build + verify + store. **reconcile** at boot and before every submit |
| Drill | `drill.ts`, only when `DRILL=flip-root` and a one-time token file exists: one batch with `stateRoot[31] ^= 1` |
| Failure | submit refused → decode with `decodeRdkTxError`, back off, reconcile; never resubmit a batch the chain already has |
| Health | `/health` → `{lastBatch, lastBatchAgeS, pending, balanceUqor}`; degraded if no batch for 10 min while entries wait |

### 8.9 `services/watchtower`
Independent key and process. Boot: full sync of `turnstile-1` (and every other `qledger-v1` rollup in `T-18`) from the inbox before declaring healthy. Then WS new-block subscription (polling fallback 1 s). On each `MsgSubmitBatch`: replay with `packages/core/ledger-replay`, compare state root and withdrawals root (does **not** use `transitionRootValidator`, known buggy), build + locally check the fraud proof, send `challengeBatch`. Records `detect_ms`, `challenge_ms`, outcome in `T-12/T-13`. `/health` = `{synced, headLag, rollupsWatched, lastCheckAt}`.

### 8.10 `services/indexer`
Tails blocks (RPC) from `T-16` cursor, decodes RDK events (`decodeRdkEvents`), inbox posts, batches, withdrawals, challenges, KEM/PQC registrations for our addresses; upserts into Neon. Re-org safe (testnet has instant finality; still idempotent by tx hash). Backfill command for a range.

### 8.11 `services/sellers`
Three Hono apps on one service behind `@turnstile/seller`: `rating` (reads rollup params, batch cadence, anchor ratio, challenges; **buys** chain data from `oracle` inside the rollup), `pqready` (PQC key registered, KEM key registered, EVM window state, exposure notes for a `qor1`), `oracle` (raw chain data JSON). Each answer sealed; each seller has its own L2 account and L1 key. Prices (API-17..19): rating and pqready 0.05 QOR `exact` or 0.002 QOR per call in a session; oracle 0.001 QOR per call (session only). `exact` is only sensible at ≥ ≈0.05 QOR because one post costs ≈0.04 QOR [DECISION D-03, TRD §11].

### 8.12 `apps/web`
Landing (NiryatIQ shell; 21st.dev components untouched) + `/app/{overview,playground,sellers,ledger,watchtower,proof}` + `/api/v1` read API + chain proxy (allow-list of REST paths, 10 s cache) + `POST /api/v1/demo/pay` (server-side demo buyer with per-IP and daily caps, `T-14`). Playground opens the sealed answer **server-side with the demo buyer's key and says so in the UI**; the browser never holds that ML-KEM secret; real buyers (CLI, SDK, MCP) open locally [DECISION D-16]. Receipt verify runs in the browser (RDK `verifySettlementReceipt`) with a tamper toggle, and optionally via EVM `eth_call` to `ReceiptVerifier`. QoreX buyer uses `@qorechain/wallet-adapter` to sign `MsgDepositToRollup`.

### 8.13 `contracts/ReceiptVerifier.sol`
Calls the `pqcVerify` precompile on the receipt's ML-DSA-87 anchor signature and `pqcKeyStatus` on the operator's key; `verify(bytes receipt) → (bool ok, uint8 failedCheck)`. Foundry tests with real ML-DSA-87 fixtures. Deployed from the operator's EVM address; address listed on the project page.

---

## 9. Data model (summary; full spec in `DATA-MODEL.md`)
| ID | Table | Written by | Key |
|---|---|---|---|
| T-01 | sellers | seed script | seller id |
| T-02 | resources | seed, seller | (seller, route) |
| T-03 | quotes | sellers | quote id |
| T-04 | payments | facilitator, indexer | (account, nonce, tx hash) |
| T-05 | sessions | sellers | session id |
| T-06 | vouchers | sellers | (session, seq) |
| T-07 | redemptions | facilitator | inbox seq |
| T-08 | inbox_posts | indexer | inbox seq |
| T-09 | batches | operator, indexer | batch number |
| T-10 | withdrawals | operator, indexer | (batch, index) |
| T-11 | receipts | operator | batch number |
| T-12 | watch_events | watchtower | id |
| T-13 | challenges | watchtower, indexer | tx hash |
| T-14 | rate_limits | web | (ip, window) |
| T-15 | idempotency_keys | sellers, facilitator | key |
| T-16 | chain_cursor | indexer, watchtower | service |
| T-17 | kem_keys | sellers, indexer | address |
| T-18 | rollups_watched | watchtower | rollup id |

## 10. API (summary; full spec in `API.md`)
Public read API API-01..12 (`/api/v1/*`, CORS on, JSON, cached 5 s) · facilitator API-13..16 (`/supported /verify /settle /health`) · sellers API-17..19 (`/v1/{rating,pqready,oracle}`) · MCP `/mcp` (tools in API.md). Errors: RFC 9457 problem+json with a stable `code`. Rate limits: public reads 120/min/IP; `/demo/pay` 10/hour/IP and `DEMO_DAILY_CAP_UQOR` total.

## 11. Security (summary; full model in `THREAT-MODEL.md`, TH-xx)
| Area | Control |
|---|---|
| Key custody | per-role keys; Railway secrets per service; `.env` git-ignored; logger redaction; CI secret scan |
| Payment forgery / replay | ML-DSA-44 verify; nonce rule; quote pins payer/nonce/payTo/amount; idempotency table |
| Facilitator misbehaviour (USENIX '26 classes: free shopping, asset theft, service denial, gas abuse) | settle-before-serve; buyer's tx is signed so the facilitator can't change amount or payee; per-account mutex; gas paid from a capped facilitator balance |
| Voucher front-run / void (buyer self-transfer at the session nonce) | dedicated session account; per-session `creditLimit` bounds the seller's loss; equivocation proof → account blocked. Residual risk stated (TRD §10.6) |
| Operator fraud | independent watchtower + chain fraud proofs; anchor ML-DSA-87 |
| Answer confidentiality | ML-KEM-1024 to registry key; aad binds to quote + payment; keys never from headers |
| Web abuse | per-IP + daily caps; demo buyer budget; no wallet needed for the judge path |
| Supply chain | lockfile, pinned versions, QoreScan CBOM, `pnpm audit` in CI |

## 12. Performance budgets
| Path | Budget (p95) | Measured |
|---|---|---|
| 402 response (quote) | ≤ 150 ms | ⬜ |
| `exact` call end to end (verify + post + inclusion + seal) | ≤ 6 s (bounded by ~2–3 blocks) | ⬜ |
| `batch-settlement` call (off-chain voucher) | ≤ 300 ms | ⬜ |
| Seal + open (one recipient) | ≤ 20 ms | ⬜ |
| Watchtower detect after batch block | ≤ 2 s; challenge tx ≤ 2 blocks | ⬜ |
| Batch cadence | every ≤ 180 s while entries wait | ⬜ |
| Landing LCP (Vercel, 4G) | ≤ 2.0 s | ⬜ |
| `/api/v1/status` | ≤ 200 ms (Neon pooled) | ⬜ |
| Calls per batch-settlement redemption | ≥ 50 | ⬜ |

## 13. Observability
| Signal | Where |
|---|---|
| Structured logs (pino JSON, request id, role, rollup, inbox seq, tx hash) | Railway logs |
| Errors | Sentry (`SENTRY_DSN`, optional; off if unset) |
| Health | each service `GET /health` → `{ok, version, role, details}`; web `/api/v1/status` aggregates all |
| Metrics (rows in Neon, shown on `/app/overview`) | calls, paid volume, deposits, batches, anchored %, withdrawals, watchtower lag, challenge timings |
| Evidence | `scripts/proof-gen.mjs` → `PROOF.md` (E-xx), CI daily |

## 14. Environment variables per service
| Var | web | facilitator | operator | watchtower | indexer | sellers | mcp |
|---|---|---|---|---|---|---|---|
| `DATABASE_URL` (pooled) | ✓ | | | | | ✓ | |
| `DATABASE_URL_UNPOOLED` | | ✓ | ✓ | ✓ | ✓ | | |
| `QORE_REST` `QORE_RPC` `QORE_CHAIN_ID` `ROLLUP_ID` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `QORE_EVM` | ✓ | | ✓ | | | | |
| `OPERATOR_MNEMONIC` `BATCH_INTERVAL_S` `DRILL` | | | ✓ | | | | |
| `WATCHTOWER_MNEMONIC` `WATCH_OTHER_ROLLUPS` | | | | ✓ | | | |
| `FACILITATOR_MNEMONIC` `FACILITATOR_TOKEN_SECRET` `FACILITATOR_MIN_BALANCE_UQOR` | | ✓ | | | | | |
| `SELLER_<NAME>_MNEMONIC` `SELLER_<NAME>_L2_SEED` `SELLER_<NAME>_FACILITATOR_TOKEN` | | | | | | ✓ | |
| `BUYER_DEMO_MNEMONIC` `BUYER_DEMO_L2_SEED` | ✓ (demo pay, server-only) | | | | | | ✓ |
| `FACILITATOR_URL` | ✓ | | | | | ✓ | ✓ |
| `PUBLIC_API_URL` `NEXT_PUBLIC_SITE_URL` | ✓ | | | | | | ✓ (PUBLIC_API_URL) |
| `DEMO_DAILY_CAP_UQOR` `DEMO_PER_IP_PER_HOUR` | ✓ | | | | | | |
| `SENTRY_DSN` (web: turnstile-web DSN; services: turnstile-services DSN) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `NODE_OPTIONS` (ipv4first) · `PORT` (Railway) | | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
`.env.example` holds names only. `packages/core/env.ts` validates per service and fails fast.

## 15. Deploy and rollback
| Target | How | Rollback |
|---|---|---|
| Neon | project `turnstile` (exists, aws-ap-southeast-1, D-17); `pnpm db:migrate` (drizzle-kit, unpooled URL) on branch `dev`, then `main` | Neon branch restore to timestamp |
| Railway | one service per folder, `railway up` from CI or CLI; health check `/health`; restart policy on failure | Railway "redeploy previous" |
| Vercel | `vercel --prod` from `apps/web` (monorepo root dir `apps/web`) | Vercel instant rollback |
| Contracts | `forge create` from operator EVM key; address to CANON + project page | redeploy, update address |
| Chain state | not rollback-able: rollup and txs are permanent; the operator reconciles from chain on every boot | — |

CI (`.github/workflows/ci.yml`): install → typecheck → lint → vitest → next build → `forge test` → QoreScan CBOM → secret scan. Daily job: `proof-gen` re-checks every E-xx link.

## 16. Not built / limits (mirrored in `LIMITS.md`)
- Testnet only; QOR test tokens; no fiat or stablecoin settlement.
- Based sequencing: no fast pre-confirmations beyond inbox inclusion; L1 finality after 1 h.
- `batch-settlement` voucher can be front-run by the buyer's own self-transfer; loss bounded by the redeem threshold.
- Facilitator is a single instance run by us (anyone can run one: the code is the same).
- Seller and buyer handles are not on-chain identities.
- The watchtower watches other rollups but only challenges ours unless fraud is found.
- No zk proofs; optimistic only.

## 17. References and credits
- QoreChain docs (RDK, qledger-v1, QoreSeal, QoreSign, PQC registry), Workshop 4 lifecycle code (`rollup.mjs`, https://github.com/qorechain/build-before-qday), `create-qorechain-rollup`.
- x402 Foundation spec v2 (Apache-2.0): `exact`, `batch-settlement`, MCP transport; `@x402/core`, `@x402/mcp`.
- USENIX Security '26 "When HTTP 402 Meets the Blockchain" (facilitator attack classes); A402 (arXiv 2603.01179); IETF draft-hopley-x402-pqc-credential-binding-01.
- UI: NiryatIQ shell (owner's prior project), 21st.dev / Magic UI components (MIT).
- Related work, credited in README: PQ-402, Tollgate, LAZARUS 402 demo, MCPay, Cloudflare pay-per-crawl.
