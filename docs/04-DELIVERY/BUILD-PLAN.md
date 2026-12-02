---
doc: build-plan
purpose: The ordered build, with time boxes, acceptance checks and evidence. The live checklist for every build session.
status: active
owner: Abhishek
last_updated: 2026-12-02
reads_with: [03-SYSTEM/SYSTEM-ARCHITECTURE.md, 03-SYSTEM/CANON.md, 04-DELIVERY/DECISIONS.md]
clock: "Wed 2 Dec 2026 · plan written 16:45 IST · submit target 23:00 IST · hard deadline Thu 3 Dec 05:29 IST (2 Dec 23:59 UTC)"
---
# Turnstile: Build Plan

> Read only the **current phase**. A box is ticked only after its acceptance check **ran green**, with the evidence written next to it.

## 0. Rules for every session

### 0.1 Token rules
- Find, then read slices: `graft map` → `graft ask` / `rg -n` → Read with offset/limit. Never Read a whole file > 300 lines without reason.
- Library facts from installed types (`node_modules/**/index.d.ts`) or Context7, not memory. No web search during build unless a sub-phase says so.
- Batch independent tool calls; one Bash with `&&` beats many. Test output: `pnpm vitest run --reporter=dot`.
- One phase per session; at phase end tick this file, update `CURRENT-STATE.md`, `05-SESSIONS/SESSION-LOG.md`, `state.json`, then `/compact`.
- No paid LLM calls in code or tests. Chain spends only on testnet from Turnstile role keys; balance check before any spend > 100 QOR, logged in `docs/evidence/funds.md`.

### 0.2 The loop (every sub-phase)
| Step | Do |
|---|---|
| 1 PLAN | State goal, files, acceptance check (from this file). List assumptions; 🧪 items are spiked first |
| 2 VERIFY | Check installed SDK types or prove the chain behaviour with a throwaway call. Never rely on memory |
| 3 BUILD | Smallest correct change. Names from CANON. No feature beyond the spec |
| 4 TEST | Unit tests with real ML-DSA / ML-KEM keys; tamper tests for anything signed or sealed; full suite, no regressions; chain steps run on `qorechain-diana` with tx hashes recorded |
| 5 SEE | UI changes: `node tools/shoot.mjs docs/screens/<phase> <routes> light` and dark; look at them |
| 6 HARDEN | Switch roles: you are a malicious buyer, seller, facilitator, operator. What can you replay, forge, front-run, grief? New path → `THREAT-MODEL.md` row + test, back to 3 |
| 7 RECORD | Tick here with evidence (E-xx); `DECISIONS`, `CURRENT-STATE`, `OPEN-QUESTIONS`; chain actions → `docs/evidence/` and `PROOF.md` via `scripts/proof-gen.mjs` |
| 8 COMMIT | Feature-sized commit, Co-Authored-By trailer; push to `main` (repo is public from P0.2) |

### 0.3 STOP and ask the owner when
- anything needs the owner's wallet (funding), sign-in (faucet, Vercel/Railway/Neon dashboards), the project page, or a public post;
- a 🧪 spike contradicts the architecture — propose the fallback first;
- a test can't pass without weakening a security property;
- the clock passes a cut line below and the phase isn't done.

### 0.4 Never
- print, log, commit or post a mnemonic, seed or private key; never read key files into chat;
- mark something done because it compiles;
- copy code from other teams' repos (learn from public docs, credit in README);
- use `transitionRootValidator` (known buggy) — compare roots with our own replay.

---

## 1. Difficulty ranking and build order
| Rank | Part | ★ | Why hard | Phase |
|---|---|---|---|---|
| 1 | x402 binding: `exact` + facilitator nonce/pending logic | ★★★★★ | new scheme on a new network; strict nonce rule; settle-before-serve latency | P1 |
| 2 | `batch-settlement` vouchers + equivocation | ★★★★★ | same-nonce cumulative vouchers; front-run residual; redeem policy | P4 |
| 3 | Operator batcher + withdrawals + receipts as a service | ★★★★ | reconcile with chain, ≤64 inbox entries per batch, posts < 20 blocks old may be skipped, 1 h window | P2 |
| 4 | Watchtower: pre-synced, WS, wins its own drill | ★★★★ | race timing; must not share code paths with the operator's bug | P3 |
| 5 | Web app (landing retarget + 6 pages + judge path) | ★★★★ | volume of UI work; premium bar | P6 |
| 6 | Sealed answers + sealed usage records (≤ 6 KiB) | ★★★ | sizes, aad binding, registry lookups | P1/P2 |
| 7 | MCP paid tools (x402 MCP transport) | ★★★ | new transport | P4 |
| 8 | Indexer + Neon + read API | ★★★ | breadth, not depth | P5 |
| 9 | Solidity ReceiptVerifier | ★★★ | precompile ABI | P7 |
| 10 | QoreX deposit, SIWQ, IBC, smart-account top-ups | ★★ | wallet UX, optional | P7 |

**Order:** chain first (the 1 h challenge window gates the first withdrawal), then the hardest code, UI in parallel once API shapes exist.

### 1.1 Lanes (how the overlapping windows below are possible)
The timeline overlaps on purpose: work runs in **three lanes**, each its own Claude Code session in `~/turnstile`, touching disjoint folders.
| Lane | Owns | Phases |
|---|---|---|
| A · Protocol | `packages/{core,x402-qorechain,seller,buyer,mcp}`, `services/{facilitator,sellers}` | P0.3 → P1 → P4 |
| B · Chain ops | `services/{operator,watchtower,indexer}`, `packages/db`, `scripts/` | P0.2 → P2 → P3 → P5.1 |
| C · Web | `apps/web` (reads fixtures shaped like API.md until P5.2 lands) | P6 → P5.2 → P7 |
Shared files (`CANON`, `packages/core/src/types.ts`, `DATA-MODEL`) change only in lane A or B, committed first, then the others pull. P8 is all lanes together.

## 2. Timeline (IST, Wed 2 Dec → Thu 3 Dec)
| Phase | Window | ★ | Done when |
|---|---|---|---|
| P0 Chain + foundation | 16:45–18:00 | ★★★ | rollup live, bonded, first anchored batch; repo public; Neon + Railway skeleton up |
| P1 x402 `exact` end to end | 17:30–19:30 | ★★★★★ | a buyer pays a seller with x402 headers; sealed answer opens; tx in inbox |
| P2 Operator service | 18:00–19:30 | ★★★★ | batches every ≤3 min on Railway; first withdrawal ≥ 1 h after first batch; receipt verifies |
| P3 Watchtower + drill | 19:00–20:15 | ★★★★ | watchtower synced on Railway; drill batch challenged **by our key** |
| P4 Sessions + MCP | 19:30–21:00 | ★★★★★ | ≥50 calls redeemed in one post; MCP client pays a tool |
| P5 Indexer + API | 18:30–20:00 (parallel) | ★★★ | Neon filled from chain; `/api/v1/*` live |
| P6 Web app | 19:00–22:00 (parallel) | ★★★★ | landing + 6 pages on Vercel, light + dark, judge path ≤ 60 s |
| P7 Extra badges | 21:00–22:15 | ★★★ | Solidity verify, QoreX deposit; SIWQ/IBC only if ahead |
| P8 Evidence, docs, video, submit | 22:00–23:00 | ★★ | every hard check in §6 ticked; submitted |
| Buffer | 23:00–05:29 | | fixes, "Check again", re-record if needed |

### Cut lines
| When | If not done | Then |
|---|---|---|
| 18:15 | no anchored batch | tell the owner; everything else waits on it |
| 20:00 | `exact` not green end to end | stop P4; all hands on P1; UI uses recorded fixtures with a "demo data" badge |
| 21:00 | P4 `batch-settlement` not green | ship `exact` only; document sessions as designed-not-shipped in LIMITS; drop IBC, SIWQ, AMM, smart accounts |
| 22:00 | feature freeze | only fixes, docs, video. Drop Solidity verifier if not deployed. Web app minimum: landing, Playground, Ledger, Proof |
| 21:30 | **last batch that carries withdrawals** | withdrawals only execute after the 3,600 s window, so any withdrawal posted after 21:30 can't be executed before the 23:00 target (latest possible: 04:00 for the 05:29 hard deadline). Script `scripts/traffic.mjs` posts ≥10 withdrawals from ≥3 non-operator accounts before 21:30 |
| 23:00 | submit | whatever is green; LIMITS.md honest |
| after submit | keep services alive | judging runs after the deadline: Railway services, Vercel site and Neon must stay up; operator keeps batching (low rate) and the watchtower keeps watching; check Railway credit (D-07 budget $5) daily |

---

## 3. Phases

### P0 — Chain + foundation (★★★, 16:45–18:00)

**P0.1 Rollup live (critical path)** · depends on: owner's 13,370 QOR to operator · **status: ✅ mostly done 16:56 IST** (owner sent 14,000; created, bonded, roles funded, buyers deposited 5 QOR each, 2 L2 txs, batch 0 submitted with a withdrawals root; no layer stake needed). Remaining: step 4 (KEM registration) and seller deposits → moved into P1.1. Batch 0 final at ≈17:56 IST → first withdrawal (E-11) any time after
- Goal: `turnstile-1` exists, submitter bonded, KEM keys registered, buyers deposited, first L2 transfers posted, first anchored batch submitted — so the 3,600 s window starts ticking.
- Files: `scripts/rollup-create.mjs`, `scripts/register-kem.mjs`, `scripts/deposit.mjs`, `scripts/rollup-status.mjs`, `scripts/fund-distribute.mjs` (exists).
- Steps:
  1. `node scripts/fund-check.mjs` → operator ≥ 13,370 QOR; log to `docs/evidence/funds.md`.
  2. `node scripts/fund-distribute.mjs` (dry) → `--send` (one tx).
  3. `rollup-create`: `createRollup({rollupId:"turnstile-1", profile:"nft", vmType:"native", stakeAmount:min, executionVm:"qledger-v1", sequencing:"based"})` → `bondRollupSubmitter(1,000)` (+ layer stake if required by the multilayer module 🧪).
  4. `register-kem` for every role (`MsgRegisterKEMKey`, ML-KEM-1024 from each mnemonic via `deriveSealKeys`).
  5. `deposit`: buyer-a 10 QOR, buyer-b 10 QOR (`depositToRollup`), seller accounts 1 QOR each (min deposit) so they exist.
  6. Post 3 signed transfers (buyer-a → each seller), then `submitBatch` with `anchor:"require"`.
- Acceptance: `rollup-status` shows status active, bond 1,000, ≥1 batch with an anchor; every tx hash recorded.
- Evidence: E-01 create, E-02 bond, E-03 KEM registrations, E-04 deposits, E-05 first transfers, E-06 first anchored batch.

**P0.2 Monorepo + Neon + Railway skeleton** · depends on: nothing (run during P0.1 waits)
- Goal: public repo with workspace, CI, empty services that deploy and answer `/health`; migrations applied to the **existing** Neon project `turnstile` (D-17).
- Files: `pnpm-workspace.yaml`, `tsconfig.base.json`, `packages/{core,db}`, `services/*/src/index.ts` (health only), `.github/workflows/ci.yml`, `.env.example`, `LICENSE` (Apache-2.0), `README.md` stub, `llms.txt`, `AGENTS.md`.
- Steps: `gh repo create Abhishek222983101/turnstile --public`; Neon already exists (D-17, URLs in `.env`): create branch `dev`, `pnpm db:migrate` (T-01..T-18 from DATA-MODEL); `railway init` project `turnstile`, one service per folder, env vars per SYSTEM-ARCHITECTURE §14; owner installs the QoreChain Build GitHub App.
- Acceptance: `pnpm typecheck && pnpm vitest run` green; CI green on GitHub; `psql $DATABASE_URL -c '\dt'` lists 18 tables; every Railway service `/health` → 200.
- Evidence: E-07 repo URL + first CI run, E-08 Railway health URLs.

**P0.3 Core replay** · depends on P0.1 data
- Goal: `packages/core/ledger-replay.ts` reproduces the chain's state root for every batch so far.
- Acceptance: unit test replays turnstile-1 inbox 0..n and matches every submitted state root; tamper test (flip one byte of a post) → mismatch.

### P1 — x402 `exact` end to end (★★★★★, 17:30–19:30)

**P1.1 Spikes 🧪** (15 min, before any binding code)
- `@x402/core` accepts network `cosmos:qorechain-diana` and a custom scheme registration → if not, register under the generic namespace and record in DECISIONS.
- Seal size: usage record (2 recipients) ≤ 6 KiB post.
- Facilitator post → inclusion latency (10 samples).
- 🧪 Does the rollup accept an inbox post that is **not** a qledger tx (needed for the on-chain sealed usage record, R5)? Test one post and run `planQledgerBatch` over it. **If yes:** post sealed records to the inbox (they replay as no-ops). **If no:** keep the sealed record in Neon (T-11) and put its sha256 into the operator-signed settlement receipt of the next batch; record the choice in DECISIONS and LIMITS.
- Register KEM keys (`registerKemKey`) for every role + deposit 1 QOR per seller (left over from P0.1).
- Acceptance: three numbers/answers in `OPEN-QUESTIONS.md` resolved with [OBSERVED].

**P1.2 Quote + requirements** — `packages/x402-qorechain/src/{quote,network,types}.ts`
- Acceptance: QoreSign ML-DSA-87 quote signs/verifies against the on-chain key of `seller-rating`; tamper any field → invalid (test).

**P1.3 `exact` client + server + facilitator** — `exact/*.ts`, `services/facilitator/src/*`
- Acceptance: vitest: valid payment verifies; wrong nonce, low balance, expired quote, bad binding, replay → each rejected with its reason; two concurrent payments from one buyer serialise correctly.

**P1.4 Seller middleware + sealed answer** — `packages/seller`, `services/sellers` (rating, pqready, oracle)
- Prices per API-17..19 (0.05 QOR `exact`; 0.001–0.002 QOR session). Facilitator checks replayed state before every post (wrong-nonce txs are skipped silently — TRD §11).
- Acceptance: `curl` unpaid → 402 with `PAYMENT-REQUIRED`; `turnstile pay <url>` → 200, `PAYMENT-RESPONSE` with inbox seq + L1 hash; body opens only with buyer's KEM secret (other key → fail test).
- Evidence: E-09 first x402 paid call (L1 post hash), E-10 sealed usage record tx.

**P1.5 Deploy facilitator + sellers on Railway**
- Acceptance: paid call from the laptop against the Railway URLs; 20 paid calls by `scripts/traffic.mjs` in < 3 min.

### P2 — Operator service (★★★★, 18:00–19:30)
**P2.1 Batcher loop** — `services/operator/src/{batcher,reconcile}.ts`
- Acceptance: on Railway, batches every ≤180 s while entries wait; restart mid-run → reconciles, no duplicate/refused submits; 100% anchored.
**P2.2 Withdrawals** — `withdrawals.ts`, buyer CLI `withdraw`
- Acceptance: first withdrawal (seller-rating) executes after its batch is final (≥ 1 h after P0.1 batch); replay of the same proof refused. Evidence E-11 withdrawal, E-12 refused replay.
**P2.3 Receipts** — `receipts.ts`, `receipts/*.json`, CLI `receipt verify`
- Acceptance: receipt verifies (6 checks); 1-byte tamper → NOT VALID. Evidence E-13.

### P3 — Watchtower + drill (★★★★, 19:00–20:15)
**P3.1 Sync + replay** — `services/watchtower/src/{sync,replay,health}.ts`
- Acceptance: `/health` synced, head lag ≤ 2 blocks; matches every past batch root.
**P3.2 Challenge path** — `challenge.ts`; local test with a forged batch → `checkQledgerFraud` = fraud.
**P3.3 Drill (one only; second needs owner OK)** — operator `DRILL=flip-root`
- Acceptance: our watchtower's `challengeBatch` lands first; batch rejected; operator re-bonds 1,000 and resumes (challenge burns 50% of the slashed bond). Evidence E-14 drill batch, E-15 challenge tx, E-16 re-bond; detect/challenge ms in `docs/evidence/drill.md`.
**P3.4 Other rollups** — `others.ts` watches every `qledger-v1` rollup (read only, detection log). Evidence E-17.

### P4 — `batch-settlement` + MCP (★★★★★, 19:30–21:00)
**P4.1 Session account + vouchers** — `batch/*.ts`, `packages/buyer/src/session.ts`
- Design: bounded-credit vouchers on a session account (D-03, TRD §10.6): seller `creditLimit`, `redeemEvery`, epochs.
- Acceptance: 50 calls → 1 redemption post executes the final cumulative amount; older voucher posted afterwards = no-op; equivocation (two vouchers same nonce, different amounts) detected and session blacklisted (test). Evidence E-18.
**P4.2 MCP server** — `packages/mcp`; deploy on Railway
- Acceptance: an MCP client (Claude Code via `.mcp.json` or the `@x402/mcp` client script) pays `rate_rollup` and gets the answer. Evidence E-19.

### P5 — Indexer + read API (★★★, 18:30–20:00, parallel)
**P5.1 Indexer** — `services/indexer`; Acceptance: backfill from rollup creation fills T-08/T-09/T-10/T-13; counts equal chain REST counts.
**P5.2 Read API** — `apps/web/app/api/v1/**` (API-01..12); Acceptance: every route returns schema-valid JSON (zod test); `/demo/pay` rate limit enforced (11th call/hour → 429).

### P6 — Web app (★★★★, 19:00–22:00, parallel)
Read `DESIGN-SYSTEM.md §0–§1` first. NiryatIQ shell copied; 21st.dev components untouched.
| Sub | Screen | Acceptance |
|---|---|---|
| P6.1 | Landing (hero pipeline retargeted, how it works, judge path, live numbers, FAQ) | Lighthouse perf ≥ 90, LCP ≤ 2 s; light + dark screenshots |
| P6.2 | `/app/overview` live numbers | values equal `/api/v1/status` |
| P6.3 | `/app/playground` judge path: pick API → 402 → pay (demo, API-12) → sealed → opened **server-side with the demo key, labelled in the UI (D-16)** → inbox link | private window, no wallet, ≤ 60 s, ends on a QoreScan/REST link |
| P6.4 | `/app/ledger` batches → receipt verify with tamper toggle | tamper shows NOT VALID and which check failed |
| P6.5 | `/app/watchtower`, `/app/sellers`, `/app/proof` (juror table: feature → code line → tx) | every link opens |
| P6.6 | Deploy Vercel prod | `curl -I` 200; Playwright smoke green |

### P7 — Extra verified badges (★★★, 21:00–22:15, cut-able in this order last → first)
| Sub | Feature | Acceptance / evidence |
|---|---|---|
| P7.1 | Solidity `ReceiptVerifier` (pqcVerify + pqcKeyStatus) | `forge test` green; deployed; `eth_call` verifies a real receipt — E-20 |
| P7.2 | QoreX browser deposit (`wallet-adapter`, `MsgDepositToRollup`) | deposit tx from a listed address — E-21 |
| P7.3 | SIWQ seller login | session issued from a QoreX signature — E-22 |
| P7.4 | IBC cash-out to Osmosis | IBC transfer tx — E-23 |

### P8 — Evidence, docs, video, submit (★★, 22:00–23:00)
| Sub | Task | Acceptance |
|---|---|---|
| P8.1 | `scripts/proof-gen.mjs` → `PROOF.md` | every E-xx resolves (script exits 0) |
| P8.2 | README (60-second box, diagram, requirements table with tx links, kits, run, credits), LIMITS, THREAT_MODEL, AI_USAGE, SECURITY | `node tools/check-docs.mjs` green; no dead links |
| P8.3 | QoreScan CBOM `cbom.json` + CI step | CI green |
| P8.4 | Cover image 1920×1080; video ≤ 3 min (owner records) | files linked |
| P8.5 | Project page: repo, video, live URL, image, **all 8 addresses + contract**, kits/features ticked; **Check again** | screenshot of Verified list in `docs/evidence/` |

---

## 4. Acceptance checklist
Status: **Not run** · **Passed** · **Failed**. Only mark Passed after actually running it; write the date/time and evidence.

| ID | Check | Status | Evidence |
|---|---|---|---|
| A01 | Operator funded, roles distributed in one tx | **Passed** 16:55 | E7F4CAEE… (14,000 in) · EA6CDA3D… (170 split) |
| A02 | `turnstile-1` created, bonded | **Passed** 16:53 | E-01 10E614CF…, E-02 3EE6A461… |
| A03 | KEM keys registered for all roles | Not run | E-03 |
| A04 | First anchored batch | **Passed** 16:56 (submitted; anchor via RDK `anchor:"auto"` with the creator's hybrid key — confirm anchor view in P2.1) | E-06 1B46582C… |
| A05 | Repo public, CI green, LICENSE present | Not run | E-07 |
| A06 | 18 tables in Neon; all Railway `/health` 200 | Not run | E-08 |
| A07 | Replay matches every chain state root | Not run | |
| A08 | x402 paid call (`exact`) with sealed answer | Not run | E-09 |
| A09 | Sealed usage record on chain | Not run | E-10 |
| A10 | Payment tamper tests (6 cases) pass | Not run | |
| A11 | Batches ≤ 180 s apart, 100% anchored | Not run | |
| A12 | Withdrawal executed; replay refused | Not run | E-11, E-12 |
| A13 | Receipt verifies; tamper → NOT VALID | Not run | E-13 |
| A14 | Watchtower synced; wins the drill challenge | Not run | E-14..E-16 |
| A15 | 50 calls redeemed in one post; equivocation caught | Not run | E-18 |
| A16 | MCP client pays a tool | Not run | E-19 |
| A17 | Judge path ≤ 60 s in a private window, no wallet | Not run | |
| A18 | ≥ 300 paid calls, ≥ 30 anchored batches, ≥ 10 withdrawals from ≥ 3 non-operator accounts | Not run | PROOF.md |
| A19 | Solidity verify on a real receipt | Not run | E-20 |
| A20 | PROOF.md regenerated, every link opens | Not run | |

## 5. Targets for the submission (shown live on `/app/overview`)
≥ 300 paid calls (mostly session vouchers; `exact` costs ≈0.04 QOR per post, facilitator budget 60 QOR + faucet) · ≥ 30 anchored batches (100% anchored) · ≥ 10 withdrawals from ≥ 3 non-operator accounts · 1 challenge won by our watchtower · ≥ 2 sellers paid by ≥ 2 buyers · 1 seller paying another seller inside the rollup (rating → oracle).

## 6. Submission and deliverables
| Deliverable | Owner | Status |
|---|---|---|
| Public repo `github.com/Abhishek222983101/turnstile`, commits after 4 Nov only | agent | ⬜ |
| LICENSE (Apache-2.0) | agent | ⬜ |
| README with credits for every kit, template, workshop code and inspiration | agent | ⬜ |
| PROOF.md, LIMITS.md, THREAT_MODEL.md, AI_USAGE.md, SECURITY.md, `cbom.json`, CI | agent | ⬜ |
| `llms.txt` + `AGENTS.md` for reviewer agents | agent | ⬜ |
| Live URL (Vercel) + services (Railway) | agent | ⬜ |
| Cover image 16:9 ≥ 1200×675 | agent + owner | ⬜ |
| Video ≤ 3 min, 1080p, captions, no secrets on screen | owner | ⬜ |
| Project page: all addresses (8 qor1 + contract 0x), kits/features ticked honestly, AI-Native + `AI_USAGE.md`, Quantum Campus, Regional = India | owner / teammate | ⬜ |
| QoreChain Build GitHub App installed on the repo | owner | ⬜ |
| "Check again" + Verified screenshot | owner | ⬜ |
