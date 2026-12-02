---
doc: deep-context
purpose: The "why" behind Turnstile: fest rules, the track, the rubric, the field of rivals and the market facts, with sources. Not needed for coding.
status: active
last_updated: 2026-12-02
---
# Deep context

## 1. The fest
| Item | Value | Source |
|---|---|---|
| Event | Build Before Q-Day: The QoreChain Developer Fest | build.qorechain.io |
| Track | **Protocol Builders**: "Build a rollup or sidechain with settlement verification, monitoring and confidential data." Teams of 2–4. Prizes $3,000 / $1,500 | build.qorechain.io (Protocol Builders prize page) [CONFIRMED] |
| Other awards we tick | AI-Native ($500), Quantum Campus ($500, student IDs), Regional = India / Asia-Pacific ($200), Top-Quality ($250, score 70+) | build.qorechain.io prizes page and project form [CONFIRMED] |
| Deadline | 2 Dec 23:59 UTC = Thu 3 Dec 05:29 IST; internal target 2 Dec 23:00 IST | build.qorechain.io rules [CONFIRMED] |
| Team | Abhishek (code) + KUMUDZIMAL (registered teammate; operates only her own accounts) | build.qorechain.io/p/turnstile |
| Finalists | may get a change request with 48 h to answer | build.qorechain.io FAQ |

## 2. Track requirements (each "shown with real diana transactions")
ML-DSA-signed batches · Withdrawal · Verified settlement receipt · Watchtower · ML-KEM data protection · Threat model. Mapped one by one in `COVERAGE.md §A`.

## 3. Rubric (same five criteria in every category)
| Criterion | Weight | What the jury checks |
|---|---|---|
| Works as described | 25% | does it run, does every claim hold |
| QoreChain tech usage, verified in the repo and on chain | 25% | kits in dependency files plus transactions from the project's addresses |
| Post-quantum correctness and security | 20% | ML-DSA and ML-KEM used correctly, keys bound, no classical fallbacks |
| Originality | 15% | not a copy, not the 20th invoice payer |
| Clarity, UX and documentation | 15% | UI, README, video |

**How "Verified" works:** a kit turns Verified when its package is in a dependency file; a feature only when transactions from the qor1 addresses on the project page prove it. Never automatic: create-qorechain-dapp and Solidity PQC checks (jurors check by hand). The count is not the score; jurors read repos by hand. Source: build.qorechain.io FAQ.

## 4. The field (Protocol Builders, live chain numbers 2 Dec 2026)
Source: our own scan on 2 Dec 2026 of public data: project pages (https://build.qorechain.io/projects), chain REST (https://api-testnet.qore.host: `/rdk/v1/rollups`, batches, `/multilayer/v1/anchors/<id>`, tx search for `MsgExecuteWithdrawal` and `MsgChallengeBatch`) and public repo trees. A dated snapshot; numbers change.

| Tier | Entry | Batches / anchored | Withdrawals ok (non-creator recipients) | Own challenge won | Verified | Live | Video |
|---|---|---|---|---|---|---|---|
| 1 | **Wicketgate** | 129 / 128 | 323 (323) | Y | 19 | Y | **N** |
| 1 | **Vigil** (Manuel-dev01) | 62 / 61 | 17 (16) | Y | 13 | Y | Y |
| 2 | Vigil Watchtower | 37 / 36 | 8 (1) | creator key | 17 | Y | Y |
| 2 | Sealed Scouts | 3,681 / ~all | 2 (2) | ? | 10 | home-hosted | Y |
| 2 | SkyProof | 40 / 40 | 15 (15) | Y | 8 | Y | Y |
| 2 | LAZARUS | 123 / 123 | 1 (1) | Y | 11 | N | N |
| 3 | Bergwacht, SDIQT, Cloister, Coherence, LedgerPump, Veil, Veilbooks Rail, Tree Rings, Augury | 0–23 | 0–2 | mostly N | 5–13 | mixed | mixed |
| 4 | OreVeil, HelvetiaClear, MedVault, QoreRollup, Hushbook, Qore Tower | no rollup on chain | — | — | 4–18 | mixed | mixed |
| watch | unlisted `setoff-1` | 147 / 145 | 117 | 7 own | — | — | — |

**Idea-level rivals in other tracks (credit as related work):**
| Project | Track | What it does | How Turnstile differs |
|---|---|---|---|
| PQ-402 (raldblox) | Encrypted Apps | x402 v2 wire format; ML-DSA-87 payment checked by a contract per call (≈253k gas); ML-KEM both ways | No rollup: per-call settlement. We batch thousands of calls, add vouchers, watchtower, withdrawals, receipts |
| Tollgate | AI Agents | EVM escrow payment channels; 1,000 calls in 2 claims; abstract-account agent keys; MCP | Channels lock capital per buyer↔seller pair; our one deposit pays N sellers; fraud proofs by validators |
| Overwinter, Perennial (raldblox) | AI / dApp | paid model proxy; yield-funded inference budget | not a rollup; not x402 network binding |
| Qore402 | AI Agents | Go nodes, vouchers, ML-KEM sessions | weakly verified; no rollup |
| LAZARUS | PB | side demo returns 402 and accepts a qledger transfer | a minor feature, not a payment network |
| BRONT | dApp | firmware-trust-gated machine payments on `bront-1` | no 402 pricing; avoid the phrase "machine payments rollup" |

**What most PB entries miss** (count of 22): Solidity PQC check Verified 0 · SIWQ 1 · IBC exit 1 · MCP 2 · QoreX 2–3 · ≥10 non-creator withdrawals 3 · README judge section 4 · LIMITS 5 · own independent watchtower win 5–6 · video 13 · working hosted UI 12 · published inbox archive 1.

## 5. Market facts (each with a source; re-check before quoting in the video)
| Fact | Source |
|---|---|
| x402: ≈196M transactions, ≈$42M settled, 12 chains | Fireblocks, 3 Nov 2026; Chainalysis, 3 Jun 2026 |
| AWS Bedrock AgentCore Payments runs on x402 (10,000+ endpoints) | AWS Bedrock AgentCore Payments announcement (aws.amazon.com) [re-check URL before quoting] |
| 11,000+ MCP servers indexed, under 5% charge | FluxA, Apr 2026; dev.to, Jun 2026 |
| Facilitators pay gas per call ("gas is the subsidy") | hum.pub, 20 Nov 2026 |
| 8 facilitator security rules, 4 attack classes (Free Shopping, Asset Theft, Service Denial, Gas Abuse); all 15 major facilitators violated a rule | USENIX Security '26, "When HTTP 402 Meets the Blockchain" (abstract read; full rules = Q-06) |
| x402 does not bind payment to service execution / delivery | A402, arXiv 2603.01179 |
| PQ credentials for x402 proposed | IETF draft-hopley-x402-pqc-credential-binding-01, 17 Nov 2026 |
| Sessions / vouchers trend ("sign per call, settle later") | Stripe / Tempo MPP |
| QoreChain: "quantum-safe, AI-native Layer 1", mainnet since 7 Jun 2026; RDK "launching an app-specific rollup should take minutes" | QoreChain site and blog |

## 6. Why this product (the thesis in five lines)
1. Agents need to pay per call; x402 is the standard; QoreChain is not on it yet.
2. Per-call L1 settlement doesn't pay for itself; a rollup batches it and vouchers compress it further.
3. Classical x402 is quantum-exposed (ECDSA payments, TLS-only answers); we use ML-DSA and ML-KEM end to end.
4. Facilitators are fragile; ours can't steal (buyer-signed transfers) and is watched by an independent watchtower.
5. The demo APIs serve QoreChain itself, so judges call something useful.

## 7. Reference material (patterns only; credited in README)
Workshop 4 rollup life cycle (github.com/qorechain/build-before-qday/workshop-4) · x402 Foundation spec (Apache-2.0) · MCPay (ETHGlobal Prague finalist) · Latinum (Colosseum Breakout, 1st AI) · Wicketgate PROOF.md and "check in 60 seconds" · Sealed Scouts LIMITS.md · Vigil Watchtower threat model · Bergwacht build log.
