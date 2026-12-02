---
doc: competitor-delta
purpose: What rivals shipped (checked 2 Dec 2026, Exa) that Turnstile lacks, and what we do about each. Re-run before every phase gate.
status: active
last_updated: 2026-12-02
---
| Rival (public page) | What it ships | Gap for us | Our response | Where |
|---|---|---|---|---|
| QorePay (build.qorechain.io/p/qorepay-2) | AI-agent invoice payments, on-chain per-tx / per-category / daily caps, expiry, revoke, escrow + dispute bond | buyers have no visible spending policy | `@turnstile/buyer` enforces a **budget policy** (per-call cap, daily cap, allow-list of sellers) before signing; policy shown on `/app/playground`; a refused call is an on-screen event | P1.3, P6.3 |
| Exit Kit (…/p/exit-kit) | withdrawal as a self-contained file anyone can claim from, even if the operator is offline | our receipts need our API | every settlement receipt is **self-contained** (`exit.json`: Merkle proof + settlement receipt + batch ref) and `turnstile claim exit.json` works from the file and the chain alone | P2.2, P2.3 |
| Post Fiat FastPay x402 (postfiat.org blog) | published p50/p95 payment latency | we publish no latency | `scripts/traffic.mjs` records per-call latency; `/app/overview` shows p50/p95 from Neon with the sample size | P1.5, P6.2 |
| NyxSynth post-quantum 402 (dev.to) | "1-block kill-switch" to stop an agent | no revoke | session `close` + buyer `blocked` status already designed (D-03); add `POST /v1/session/:id/revoke` seller-side and a facilitator deny-list entry | P4.1 |
| QoreGuard, hybrid-proof, QoreGauntlet | on-chain `pqcVerify` / hybrid-signature proofs | we have none yet | `ReceiptVerifier.sol` (P7.1) stays on the plan; ticked only once deployed | P7.1 |
| Wicketgate, Vigil/Manuel (earlier scans) | many batches/withdrawals; best receipts UI | volume + receipts UX | targets in BUILD-PLAN §5; tamper toggle + 3-way verify | P2, P6.4 |

## Update 2 Dec, 20:00 IST
| Rival signal | Our response (shipped) |
|---|---|
| "6,120 payments, only 7 chain transactions" (dev.to, 2 Dec): batching is the story people respond to | `/app/overview` shows payments vs chain transactions live; the playground runs a 12-call session and shows 12 payments → 2 transactions; E-18: 50 calls → 1 post |
| QorePay: spending caps and revoke for agents | buyer policy (per call, per day, allow-list) enforced before signing, also in the MCP server; shown on the playground |
| Exit Kit: claim a withdrawal from a file | `receipts/exit-*.json` self-contained exit files are produced by the operator (built in P2); CLI claim not yet shipped |

## Re-scan, 3 Dec 2026 (fest project pages, 5 searches)
| Rival | What they show | Turnstile now |
|---|---|---|
| Setoff | Confidential STARK rollup; a hash-based STARK of the netting verified in Solidity; ML-KEM sealed obligations; watchtowers re-execute every rollup | We verify a **Groth16 zero-knowledge fee proof** in Solidity (private earnings), sealed answers, and our watchtower replays 21 rollups. Their proof covers a different (netting) statement. |
| Exit Kit | Exit file encrypted to the owner's ML-KEM key, bound to an ML-DSA-87 recipient card, unlocked in the browser | Sealed exit files (ML-KEM-1024, aad-bound), unlocked **in the browser** at `/app/exit` with a seal seed that cannot spend, verified against the chain (8 checks), claimable from the file alone. No separate signed recipient card: the chain's KEM registry already binds key to account. |
| QorePay, Invoice Leash, QoreGuard, Breakglass, Hando | Limits enforced on chain for AI agents (per-tx and daily caps, allow-lists, expiry, revoke) | `AgentSpendCap` on chain with PQC-gated owner, enforced by the facilitator on real x402 payments; nobody else settles per-call API payments in a rollup. |
| LatticeWard, QorePay | 402 paid API, agent-buys-data, MCP tool | Hosted MCP server that charges per call, sealed answers, sessions at 1.3 s per call. |
| Coherence, LedgerPump | Rollups with signed batches and watchtower checks for other domains | Same rollup basics; ours carries a payments network, IBC exit, Solidity receipts. |
| Vigil, Wicketgate | Not found on the fest site by these searches; last scan: Vigil 61 batches and a receipts contract; Wicketgate staked instant exits | We do not claim to beat numbers we could not re-read. |
