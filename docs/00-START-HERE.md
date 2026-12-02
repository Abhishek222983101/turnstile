---
doc: start-here
purpose: Entry point for any agent or human working on Turnstile. What it is, where things are, what's true right now.
status: active
last_updated: 2026-12-02
---
# Turnstile: start here
> **The x402 payment network for QoreChain, settled by a post-quantum rollup.** For API sellers and AI agents: pay per call with ML-DSA-44, get answers sealed with ML-KEM-1024, settle in ML-DSA-87 anchored batches with an independent watchtower and verifiable receipts.

## Read in this order (only what the task needs)
| File | Holds | Read when |
|---|---|---|
| `OVERVIEW.md` | plain-words explanation | first time, humans and judges |
| `04-DELIVERY/BUILD-PLAN.md` | phases, sub-phases, acceptance checklist | every build session (current phase only) |
| `03-SYSTEM/CANON.md` | every name: roles, addresses, packages, tables, routes, env vars, ID prefixes | before naming anything |
| `03-SYSTEM/CONTRACTS.md` | paste-ready zod types + the exact SDK calls | before writing any payload, quote, voucher, receipt or API shape |
| `evidence/EVIDENCE-INDEX.md` | every E-xx and what proves it | when recording a chain action |
| `03-SYSTEM/SYSTEM-ARCHITECTURE.md` | how it works: diagrams, modules, deploy, security, budgets | while building |
| `03-SYSTEM/TRD.md` | technical requirements + x402 QoreChain binding spec | P1, P4 |
| `03-SYSTEM/DATA-MODEL.md` · `API.md` | tables T-xx · endpoints API-xx | P0.2, P5 |
| `03-SYSTEM/THREAT-MODEL.md` | threats TH-xx with tests and residual risk | step 6 of every sub-phase |
| `03-SYSTEM/DESIGN-SYSTEM.md` | direction, anti-slop rules, tokens | any UI work |
| `02-PRODUCT/PRD.md` · `APP-FLOW.md` | requirements PR-xx, features F-xx, stories · screens S-xx, flows FL-xx | before changing a feature |
| `01-BUSINESS/DEEP-CONTEXT.md` · `COVERAGE.md` | track rules, rubric, field · requirement → feature → proof | planning, submission |
| `04-DELIVERY/DECISIONS.md` · `OPEN-QUESTIONS.md` · `CURRENT-STATE.md` | locked choices · unknowns · real vs mocked | session start |

## Current state
| | |
|---|---|
| Stage | P0 — chain + foundation (docs written 2 Dec ~17:00 IST) |
| Next | P0.1 done 16:56 IST (rollup `turnstile-1` live, batch 0; see `docs/evidence/chain-log.md`). Now P0.2 repo + Railway, P0.3 core replay, P1.1 spikes + KEM registration. First withdrawal possible after ≈17:56 IST |
| Blocking | funding transfer |
| Live link | — (Vercel after P6.6) |
| Deadline | submit target Wed 2 Dec 23:00 IST · hard 2 Dec 23:59 UTC (Thu 05:29 IST) |

## Hard rules
1. Keys live only in `$TURNSTILE_KEYS_DIR` (local, 0600) and Railway/Vercel secrets. Never print, log, commit or post them.
2. Names come from `CANON.md`. Requirement and evidence IDs are stable; never renumber.
3. Done = acceptance check ran green, evidence recorded. Mocked data shows a "demo data" badge and is listed in `CURRENT-STATE.md`.
4. Every chain action from a role key goes into `PROOF.md` (via `scripts/proof-gen.mjs`) and `docs/evidence/`.
5. Testnet only (`qorechain-diana`). No paid LLM calls in code or tests.

## Truth labels
`[CONFIRMED]` owner/brief said it · `[OBSERVED]` verified in code, chain or running app · `[ASSUMED]` inference · `[UNKNOWN]` → OPEN-QUESTIONS · `[DECISION]` → DECISIONS
