---
doc: current-state
purpose: What is real, what is mocked, what is broken right now. Update in the same commit as any change.
status: active
last_updated: 2026-12-02
---
# Current state (2 Dec 2026, ≈17:15 IST)

| Area | State | Label | Evidence |
|---|---|---|---|
| Rollup `turnstile-1` | live: optimistic, based, qledger-v1, 3,600 s window, escrow 9,900 QOR, operator bonded 1,000 | [OBSERVED] | E-01, E-02 |
| Batches | batch 0 submitted 16:56 IST (4 entries, 1 withdrawal); final ≈17:56 IST | [OBSERVED] | E-06 |
| Anchor of batch 0 | submitted with rdk default `anchor:"auto"` by the creator's hybrid key; anchor not visible in `getBatch` view | [ASSUMED] → Q-18 | — |
| Role accounts | 8 keys, funded (operator 14,000 in; 170 split in one hybrid-signed tx) | [OBSERVED] | `docs/evidence/funds.md` |
| L2 balances | buyer-a 5 − 0.05 − 0.5, buyer-b 5, seller-rating 0.05 (from batch 0 replay) | [OBSERVED] | E-04, E-05 |
| KEM keys | none registered yet | — | P1.1 |
| Neon | project `turnstile` exists; no tables yet | [OBSERVED] | D-17 |
| Code | scripts (keys, funding, rollup create, first batch); monorepo scaffold in progress (`packages/{core,db}`, `services/*` folders) | [OBSERVED] | — |
| Services on Railway | none deployed | — | P0.2 |
| Web app | not started | — | P6 |
| Mocked anywhere | nothing yet | — | — |


## Update 2 Dec 2026, 18:55 IST: P0–P3 done
| Part | Real or not | Evidence |
|---|---|---|
| Rollup `turnstile-1`, batches 0–4 | real, anchored ML-DSA-87 | docs/evidence/chain-log.md |
| x402 `exact` payments | real: 21 paid calls (1 local + 20 on live Railway URLs), sealed answers, sealed usage records on chain | docs/evidence/laneA.md, traffic-live-1.json |
| Facilitator, sellers, operator, watchtower | real, live on Railway (US East; Singapore failed) | /health URLs in README |
| Withdrawals | 1 executed + replay refused; 4 more requested from 4 non-operator accounts, claimable ≈19:50 | chain-log |
| Receipts | built and verified (mode chain) for batch 0 | receipts/ |
| Watchtower drill | run once: detected 1.8 s, bad batch rejected, operator re-bonded; **our challenge lost to a third-party bot** | docs/evidence/drill.md |
| Latency | **weak**: p50 13.4 s per paid call with two buyers (serial posts, ≈4 s inclusion each) | traffic-live-1.json |
| `batch-settlement` sessions, MCP, indexer, read API, web app, Solidity verifier | **not built** (P4–P7) | — |
