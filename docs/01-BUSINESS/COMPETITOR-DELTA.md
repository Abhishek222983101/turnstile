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
