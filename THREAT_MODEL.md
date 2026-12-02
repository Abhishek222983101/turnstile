<!-- Copy of docs/03-SYSTEM/THREAT-MODEL.md, the maintained source. -->
---
doc: threat-model
purpose: What can go wrong in Turnstile, who would do it, what stops it, what risk remains, and which test proves the control (TH-xx).
status: active
last_updated: 2026-12-02
reads_with: [TRD.md, API.md, DATA-MODEL.md]
---
# Threat model

## Assets
| Asset | Why it matters |
|---|---|
| Buyer L2 balances and session accounts | real value in the rollup |
| Seller revenue (payments, vouchers) | sellers must be paid for work done |
| Operator submitter bond (1,000 QOR) and rollup stake (10,000 QOR) | slashed on fraud |
| Paid answers | private to the buyer who paid |
| Role keys (operator, watchtower, facilitator, sellers, buyers) | control of all of the above |
| Facilitator L1 gas balance | drained = service down |
| Integrity of the public record (Neon mirror, website) | judges and users trust what they see |

## Attackers
| ID | Attacker | Capability |
|---|---|---|
| A1 | Malicious buyer | signs anything with its own key, controls timing, can post to the inbox itself |
| A2 | Malicious seller | issues quotes, receives payments, can withhold answers |
| A3 | Malicious or faulty facilitator | sees payloads, chooses what to post |
| A4 | Malicious operator | submits batches with wrong roots |
| A5 | Network attacker (MITM) | reads/modifies HTTP between buyer and seller |
| A6 | Internet abuser | floods public endpoints and the demo |
| A7 | Quantum-capable adversary (future) | breaks ECDSA/secp256k1 and ECDH; records traffic today |
| A8 | Insider / leaked key | holds one role key |

## Threats
The USENIX Security '26 paper "When HTTP 402 Meets the Blockchain" groups facilitator attacks into **Free Shopping, Asset Theft, Service Denial, Gas Abuse**; we map each. The paper's eight facilitator rules are not quoted here because we have only read its abstract [UNKNOWN: full text]; our own facilitator checks are TRD §10.4 V1–V10.

| ID | Class | Attacker | Attack | Mitigation | Residual | Test |
|---|---|---|---|---|---|---|
| TH-01 | Free Shopping | A1 | Get the answer, then make the payment fail (nonce already used, balance moved) | Seller serves only after `/settle` reports the L1 post included **and** the facilitator simulated it against effective L2 state (V6, V7); facilitator is the sole poster for queued nonces | Buyer can race its own post of a different tx at the same nonce in the same block → payment skipped. Window ≈ 1 block; caught by indexer (`applied=false`) → account blocked, seller refunded from nothing (loss ≤ one call price) | `exact.race.test.ts` with `QledgerLedger`: competing tx at same nonce → payment `skipped`, account blocked |
| TH-02 | Free Shopping | A1 | Replay one payment for many requests | `paymentId` unique (T-04), quote single-use (`consumed_at`), `aad` binds answer to `quoteId‖requestHash‖paymentId` | none known | `exact.replay.test.ts` |
| TH-03 | Free Shopping | A1 | Replay a payment on another rollup/chain | signature covers `chainId` + `rollupId` (`qledgerSigningMessage`) [OBSERVED] | none | `verifyQledgerTx` with wrong rollupId → false |
| TH-04 | Free Shopping | A1 | Batch-settlement: run up credit then void the epoch nonce (self-transfer) or front-run with a lower voucher | Bounded credit: seller exposure ≤ `creditLimit`; redeem every `redeemEvery`; void detected on chain → session `blocked` | Seller loses ≤ `creditLimit` per session (by design; documented in LIMITS) | `session.frontrun.test.ts` |
| TH-05 | Free Shopping | A1 | Equivocation: two different vouchers at one nonce to two sellers | Both signatures valid ⇒ self-contained proof; facilitator stores (`equivocation_of`), blocks account (V9), publishes on `/sessions/:id` | First-posted wins; the other seller's loss ≤ its credit | `session.equivocation.test.ts` |
| TH-06 | Asset Theft | A2/A3 | Change `payTo` or amount after the buyer signs | Buyer signs `to` and `amount` inside the ML-DSA-44 tx; quote signed by seller's on-chain ML-DSA-87 key; client checks quote vs registry | none | `quote.tamper.test.ts` |
| TH-07 | Asset Theft | A3 | Facilitator posts a payment the buyer did not intend (old signed tx) | Txs have no expiry field [OBSERVED] → facilitator rule: never post after `expiresAt+30 s`; SDK auto-voids unanswered nonces after timeout | A malicious facilitator holding an un-voided signed tx could still post it later. Buyer's defence = void (one post). Documented | `exact.expiry.test.ts` |
| TH-08 | Asset Theft | A2 | Seller takes payment, withholds or sends garbage answer | `PAYMENT-RESPONSE` signed by seller with `answerHash`; envelope bound by `aad`; refund policy; public record of unanswered payments per seller | Trust in seller remains (as in all x402 `exact`); reputation shown on `/sellers` | `seller.withhold.test.ts` |
| TH-09 | Service Denial | A3 | Facilitator censors (never posts) a buyer | Buyer can post its own signed tx to the inbox directly (based sequencing: any account can post) via `turnstile pay --self-post`; void if unwanted | Buyer then pays L1 gas | e2e on testnet (P-phase evidence) |
| TH-10 | Service Denial | A1/A6 | Flood `/verify` `/settle` with invalid payloads | Seller bearer token on facilitator; cheap checks first (V1–V3) before signature (V4); per-seller and per-IP limits | — | load test 200 rps invalid → p95 unchanged |
| TH-11 | Gas Abuse | A1 | Make the facilitator post txs that will be skipped (balance too low) to burn its gas | Simulate before posting (V6/V7 with effective state); per-payer queue depth ≤ 4; payers with a skipped post are blocked | One skipped post per abusive account (≈0.04 QOR) | `gas.abuse.test.ts` |
| TH-12 | Gas Abuse | A6 | Drain the public demo buyer via `POST /demo/pay` | Per-IP hourly cap, daily uqor budget (T-14), idempotency, demo buyer holds ≤ 5 QOR | Demo may go offline for the day | `demo.ratelimit.test.ts` |
| TH-13 | Operator fraud | A4 | Submit a batch with a wrong state root or fabricated withdrawals root | Independent watchtower (own key, own server process, pre-synced, WebSocket head) replays every batch with `executeQledger` and sends `challengeBatch` with `buildQledgerFraudProof` within the 3,600 s window; 50% of bond burned, rest to challenger [OBSERVED constant] | If the watchtower is down for > 1 h, a bad batch can finalise; anyone can run `services/watchtower` (open source) | Fraud drill on testnet (D-11), evidence E-xx |
| TH-14 | Operator censorship | A4 | Operator stops batching | Based sequencing: inbox order is fixed by L1; anyone bonded can submit batches [ASSUMED from `sequencing: based`; verify] | Liveness only | — |
| TH-15 | MITM | A5 | Swap the buyer's KEM key to read the answer | Seal only to the KEM key fetched from the chain registry, never from headers | Compromised REST endpoint could lie → verify key fingerprint via two endpoints (REST + RPC) [DECISION] | `seal.keyswap.test.ts` |
| TH-16 | MITM | A5 | Alter the quote | Quote ML-DSA-87 signature + TLS | none | `quote.tamper.test.ts` |
| TH-17 | Key compromise | A8 operator | Leaked operator key | Can submit fraud batches → watchtower catches (TH-13); cannot move buyer L2 funds (needs ML-DSA-44 buyer keys) | Bond loss | — |
| TH-18 | Key compromise | A8 facilitator | Leaked facilitator key | Can only post/withhold already-signed txs and spend its own gas balance (kept ≤ 60 QOR) | Censorship until rotated | rotation runbook in SECURITY.md |
| TH-19 | Key compromise | A8 seller | Leaked seller key | Attacker can sign quotes for that seller and spend its L2 balance | Seller loses its balance; rotate `payTo` + re-register | — |
| TH-20 | Key compromise | A8 watchtower | Leaked watchtower key | Can send bogus challenges → lose its own challenge bond; cannot harm users | Bond loss | — |
| TH-21 | Key compromise | any | Secrets in git/logs | Keys only in `~/.config/turnstile` (0600) and Railway variables; `.gitignore`; CI secret scan; logger redacts `mnemonic|seed|secret` keys | — | CI gitleaks |
| TH-22 | Q-Day: harvest now, decrypt later | A7 | Record answers today, decrypt with a future quantum computer | Answers sealed with ML-KEM-1024 (`mlkem` mode, no classical-only path); TLS alone is not relied on | Metadata (who paid whom, amounts) is public by design | `seal.mlkem.test.ts` asserts mode and size |
| TH-23 | Q-Day: forged signatures | A7 | Forge buyer payments or anchors by breaking ECDSA | Payments ML-DSA-44 (qledger scheme), anchors/receipts ML-DSA-87, quotes ML-DSA-87; L1 txs hybrid (secp256k1 + ML-DSA-87) | L1 hybrid security depends on chain enforcing the PQC half [OBSERVED: chain refuses missing PQC key registration, pqc code 8] | receipt verify rejects tampered `pqcSignature` |
| TH-24 | Web: CORS / proxy SSRF | A6 | Use our chain proxy to reach arbitrary hosts | Proxy forwards only to a fixed allow-list of QoreChain REST path prefixes; no user-supplied host | — | `proxy.ssrf.test.ts` |
| TH-25 | Web: injection | A6 | SQL injection / XSS via account or query params | Drizzle parameterised queries; zod validation on every input; React escaping; CSP header | — | lint + tests |
| TH-27 | Answer confidentiality | A1 | Claim someone else's rollup account (T-19 link) so their answers are sealed to the attacker's KEM key | Link = QoreSign ML-DSA-87 message from the claiming qor1, verified on chain; first link per account wins and is immutable; a payment is served only if its `buyer` equals the linked qor1; links are public on `/app/sellers` | Someone who links a fresh account before its owner does (owner then creates a new account) | `link-takeover.test.ts` |
| TH-26 | Data integrity | A6/A8 | Neon mirror tampered or stale, website shows false data | Every chain row carries `l1_tx`; UI links each to the explorer; receipt verification reads the chain, not Neon | — | `verify` page uses chain mode |

## Out of scope (stated honestly)
- Privacy of payment amounts and counterparties (public on chain by design).
- Seller honesty about answer quality beyond the signed `answerHash` (needs reputation; shown, not enforced).
- Availability guarantees of the testnet itself.

## Added with sessions, MCP and the web app (2 Dec 2026, evening)
| ID | Asset | Attacker | Attack | Mitigation | Residual | Test |
|---|---|---|---|---|---|---|
| TH-28 | Seller revenue in a session | buyer | drain the session account (spend it elsewhere) before the seller redeems | the seller redeems as soon as the cumulative reaches `redeemEvery` (0.1 QOR = 50 calls); exposure is bounded by that and by `creditLimit` | seller can lose up to `redeemEvery` per session | `voucher.test.ts` (older voucher after redeem is a no-op) |
| TH-29 | Session integrity | buyer | replay or reorder vouchers | each voucher must be exactly `last + price` at the session's `epochNonce`; a repeat is `voucher_not_cumulative` | none known | `voucher.test.ts` |
| TH-30 | Session integrity | buyer | two different vouchers at one amount | `equivocation`: the session is blocked | detects only within one seller | `voucher.test.ts` |
| TH-31 | Buyer funds | seller | refuse to answer after taking vouchers | the answer is produced before a voucher is accepted; a failed answer accepts no voucher; buyer exposure = what it funded; unused credit stays in the session account | buyer cannot yet sweep unused credit back (not built) | `sessions.ts` |
| TH-32 | Demo budget | anyone | drain the public demo buyer | per-IP hourly cap, daily spend cap, idempotency key, capped buyer balance | a distributed attacker can spend the daily cap | `ratelimit.ts` |
| TH-33 | User funds | a prompt-injected assistant | make the MCP server overspend | per-call and daily limits are enforced by the buyer SDK before signing; a refusal is returned as a normal tool error | limits are per process and per day, set by the user's environment | `tools.test.ts` |

## Added 3 Dec 2026
| ID | Threat | Control | Residual |
|---|---|---|---|
| TH-30 | An agent overspends because its own code is fooled | `AgentSpendCap`: per-call, 24 h, seller list, expiry, revoke, checked by the facilitator before settlement; owner needs a registered and proven ML-DSA-87 key | Session payer is declared by the buyer; a session can exceed a policy by at most its 0.2 QOR credit. Unreadable chain fails open (logged). |
| TH-31 | A seller under-pays the facilitator fee | Fee owed is computed from settled payments in our database; the seller's transfer is a chain transaction; a zero-knowledge proof shows the fee equals the share of a committed list | The proof does not show the list is complete. |
| TH-32 | A paid MCP call is replayed or changed | The quote binds tool name and arguments (request hash); one quote, one payment; a bad argument is refused before any quote | None known beyond the x402 `exact` model. |
| TH-33 | A leaked exit file reveals who withdrew what | Sealed exit files are encrypted to the recipient's ML-KEM-1024 key, aad-bound to the withdrawal | The plain file stays available with `?plain=1` (it holds nothing secret: the data is public on chain). |
| TH-34 | The zero-knowledge setup is malicious | Single local contribution, testnet only | A production system needs a public multi-party ceremony. |
