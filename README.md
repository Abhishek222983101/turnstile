# Turnstile

**The x402 payment network for QoreChain, settled by a post-quantum rollup.**

A seller puts a price on any API route. An AI agent pays per call with an **ML-DSA-44** signature from one deposit, gets an answer only it can open (**ML-KEM-1024**), and every payment settles on QoreChain in batches anchored with **ML-DSA-87**. An independent watchtower replays every batch. Built for *Build Before Q-Day: The QoreChain Developer Fest*, Protocol Builders track. Testnet `qorechain-diana`, rollup `turnstile-1`.

| | |
|---|---|
| **Live site** | https://turnstile-seven.vercel.app |
| **Project cover** | [`apps/web/public/cover.png`](apps/web/public/cover.png) |
| **Judge path (60 s, no wallet)** | [Playground](https://turnstile-seven.vercel.app/app/playground) → [Ledger](https://turnstile-seven.vercel.app/app/ledger) → [Verify and tamper a receipt](https://turnstile-seven.vercel.app/app/ledger#verify) |
| **Live system and numbers** | https://turnstile-seven.vercel.app/app/overview |
| **Every feature with its transaction** | https://turnstile-seven.vercel.app/app/proof (machine-readable: `/api/v1/proof`) |
| **Reviewer agents** | [`llms.txt`](llms.txt) → [`AGENTS.md`](AGENTS.md) → [`docs/00-START-HERE.md`](docs/00-START-HERE.md) |

## What is real, what each part does
```mermaid
flowchart LR
  A[Agent / MCP client] -- "GET → 402 + signed quote" --> S[Seller API]
  A -- "ML-DSA-44 payment, or a voucher in a session" --> S
  S -- verify + post --> F[Facilitator]
  F --> R[(Rollup turnstile-1 on QoreChain)]
  S -- "ML-KEM-1024 sealed answer" --> A
  O[Operator] -- "batches ≤64, ML-DSA-87 anchor" --> R
  W[Watchtower, own key] -- "replays every batch" --> R
  S -. "session: one redemption post for N calls" .-> R
```
| Part | Where | Live |
|---|---|---|
| x402 v2 binding for `cosmos:qorechain-diana` (`exact` + sessions) | `packages/x402-qorechain` | — |
| Seller middleware, buyer SDK + CLI with spending limits | `packages/seller`, `packages/buyer` | — |
| Facilitator (`/supported /verify /settle`) | `services/facilitator` | [health](https://facilitator-production-7f4aa7c5.up.railway.app/health) |
| Three paid APIs: rollup risk rating, PQ readiness, chain oracle | `services/sellers` | [catalogue](https://sellers-production-9b830a21.up.railway.app/v1/catalogue) |
| Operator: batches, withdrawals, settlement receipts | `services/operator` | [health](https://operator-production-f39616df.up.railway.app/health) |
| Watchtower: independent replay and challenge | `services/watchtower` | [health](https://watchtower-production-0e253ec0.up.railway.app/health) |
| Indexer: chain → Neon | `services/indexer` | [health](https://indexer-production-912ec5f4.up.railway.app/health) |
| MCP server (stdio) with paid tools | `packages/mcp` | — |
| **Solidity verifier** on QoreChain EVM: rebuilds each anchor and calls the `pqcVerify` precompile | `contracts/src/TurnstileReceipts.sol` | `0x970B29eB9C454a836Fe6dCB3e7A616673A66B2e0` · button on [the ledger page](https://turnstile-seven.vercel.app/app/ledger#verify) |
| **Sign In With QoreChain** for sellers and buyers + seller dashboard (SIWQ v1, key checked against the chain) | `apps/web/src/lib/siwq.ts`, `/app/seller` | [sign in](https://turnstile-seven.vercel.app/app/seller) · CLI: `turnstile login --role seller-rating` |
| **IBC exit** to Osmosis testnet (QoreChain channel-1 ↔ channel-11870) | `scripts/ibc-exit.mjs` | E-22: arrived on `osmo-test-5` |
| **QoreX deposit** (message built here, signed in your wallet) | `/app/deposit` | [page](https://turnstile-seven.vercel.app/app/deposit) |
| **Crypto inventory (CBOM)** by QoreScan: 48 components, ML-DSA-87 and ML-KEM-1024 included | [`cbom.json`](cbom.json) | CI job `cbom` |
| Automated demo traffic from our own buyers (disclosed in [`LIMITS.md`](LIMITS.md)) | `services/traffic` | numbers on [/app/overview](https://turnstile-seven.vercel.app/app/overview) |
| Website + read API (`/api/v1`) | `apps/web` | https://turnstile-seven.vercel.app |

## Proof, in numbers (all on testnet; re-checked on chain by [`PROOF.md`](PROOF.md), live at [/app/proof](https://turnstile-seven.vercel.app/app/proof))
- Rollup `turnstile-1` created `10E614CF…`; every batch anchored with an ML-DSA-87 signature (4,627 bytes). The live site shows the current counts of paid calls, batches and withdrawals.
- First paid call `69D7211E…`; sealed usage record on chain `A766146D…`; **a session settles 50 calls in one post** (funding `73B661F2…`, redemption `7C59A7BA…`, about 1.3 s per call); unused credit swept back `E5C0594D…`.
- **Solidity verifier:** the contract on QoreChain's EVM verified **15 of 15** batch anchors with `pqcVerify` and recorded 14 on chain (list in `PROOF.md`); the site's "Verify in Solidity" button returns VALID, and NOT VALID after one changed character.
- First withdrawal with a Merkle proof `3F164F4E…`; replaying it was refused by the chain `39F58707…`.
- Fraud drill: a deliberately wrong batch was detected in 1.8 s and rejected; **an outside watcher's challenge landed one block before ours** (`32340585…` vs `C3AA7796…`): [`docs/evidence/drill.md`](docs/evidence/drill.md).
- **IBC exit:** 0.01 QOR left the rollup, crossed to Osmosis testnet over IBC and arrived (E-22). **Agent supply chain:** the rating API paid the oracle API inside the rollup (E-23). **Sign-in:** 7 live checks incl. replay, tamper and wrong-account refusals (E-24). **Exit file:** verifies on 8 checks from the file and the chain alone (E-25).
- **Facilitator fee split (E-27):** each seller paid the facilitator 25% of its earnings as one rollup transfer; the facilitator's rollup account held the sum (1.6535 QOR). **On-chain agent spend cap (E-28, E-29):** `AgentSpendCap` on QoreChain EVM; a real payment was refused with `cap_revoked`, then passed after the policy was set again. **Hosted MCP that charges per call (E-30).** **Zero-knowledge fee audit (E-31):** a Groth16 proof that a fee is exactly its share of private earnings, verified in Solidity (valid true, tampered false). **Sealed exit files:** the exit file encrypted to the recipient's ML-KEM key; a wrong key is refused; unlock them in the browser at `/app/exit` (tested in `e2e/exit-unlock.mjs`).
- MCP client paid tools over stdio (E-19). 77 unit tests with real ML-DSA / ML-KEM keys, 6 Solidity tests, a browser test of the judge path and a live API contract check.

## Try it yourself
```bash
# 1. the 402 challenge with a signed quote (free)
curl -i https://sellers-production-9b830a21.up.railway.app/v1/rating/turnstile-1

# 2. a paid call from the buyer CLI (needs keys in ~/.config/turnstile, see docs/00-START-HERE.md)
pnpm install && pnpm --filter @turnstile/buyer turnstile pay https://sellers-production-9b830a21.up.railway.app/v1/rating/turnstile-1 --role buyer-a

# 3. replay the whole rollup yourself and compare every batch root with the chain
NODE_OPTIONS="--dns-result-order=ipv4first --no-network-family-autoselection" npx tsx scripts/replay-check.mjs

# 4. ask the Solidity contract to verify every batch anchor (free read)
node scripts/evm-verify.mjs

# 4b. a paid tool call to the HOSTED MCP server, and the zero-knowledge fee proof
pnpm --filter @turnstile/buyer turnstile mcp-call https://sellers-production-9b830a21.up.railway.app/mcp pq_readiness address=qor14hk7glhlegyyhl3lszwyp82jyuvl8a7aszy49p --role buyer-a
pnpm --filter @turnstile/zk test

# 5. tests, API contract and the judge path
pnpm test && node scripts/api-contract-check.mjs && node e2e/judge-path.mjs
```
Use it from an AI assistant: `claude mcp add turnstile -- pnpm --filter @turnstile/mcp start` (tools: `rollup_risk_rating`, `pq_readiness`, `chain_oracle`, `turnstile_status`).

## Honest limits ([`LIMITS.md`](LIMITS.md), [`CURRENT-STATE`](docs/04-DELIVERY/CURRENT-STATE.md))
- A single payment takes about 10 s (it waits for on-chain inclusion); a session call takes about 1.3 s. A single payment costs 0.12 QOR so it covers its ~0.1 QOR posting cost; a session call costs 0.002 QOR.
- Some traffic is **automated demo traffic from our own buyers** (sessions and small withdrawals); single payments come from the playground, the CLI and tests. Our sellers, buyers and watchtower are ours; testnet only.
- Our watchtower lost the first two drills by one block each and won the third. Since then its decision path was cut from about 4 s to about 0.3 s (inbox entries are prefetched, measured on real data by `scripts/watch-bench.mjs`; live decisions now take about 2 s from block time). **We ran the race three times: lost by one block twice, then won (drill 3, 3 Dec 02:41 IST)**: our challenge landed in block 11167889 and the other watcher's one block later, and our watchtower was paid 499.82 QOR (E-32). The fix between the second and third drill was a 2 s database wait before the send ([`docs/evidence/drill.md`](docs/evidence/drill.md)). 
- Built but not exercised by us: the QoreX deposit page (needs the wallet owner to approve in QoreX).

## Docs
[`docs/OVERVIEW.md`](docs/OVERVIEW.md) (plain words) · [`SYSTEM-ARCHITECTURE`](docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md) · [`TRD`](docs/03-SYSTEM/TRD.md) · [`DATA-MODEL`](docs/03-SYSTEM/DATA-MODEL.md) · [`API`](docs/03-SYSTEM/API.md) · [`THREAT-MODEL`](docs/03-SYSTEM/THREAT-MODEL.md) · [`BUILD-PLAN`](docs/04-DELIVERY/BUILD-PLAN.md) · [`DECISIONS`](docs/04-DELIVERY/DECISIONS.md)

## Credits
QoreChain Workshop 4 lifecycle code ([build-before-qday](https://github.com/qorechain/build-before-qday), `workshop-4/01-rollup`); x402 Foundation spec (Apache-2.0); 21st.dev and Magic UI components (MIT) used unchanged in the site shell; Allo font by Josh Puckett (SIL OFL 1.1). We learned from public pages of PQ-402, Tollgate, LAZARUS, MCPay and others; no code was copied. Licence: Apache-2.0.
