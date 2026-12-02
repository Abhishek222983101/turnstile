---
doc: doc-audit
purpose: Contradictions found across the doc set before building (six-docs rule), and where each gap was filled. Re-run the audit after any big doc change.
status: active
last_updated: 2026-12-02
---
# Doc audit, 2 Dec 2026 (≈17:20 IST)

Method: `rg` cross-checks of every ID family (T, API, D, E, PR, F, Q, TH), env var names, prices, scheme names, status names and numbers across all docs; SDK names checked against installed `@qorechain/rdk@0.9.0`, `@qorechain/qoreseal@0.1.0`, `@qorechain/qoresign@0.2.0`, `@x402/core@2.33.0` types. Landing docs (LANDING-SPEC, DESIGN-SYSTEM, APP-FLOW landing rows) were audited separately.

## A. Contradictions → fix
| # | Contradiction | Fix (file → section) |
|---|---|---|
| C1 | MCP tool `rate_rollup` (BUILD-PLAN P4.2, ARCH §7.7 + §8.5, PRD F-13/AC-12) vs `rollup_risk_rating` (API.md) | API.md wins; renamed everywhere |
| C2 | MCP free tools `rollup_status`, `verify_receipt` (ARCH §8.5) vs `turnstile_balance`, `turnstile_receipt` (API.md) | ARCH §8.5 → API names |
| C3 | Quote signed fields: ARCH §8.2 `{quoteId, resource, amount, payTo, rollupId, expiresAt}` vs TRD §10.3 (10 fields incl. `requestHash`, `scheme`, `network`) | ARCH §8.2 → TRD list; shape in CONTRACTS §2 |
| C4 | `extra` keys: ARCH §8.2 `sellerAddress`, `kemRequired` vs TRD `seller`, `sealTo:"registry"` | ARCH §8.2 → TRD keys |
| C5 | Reject codes: ARCH `insufficient_l2_balance`, `replay`, `kem_key_missing` vs TRD `insufficient_funds`, `duplicate_payment` | ARCH §8.2 → TRD V1–V10 list; enum in CONTRACTS §8 |
| C6 | CLI commands: ARCH §8.4 (`session <url> --calls N`, `receipt verify`) vs API.md §CLI | ARCH §8.4 → API.md |
| C7 | State machines (ARCH §7.8: `quoted/signed/included/noop/anchored`, `planned/pending/rejected`, `requested/claimable`) vs DB enums (DATA-MODEL) | ARCH §7.8 redrawn with the enum values; chain ↔ DB mapping in CONTRACTS §7 (`finalized→final`, `rejected→reverted`) |
| C8 | Evidence numbering: COVERAGE/CLAIMS used E-02 (anchor %), E-10..E-13, E-20/21 (watchtower), E-30..E-32, E-40 with meanings different from BUILD-PLAN E-01..E-23 | One registry `docs/evidence/EVIDENCE-INDEX.md` (E-01..E-28); COVERAGE and CLAIMS renumbered |
| C9 | TRD §2: Vercel "close to Railway (US East)" vs Neon `aws-ap-southeast-1` (D-17) | TRD §2 → Vercel `sin1`, Railway `asia-southeast1` |
| C10 | TRD §10.4 example `exact` amount `2000` (0.002 QOR) vs `exact` price 0.05 QOR (API-17) | example → `50000` |
| C11 | PRD AC-01 "route priced 0.001 QOR" offering `exact` vs `exact` only sensible ≥ ≈0.05 QOR | AC-01 → API-17 prices |
| C12 | TRD §10.6 "amends D-03 … see OPEN-QUESTIONS" (stale; D-03 already amended) | text → "D-03 records this" |
| C13 | `@x402/core` accepts `cosmos:` listed as a spike (ARCH §1, BUILD-PLAN P1.1) but already [OBSERVED] (TRD §10.1) | marked ✅; remaining spikes listed |
| C14 | BUILD-PLAN P0.1 "+ layer stake if required 🧪" vs observed: **layer stake IS charged inside createRollup (1,000 QOR, tx 10E614CF…)**; earlier "none" note was wrong | → corrected 2 Dec 18:00 |
| C15 | Stale "next: owner funds 13,370" in 00-START-HERE and state.json (rollup is live) | both updated |
| C16 | ARCH §2 R5 and COVERAGE PR-05 state the on-chain sealed usage record as fact; TRD §10.8 marks it [UNKNOWN] | both made conditional on the P1.1 spike with the fallback |
| C17 | Resolved questions still open: Q-09 (D-16), Q-11 (D-17), Q-15 | closed with references |

## B. Gaps → where filled
| # | Gap an agent would hit | Filled in |
|---|---|---|
| G1 | **Seller can't find the buyer's KEM key:** the registry is keyed by `qor1`, payments name a 32-byte rollup account | D-19 buyer link; T-19 `buyer_links`; TRD §10.4 payload `buyer` + `link`, check V10, §10.8 recipient; TH-27; Q-19 (residual) |
| G2 | No paste-ready shared types | `03-SYSTEM/CONTRACTS.md` (zod for extra, payloads, sessions, response, receipts, errors, status mapping, SDK call table) |
| G3 | No `.env.example`; env names missing for seller tokens, token secret, drill, batch interval, demo buyer mnemonic, Railway port | repo-root `.env.example`; CANON §Env; ARCH §14 matrix |
| G4 | Demo buyer can't open sealed answers with only an L2 seed (seal keys derive from the mnemonic) | `BUYER_DEMO_MNEMONIC` added (web + mcp) |
| G5 | Sub-phases lacked file lists, SDK calls, test names, commands | BUILD-PLAN §7 implementation map (P0.2 → P8.1) |
| G6 | Batch-settlement reject reasons undefined | TRD §10.6 + CONTRACTS §8 (`voucher_not_cumulative`, `credit_exceeded`, `session_closed`, `equivocation`) |
| G7 | Unknowns without an owner: inbox ordering of consecutive posts, gas per post, where the anchor is visible | Q-16, Q-17, Q-18 |
| G8 | CURRENT-STATE empty | filled with the live chain state |
| G9 | New docs not discoverable by reviewer agents | `llms.txt` + `00-START-HERE` link CONTRACTS, EVIDENCE-INDEX, OPEN-QUESTIONS, DOC-AUDIT |
| G10 | PR-31 (agent-readable docs) missing from COVERAGE | row added in COVERAGE §B |

## C. Checked and consistent
T-01..T-19 (DATA-MODEL = CANON = ARCH §9) · API-01..API-19 (API = CANON; session routes listed under API-17..19 sellers) · D-01..D-19 all defined and referenced · prices (rating/pqready 0.05 `exact`, 0.002 session; oracle 0.001 session) · sizes and fees (3,783 B transfer, 6,144 B post, 64 entries, 20 blocks, 1,688 B seal overhead, 10 uqor/byte) · no local paths outside the repo, no other projects named.
