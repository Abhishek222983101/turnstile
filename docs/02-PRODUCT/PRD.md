---
doc: prd
purpose: What Turnstile must do, for whom, and how we know it works. Source of every PR-, F-, US- and AC- id.
status: active
last_updated: 2026-12-02
owner: Abhishek
---
# PRD: Turnstile

> **One line:** Turnstile is the x402 payment network for QoreChain, settled by a post-quantum rollup.
> Names and ids follow `docs/03-SYSTEM/CANON.md`. Locked choices are in `docs/04-DELIVERY/DECISIONS.md` (D-xx).

## 1. Product name and one-sentence idea
**Turnstile.** Any API or MCP tool charges per call over standard x402. Any AI agent pays with an ML-DSA-44 signature from one rollup deposit. Every answer comes back sealed with ML-KEM-1024 to the buyer. Payments settle in ML-DSA-87-anchored batches of the rollup `turnstile-1` on QoreChain. Sellers withdraw with Merkle proofs and get settlement receipts that anyone can verify.

## 2. Target users
| User | Who | What they need | How Turnstile serves them |
|---|---|---|---|
| U-1 Seller | An API or MCP-server owner | Get paid per call without accounts, invoices or card fees | `@turnstile/seller` middleware: one line sets a price per route (F-04) |
| U-2 Buyer agent builder | Someone running an AI agent that calls paid tools | One balance that pays any seller, a spending cap, no L1 gas per call | `@turnstile/buyer` SDK + CLI, MCP client support, one deposit (F-10, F-13) |
| U-3 Verifier | A judge, auditor or the seller's accountant | Check that a payout really happened and wasn't tampered with | Receipts checkable in CLI, browser and Solidity; public proof page (F-08, F-18) |
| U-4 QoreChain ecosystem | QoreChain and other rollup teams | Paid ecosystem APIs; watchtowers that also watch them | Demo sellers rate rollups and report PQ-readiness; the watchtower watches other rollups (F-06, F-21) |

## 3. Problem and current workaround
| # | Problem | Evidence | Today's workaround | Why it fails |
|---|---|---|---|---|
| P-1 | MCP servers and APIs for agents can't charge per call | 11,000+ MCP servers indexed, under 5% charge (FluxA, Apr 2026) [CONFIRMED source in `01-BUSINESS/DEEP-CONTEXT.md`] | API keys + monthly plans | Agents can't sign up; no per-call price |
| P-2 | Per-call settlement on L1 costs more than the call | PQ-402 pays ≈253k gas per call; "gas is the subsidy" (hum.pub, 20 Nov 2026) | Facilitators absorb gas | Unpriced cost; doesn't scale to 0.001 QOR calls |
| P-3 | Facilitators are a single point of failure | USENIX Security '26: all 15 major facilitators broke at least one of 8 rules; 4 attack classes | Trust the facilitator | Free Shopping, Asset Theft, Service Denial, Gas Abuse |
| P-4 | Payment is not bound to delivery | A402 (arXiv 2603.01179) | None | Buyer pays, gets nothing provable |
| P-5 | Classical x402 is quantum-exposed | EIP-3009 uses ECDSA; answers protected only by TLS (harvest now, decrypt later); IETF draft-hopley-x402-pqc-credential-binding-01 | None on QoreChain | QoreChain is not one of x402's 12 chains |

## 4. Goal and success measures
Goal: a judge can pay for a real call in the browser in under 60 seconds and then follow that payment into an anchored batch, a withdrawal and a VALID receipt, all on testnet.

| ID | Measure | Target by submission (2 Dec 23:00 IST) | Source of truth |
|---|---|---|---|
| M-1 | Paid calls settled (exact + voucher) | ≥ 300 [ASSUMED target] | `/api/v1/status`, PROOF.md |
| M-2 | Batches on `turnstile-1`, % anchored | ≥ 30, 100% anchored | REST `/rdk/v1/batches/turnstile-1`, anchors |
| M-3 | Successful withdrawals, distinct non-operator accounts | ≥ 10 from ≥ 3 accounts | `MsgExecuteWithdrawal` tx list |
| M-4 | Receipts | 100% of withdrawn batches have a VALID receipt; tamper test NOT VALID | `receipts/`, `/app/verify` |
| M-5 | Fraud drill | our watchtower challenges our bad batch first (or logs detection time vs the outside winner) | challenge tx + watchtower log |
| M-6 | Calls per inbox post (voucher compression) | ≥ 50 calls per redemption in one demo session [ASSUMED] | `T-07 redemptions` |
| M-7 | Kits imported and used / features Verified on the project page | 10+ kits; RDK rollup, QoreSeal registry, hybrid tx, PQC PoP, MCP, QoreX Verified | "Check again" screenshot |
| M-8 | Time for a judge to complete the 60-second path | ≤ 60 s on a fresh browser, no wallet | manual test, video |

## 5. Requirements (PR-xx): what we are graded against
Full traceability (requirement → feature → proof) is in `01-BUSINESS/COVERAGE.md`.

| ID | Requirement | Source | Must? |
|---|---|---|---|
| PR-01 | ML-DSA-signed batches | Track requirement | Yes |
| PR-02 | Withdrawal | Track requirement | Yes |
| PR-03 | Verified settlement receipt | Track requirement | Yes |
| PR-04 | Watchtower | Track requirement | Yes |
| PR-05 | ML-KEM data protection | Track requirement | Yes |
| PR-06 | Threat model | Track requirement | Yes |
| PR-07 | Every requirement "shown with real diana transactions" | Fest FAQ | Yes |
| PR-08 | Public repo by 2 Dec 23:59 UTC, LICENSE (Apache-2.0), fresh commits after 4 Nov | Submission rules | Yes |
| PR-09 | README: what, how to run, credits for every kit/template/workshop code and inspiration | Submission rules | Yes |
| PR-10 | Cover image 16:9 ≥ 1200×675, ≤ 5 MB | Submission rules | Yes |
| PR-11 | Video ≤ 3 min | Submission rules | Yes |
| PR-12 | Every transacting qor1 address listed on the project page | Verified rules | Yes |
| PR-13 | Kits Verified = imported in a dependency file and used | Verified rules | Yes |
| PR-14 | AI_USAGE.md (AI-Native award) | Form | Yes |
| PR-15 | QoreChain Build GitHub App installed on the repo | Form | Yes |
| PR-20 | Works as described (25%) | Rubric | — |
| PR-21 | QoreChain tech usage, verified in repo and on chain (25%) | Rubric | — |
| PR-22 | PQ correctness and security (20%) | Rubric | — |
| PR-23 | Originality (15%) | Rubric | — |
| PR-24 | Clarity, UX, documentation (15%) | Rubric | — |
| PR-30 | Gaps rivals miss: Solidity PQC check Verified (0 in PB), SIWQ (1), IBC (1), MCP (2), QoreX (2–3), ≥10 non-creator withdrawals (3), own watchtower win (5–6), video (13/22), LIMITS (5), judge section (4) | `01-BUSINESS/DEEP-CONTEXT.md §4` | Should |
| PR-31 | Docs readable by reviewer agents: `llms.txt`, root `AGENTS.md`, stable ids, juror table | D-15 | Should |

## 6. Core features (F-xx)
Priority: **P0** = needed for a track requirement or the judge path · **P1** = clear differentiator · **P2** = rare badge / stretch · **P3** = only if ahead. Cut order: P3 → F-20 IBC → F-19 SIWQ → F-18 Solidity (from BUILD-PLAN).

| ID | Feature | User benefit | Pri | Meets |
|---|---|---|---|---|
| F-01 | Rollup `turnstile-1` (qledger-v1, based, optimistic) with every batch ML-DSA-87 anchored, reconciled with the chain before each submit | Payments settle on QoreChain with PQ signatures | P0 | PR-01, PR-07 |
| F-02 | x402 v2 `exact` scheme on `cosmos:qorechain-diana`: one ML-DSA-44-signed qledger transfer per call | Standard x402 clients can pay | P0 | PR-21, PR-23 |
| F-03 | Facilitator service (`/supported`, `/verify`, `/settle`) that posts buyers' signed transfers and pays L1 gas | Buyers need no L1 QOR | P0 | PR-20 |
| F-04 | Seller middleware `@turnstile/seller`: price per route, 402 with a QoreSign (ML-DSA-87) signed quote | One line to charge per call | P0 | PR-21, PR-22 |
| F-05 | Sealed answers: QoreSeal ML-KEM-1024 to the buyer's on-chain registry key, `aad` = quote hash ‖ payment commitment | Only the payer can read the answer; bound to the payment | P0 | PR-05, PR-22 |
| F-06 | Demo sellers: `rating` (rollup risk rating), `pqready` (PQ-readiness report for any qor1), `oracle` (chain data) | Judges call something useful to QoreChain | P0 (rating, pqready) · P1 (oracle) | PR-20, PR-23 |
| F-07 | Operator: batcher + Merkle withdrawals for sellers after the 3,600 s window; replay refused | Sellers cash out trustlessly | P0 | PR-02 |
| F-08 | Settlement receipts built per withdrawn batch; verify in CLI and browser with a tamper toggle | Anyone can check a payout | P0 | PR-03 |
| F-09 | Independent watchtower (own key, pre-synced, new-block subscription) + one fraud drill | Fraud caught and challenged within 1–2 blocks | P0 | PR-04, PR-22 |
| F-10 | Buyer SDK + CLI (`turnstile pay | session | receipt | verify`) | Agents pay in 3 lines of code | P0 | PR-20 |
| F-11 | `batch-settlement` scheme: cumulative vouchers at a session nonce; latest redeemed; equivocation detected | 1 inbox post for N calls | P1 | PR-23 |
| F-12 | Sealed usage records posted with each redemption (request hash, answer hash, price) to buyer + seller | Dispute evidence; ML-KEM on chain | P1 | PR-05 |
| F-13 | MCP server with paid tools `rollup_risk_rating`, `pq_readiness` over the x402 MCP transport | Any MCP assistant can pay per tool call | P1 | PR-21, PR-30 |
| F-14 | Web app: landing (NiryatIQ shell) + app pages on Vercel, light and dark | Judges see it working without a terminal | P1 | PR-24 |
| F-15 | Public 60-second demo: pay for a real call in the browser (capped demo buyer, per-IP limits) | Judges try it with no key | P1 | PR-20, PR-24 |
| F-16 | QoreX browser buyer: QoreX signs `MsgDepositToRollup` | Real wallet path; rare badge | P1 | PR-30 |
| F-17 | PROOF.md generator + daily CI evidence check + QoreScan CBOM in CI | Every number links to a tx and stays true | P1 | PR-20, PR-22 |
| F-18 | Solidity `ReceiptVerifier` calling `pqcVerify` + `pqcKeyStatus` on our anchors | Receipts verified on the EVM lane too (0 Verified in PB) | P2 | PR-30 |
| F-19 | Sign In With QoreChain (SIWQ) for the seller dashboard | Seller login with a QoreChain key | P2 | PR-30 |
| F-20 | IBC cash-out via QORel to Osmosis testnet | Earnings leave QoreChain | P2 | PR-30 |
| F-21 | Watchtower also watches other qledger rollups (read-only alerts) | Ecosystem value | P2 | PR-30 |
| F-22 | Agent supply chain: `rating` seller pays `oracle` seller inside the rollup | Shows why a shared ledger beats channels | P1 | PR-23 |
| F-23 | Smart-account top-ups: linked key with a daily cap; overspend refused (code 5) | Spending limits enforced by the chain | P3 | PR-30 |
| F-24 | AMM swap of seller earnings | DeFi exit | P3 | PR-30 |
| F-25 | Agent-first repo docs: `llms.txt`, root `AGENTS.md`, juror table (feature → file:line → tx) | Reviewer agents find everything | P0 | PR-31, PR-24 |

## 7. Out of scope for this version
- Mainnet and real money. Stable assets (we settle in `uqor`).
- Refunds and chargebacks beyond the dispute evidence in F-12.
- Seller discovery marketplace / registry UI (a static list only).
- Upstream PR to the x402 Foundation (a spec file is written; submitting it is post-hackathon).
- Hosting other people's sellers; arbitrary user-provided seller URLs in the playground.
- Mobile apps. The web app is responsive down to 390 px.
- Zero-knowledge proofs. The rollup is optimistic.

## 8. User stories (US-xx)
| ID | As a… | I want… | So I can… | Feature |
|---|---|---|---|---|
| US-01 | seller | add one middleware line with a price | charge per call without accounts | F-04 |
| US-02 | seller | see my earnings, calls and batches | know what I'm owed | F-14 |
| US-03 | seller | withdraw after the challenge window with a Merkle proof | move earnings to L1 | F-07 |
| US-04 | seller | download a settlement receipt | prove the payout to anyone | F-08 |
| US-05 | buyer agent | read a 402 and pay automatically from one deposit | call any seller without signing up | F-02, F-10 |
| US-06 | buyer agent | open a sessional voucher and pay per call with signatures only | avoid one on-chain post per call | F-11 |
| US-07 | buyer agent | get an answer only I can decrypt | keep data private against harvest-now-decrypt-later | F-05 |
| US-08 | MCP user | call a paid tool from my assistant | use paid tools without code | F-13 |
| US-09 | judge | pay for a real call in my browser with no wallet | see it work in 60 s | F-15 |
| US-10 | judge | change one byte of a receipt and see it fail | trust the verification | F-08 |
| US-11 | judge | open any number and land on its transaction | check claims myself | F-17 |
| US-12 | operator | have batches posted and anchored automatically | keep settlement moving | F-01 |
| US-13 | watchtower | replay every batch and challenge a bad one | stop fraud before finality | F-09 |
| US-14 | buyer with QoreX | deposit from my own wallet | use my own funds | F-16 |
| US-15 | EVM developer | verify a receipt's anchor in Solidity | use Turnstile settlements in contracts | F-18 |

## 9. Acceptance criteria (AC-xx, Given / When / Then)
Each AC has a test or a transaction in BUILD-PLAN; "Passed" is only marked after it is actually run.

| ID | Given | When | Then | Story |
|---|---|---|---|---|
| AC-01 | a route priced 0.05 QOR `exact` / 0.002 QOR per session call (API-17) | a client calls it with no payment header | it gets HTTP 402 with `PAYMENT-REQUIRED` listing `exact` and `batch-settlement` on `cosmos:qorechain-diana`, and the quote signature verifies against the seller's on-chain PQC key | US-01 |
| AC-02 | a buyer with ≥ price deposited in `turnstile-1` | it retries with a valid `PAYMENT-SIGNATURE` (exact) | the facilitator posts the transfer, the response is 200 with `PAYMENT-RESPONSE` (inbox seq + L1 tx hash) and a sealed body | US-05 |
| AC-03 | the same signed payment | it is sent a second time | it is refused (nonce already used) and no second answer is served | US-05 |
| AC-04 | a sealed answer | the buyer opens it with its own KEM key | the plaintext is returned; opening with any other key or changed `aad` fails | US-07 |
| AC-05 | an open voucher session | the buyer makes 50 calls | exactly 1 inbox post happens at redemption, for the cumulative total | US-06 |
| AC-06 | two different vouchers signed for the same session nonce | the seller submits both to the facilitator | equivocation is detected, recorded in `T-06`, and the buyer is blocked | US-06 |
| AC-07 | the batcher running | inbox posts exist | a batch is submitted with an ML-DSA-87 anchor within the configured interval; 100% of batches show an anchor | US-12 |
| AC-08 | a batch older than 3,600 s with a seller's balance | the seller withdraws | `MsgExecuteWithdrawal` succeeds; a second identical withdrawal is refused | US-03 |
| AC-09 | a withdrawn batch | a receipt is built | `verifySettlementReceipt` passes all 6 checks; flipping one byte gives NOT VALID in CLI and browser | US-04, US-10 |
| AC-10 | our watchtower synced | the operator posts a batch with one flipped root bit (drill) | the watchtower logs detection with block height and time and sends `challengeBatch`; its tx or the outside winner's tx is recorded | US-13 |
| AC-11 | a fresh browser, no wallet | a judge opens `/app/playground` and presses Pay | the 402, payment, sealed answer and inbox tx link appear in ≤ 60 s; per-IP cap applies | US-09 |
| AC-12 | an MCP client configured with our server | it calls `rollup_risk_rating` | the tool returns 402 metadata, pays, and returns the result | US-08 |
| AC-13 | PROOF.md | the CI evidence job runs | every E-xx link resolves and every count matches the chain within tolerance, else CI fails | US-11 |
| AC-14 | QoreX installed | a buyer clicks Deposit | QoreX signs `MsgDepositToRollup` and the balance appears in the app | US-14 |
| AC-15 | the deployed `ReceiptVerifier` | it is called with an anchor and signature | `pqcVerify` returns true; a changed byte returns false | US-15 |

## 10. Open questions
See `04-DELIVERY/OPEN-QUESTIONS.md` (Q-01 … ). The ones that can change scope: Q-01 qledger tx fields, Q-02 `cosmos:` namespace in `@x402/core`, Q-03 envelope size, Q-09 how the browser playground opens a sealed answer.
