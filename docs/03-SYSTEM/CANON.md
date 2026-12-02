---
doc: canon
purpose: The single list of names every doc and every file uses. If a name is not here, add it here first.
status: active
last_updated: 2026-12-02
---
# Canon: names, IDs and boundaries

## Identifiers
| Prefix | Meaning | Lives in |
|---|---|---|
| `PR-xx` | product requirement (track brief / rubric / our own) | PRD §Requirements, traced in COVERAGE |
| `F-xx` | user-visible feature | PRD |
| `US-xx` / `AC-xx` | user story / acceptance criterion (Given/When/Then) | PRD |
| `FL-xx` | flow (journey) | APP-FLOW |
| `S-xx` | screen | APP-FLOW, DESIGN-SYSTEM |
| `API-xx` | endpoint | API |
| `T-xx` | table | DATA-MODEL |
| `TH-xx` | threat | THREAT-MODEL |
| `D-xx` | decision | DECISIONS |
| `P<n>.<m>` | build sub-phase | BUILD-PLAN |
| `E-xx` | evidence item (tx hash, link, screenshot) | PROOF.md (repo root, generated) |
| `Q-xx` | open question | OPEN-QUESTIONS |

## Chain facts (verified 2 Dec 2026, testnet `qorechain-diana`, EVM chain id 9800)
REST `https://api-testnet.qore.host` · RPC `https://rpc-testnet.qore.host` · EVM `https://evm-testnet.qore.host` · block ≈1.46 s · rollup min stake 10,000 QOR (1% burned) · submitter bond 1,000 · challenge window 3,600 s · layer stake 1,000 · posted data fee 10 uqor/byte (min 1 KiB billed) · qledger user post ≤ 6 KiB · retention 648,000 blocks · ≤10 batches/block.
Rollup id: **`turnstile-1`** · profile `nft` · vm `native` · execution `qledger-v1` · sequencing `based` · gas price `0.15uqor`.

## Roles (keys: `~/.config/turnstile/<role>.json`, 0600)
| Role | qor1 address | Rollup account |
|---|---|---|
| operator | qor14hk7glhlegyyhl3lszwyp82jyuvl8a7aszy49p | — |
| watchtower | qor19zm77w2lndkdy0lupj7uvyz466vqngz828ksdy | — |
| facilitator | qor13wv2fh68ka9f2vdf6v8npcjuxjg56zjh2s6fle | — |
| seller-rating | qor1auezlu066x7eqqa6zdnjhpylfxlsvxlp05yamh | 59e944210d3dcd56… |
| seller-pqready | qor10wsezgsq25ne6nfnuch6cdg4dp2qr3u70u3e9q | 096b7c381c134371… |
| seller-oracle | qor16r7edx9a2kfaptt0lx99uxlfdpkg3qacpt3x9w | ed9364ec15e9f83b… |
| buyer-a | qor1q8dh6c536cas2zcfhg3pwz27fv4yqq5aqfn0gp | 65ec84567fa389ca… |
| buyer-b | qor1cd64j2uc6f7jtjf3kdgq93rydrtrd54n0t7nln | 6e1de0e4ab34a861… |

## Repository layout (pnpm workspace)
```
turnstile/
  apps/web/                 Next.js 16 (NiryatIQ shell): landing, app pages, read API (/api/v1/*), chain proxy
  services/facilitator/     Hono: x402 facilitator  (/supported, /verify, /settle)
  services/operator/        batcher + withdrawal executor + receipt builder (loops, no public HTTP except /health)
  services/watchtower/      independent replay + challenger (own key), watches turnstile-1 and other rollups
  services/indexer/         chain → Neon (inbox posts, batches, withdrawals, challenges, KEM/PQC registry)
  services/sellers/         Hono: three paid APIs (rating, pqready, oracle) behind the seller middleware
  packages/x402-qorechain/  the x402 binding: scheme clients/servers/facilitator for exact + batch-settlement on cosmos:qorechain-diana
  packages/seller/          drop-in middleware: protect any route with a price (Hono + Next adapters)
  packages/buyer/           buyer SDK + CLI (`turnstile pay|session|receipt|verify`)
  packages/mcp/             MCP server exposing paid tools (x402 MCP transport)
  packages/core/            shared: types (zod), encoding, qledger helpers, receipt verify, env loader
  packages/db/              Drizzle schema + migrations + queries (Neon)
  contracts/                Solidity ReceiptVerifier (pqcVerify / pqcKeyStatus precompiles) + Foundry tests
  scripts/                  keys-new, fund-check, fund-distribute, rollup-*, proof-gen, drill-*
  docs/                     the notebook (this folder)
  llms.txt  AGENTS.md  README.md  PROOF.md  LIMITS.md  THREAT_MODEL.md  SECURITY.md  AI_USAGE.md  LICENSE
```

## Hosting
Vercel: `apps/web` · Railway (owner's personal account, project `turnstile`): facilitator, operator, watchtower, indexer, sellers · Neon: project `turnstile`, db `turnstile`, branches `main` + `dev`.

## Database tables (Neon Postgres, Drizzle; full detail in DATA-MODEL)
`T-01 sellers` · `T-02 resources` (priced routes) · `T-03 quotes` · `T-04 payments` (exact) · `T-05 sessions` (batch-settlement) · `T-06 vouchers` · `T-07 redemptions` · `T-08 inbox_posts` · `T-09 batches` · `T-10 withdrawals` · `T-11 receipts` · `T-12 watch_events` (watchtower) · `T-13 challenges` · `T-14 rate_limits` · `T-15 idempotency_keys` · `T-16 chain_cursor` (indexer checkpoints) · `T-17 kem_keys` (registry cache) · `T-18 rollups_watched` · `T-19 buyer_links` (D-19).

## Public API (apps/web `/api/v1`, read-only, JSON, CORS on)
`GET /status` · `GET /rollup` · `GET /batches` · `GET /batches/:n` · `GET /payments?account=` · `GET /sessions/:id` · `GET /receipts/:id` · `GET /receipts?seller=` · `POST /receipts/verify` · `GET /sellers` · `GET /watchtower/events` · `GET /proof` (E-xx list) · `POST /demo/pay` (rate-limited public demo).
Facilitator (x402 standard): `GET /supported` · `POST /verify` · `POST /settle` · `GET /health`.
Sellers: `GET /v1/rating/:rollupId` · `GET /v1/pqready/:address` · `GET /v1/oracle/:query` (each answers 402 first) · `POST /v1/session` · `POST /v1/session/:id/close` (batch-settlement). Sellers call the facilitator with a bearer token.
Sessions (P4.1): `POST /v1/session/:slug` · `POST /v1/session/:slug/:id/close` · `GET /v1/session/:slug/:id`; web: `POST /api/v1/demo/session` (API-20..24 in API.md).
Numbering: API-01…API-19 as assigned in API.md (API.md is the source of truth for IDs).

## Env var names (values only in `.env` / Railway / Vercel; never committed)
Source of truth: repo-root `.env.example` (names + comments); per-service matrix: SYSTEM-ARCHITECTURE §14.
`DATABASE_URL` `DATABASE_URL_UNPOOLED` `QORE_REST` `QORE_RPC` `QORE_EVM` `QORE_CHAIN_ID` `ROLLUP_ID` `NODE_OPTIONS` `SENTRY_DSN` `PORT` · operator: `OPERATOR_MNEMONIC` `BATCH_INTERVAL_S` `DRILL` · watchtower: `WATCHTOWER_MNEMONIC` `WATCH_OTHER_ROLLUPS` · facilitator: `FACILITATOR_MNEMONIC` `FACILITATOR_TOKEN_SECRET` `FACILITATOR_MIN_BALANCE_UQOR` · sellers: `SELLER_<NAME>_MNEMONIC` `SELLER_<NAME>_L2_SEED` `SELLER_<NAME>_FACILITATOR_TOKEN` (NAME = RATING | PQREADY | ORACLE) `FACILITATOR_URL` · demo buyer: `BUYER_DEMO_MNEMONIC` `BUYER_DEMO_L2_SEED` `DEMO_DAILY_CAP_UQOR` `DEMO_PER_IP_PER_HOUR` · web: `PUBLIC_API_URL` `NEXT_PUBLIC_SITE_URL`.

## Doc set (who reads what)
Humans first: `README.md` → `docs/OVERVIEW.md`. Agents first: `llms.txt` → `AGENTS.md` → `docs/00-START-HERE.md`.
`01-BUSINESS/DEEP-CONTEXT` (rules, track, rubric, field) · `01-BUSINESS/COVERAGE` (requirement → feature → proof) · `02-PRODUCT/PRD` · `02-PRODUCT/APP-FLOW` · `03-SYSTEM/SYSTEM-ARCHITECTURE` · `03-SYSTEM/TRD` (incl. x402 QoreChain binding spec) · `03-SYSTEM/DATA-MODEL` · `03-SYSTEM/API` · `03-SYSTEM/DESIGN-SYSTEM` · `03-SYSTEM/THREAT-MODEL` · `03-SYSTEM/CANON` (this) · `04-DELIVERY/BUILD-PLAN` · `DECISIONS` · `OPEN-QUESTIONS` · `CURRENT-STATE` · `SCENARIOS` · `06-HANDOFF/SUBMISSION` · `JUDGE-QA` · `CLAIMS`.
