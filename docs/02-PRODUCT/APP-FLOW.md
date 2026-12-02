---
doc: app-flow
purpose: Every screen (S-xx), every journey (FL-xx), and for every action its trigger, validation, loading, success, error and next screen. Replaces the kit's WORKFLOWS.md.
status: active
last_updated: 2026-12-02
---
# App flow

Routes live in `apps/web`. `(site)` = landing only; `(app)` = the product. Data comes from `/api/v1/*` (CANON). Visual rules: `03-SYSTEM/DESIGN-SYSTEM.md`.

## 1. Entry points
| Entry | Lands on | Who |
|---|---|---|
| Project page / README "Check it in 60 seconds" link | `/app/playground` | judge |
| Root URL | `/` landing | anyone |
| Receipt link shared by a seller (`/app/verify?id=…`) | S-16 with the receipt loaded | verifier |
| Tx link from PROOF.md | QoreChain explorer (outside) or S-15 batch | judge |
| `npx @turnstile/buyer` / MCP config | terminal / assistant; no screen | developer |

## 2. Screen inventory (S-xx)
| ID | Route | Purpose (one per screen) | Data needed | Pri |
|---|---|---|---|---|
| S-01 | `/` | Explain Turnstile and send people to the playground | `/api/v1/status` (live numbers) | P1 |
| S-10 | `/app` | Network overview: is it alive, how much has it settled | `/status`, `/batches?limit=5`, `/watchtower/events?limit=5` | P1 |
| S-11 | `/app/playground` | Pay for one real call and see every step | seller list, `/demo/pay` | P1 |
| S-12 | `/app/sellers` | Which sellers exist, what they earned | `/sellers` | P1 |
| S-13 | `/app/sellers/[id]` | One seller: earnings, calls, withdrawals, receipts | `/sellers`, `/payments?account=`, `/receipts` | P1 |
| S-14 | `/app/ledger` | Batches with anchor status and finality countdown | `/batches` | P1 |
| S-15 | `/app/ledger/[n]` | One batch: txs, anchor, state roots, receipt, challenge status | `/batches/:n` | P1 |
| S-16 | `/app/verify` | Verify a receipt; tamper toggle | `/receipts/:id`, `POST /receipts/verify` (and in-browser verify) | P0 |
| S-17 | `/app/watchtower` | Watchtower heartbeat, lag, detections, drill timeline | `/watchtower/events`, `/status` | P1 |
| S-18 | `/app/proof` | Juror table: requirement → feature → file:line → tx | `/proof` | P1 |
| S-19 | `/app/sessions/[id]` | One voucher session: calls, latest voucher, redemption | `/sessions/:id` | P1 |
| S-20 | `/app/integrate` | Copy-paste snippets: seller middleware, buyer SDK, MCP config | static | P1 |

App nav (top bar, 6 items max visible): Overview · Playground · Sellers · Ledger · Watchtower · Proof. Verify and Integrate sit in the header right ("Verify a receipt", "Integrate") and footer.

### S-01 landing and marketing pages (NiryatIQ shell, content replaced)
**Source of truth: `03-SYSTEM/LANDING-SPEC.md`** (file-by-file copy manifest, every prop and every line of copy). Summary of `/`, in order:
| # | Section | Shell component | Turnstile content (full copy in LANDING-SPEC) |
|---|---|---|---|
| 1 | Hero | `LandingHero` → 21st `RevopsPipelineHero` | "Pay-per-call APIs for AI agents, settled by a post-quantum rollup." 5 sources (agent, MCP assistant, signed quote, payment, deposit) → Pay/Settle → 4 destinations (sealed answer, anchored batch, withdrawal, receipt); 3 presets (rate a rollup, PQ-readiness, 50 calls one post). Primary **Pay for a call** → S-11 · secondary **See the proof** → S-18 — LANDING-SPEC §2.1 |
| 2 | Built-on marquee | `SourceMarquee` (Magic UI `Marquee`) | 12 chips: QoreChain packages, registries, EVM precompile, x402 headers, CAIP-2 id — §2.2 |
| 3 | How it works | `HowItWorks` + `HubDiagram` | 4 scroll steps: 402 + signed quote → ML-DSA-44 payment → facilitator checks, post, seal → anchored batch, withdrawal, receipt — §2.3 |
| 4 | Judge path | `HowTo` | "Check it in 60 seconds": playground → ledger → verify with tamper — §2.4 |
| 5 | Explore | shell inline card grid | /protocol · /security · /app/proof — §2.5 |
| 6 | Live numbers | new `LiveNumbers` (`NumberTicker`, `BorderBeam`) replaces `PackPreview` | calls, batches anchored, withdrawals, QOR settled from `/api/v1/status` — §2.6 |
| 7 | Related work | new table in the shell's table style | PQ-402, Tollgate, LAZARUS, MCPay — §2.7 |
| 8 | FAQ | `Faq` (shadcn Accordion) | 6 Q&As from JUDGE-QA — §2.8 |
| 9 | Final CTA | `FinalCta` (Magic UI `AnimatedGridPattern`) | "Have an API an agent would pay for?" — §2.9 |
| 10 | Footer | `LandingFooter` → 21st `HalftoneWordmarkFooter` | wordmark "turnstile", live status line, 3 link columns — §2.10 |
Marketing sub-pages: `/protocol` (shell `/product`), `/security` (shell `/trust`), `/pricing` — LANDING-SPEC §3. Header nav: How it works · Protocol · Security · Pricing · Proof + **Pay for a call** — LANDING-SPEC §4.

## 3. Journeys (FL-xx)
### FL-01 Judge pays for a real call (primary journey, ≤ 60 s)
`/` → **Pay for a call** → S-11 (seller "Rollup rating" preselected, target `turnstile-1` prefilled) → **Request** (shows 402) → **Pay 0.05 QOR** → payment posted (inbox tx link) → sealed answer → **Open answer** → result card → "Follow this payment" → S-15 batch (pending → anchored) → done state.

| Step | Trigger | Validation | Loading | Success | Error | Next |
|---|---|---|---|---|---|---|
| 1 Request | button "Request" | rollup id matches `^[a-z0-9-]{3,40}$` or address `^qor1[0-9a-z]{38,58}$` | button disabled at once; spinner after 300 ms | 402 card: price, payee, expiry countdown, quote signature ✓ (checked against on-chain PQC key) | seller down → "The rating seller isn't answering. Try PQ-readiness instead." + retry | step 2 |
| 2 Pay | button "Pay 0.05 QOR" (only primary on screen) | quote not expired; per-IP cap not hit; daily demo cap not hit | stepper: Signing → Posting → Confirmed (each step ticks) | ticket card "Paid": inbox seq, L1 tx hash (link), payment id | cap hit → "Demo limit reached for this hour. Use the CLI or MCP to pay with your own key." (link S-20); quote expired → auto re-request once; facilitator error → plain message + retry, input kept | step 3 |
| 3 Receive | automatic after pay | `PAYMENT-RESPONSE` present; envelope parses | skeleton of the answer card | envelope card: size in bytes, recipient KEM key id, `aad` = quote‖payment | parse failure → "Answer couldn't be read; your payment is recorded (link)." | step 4 |
| 4 Open | button "Open answer" | — | 300 ms | plaintext result (rating card); a quiet "Try with a wrong key" link shows the failure | open fails → show reason | step 5 |
| 5 Follow | link "Follow this payment" | — | — | S-15 with the tx highlighted; status Pending → In batch → Anchored → Final (countdown to window end) | batch not yet posted → "Waiting for the next batch (every ~N min)" with live poll | done |

Done state (peak-end): a single summary line "Paid 0.001 QOR with ML-DSA-44 · answer sealed with ML-KEM-1024 · settled in batch #n anchored with ML-DSA-87" with 3 links.
How "Open" works for the browser demo is Q-09; until decided the UI says which key opened it.

### FL-02 Seller withdraws and gets a receipt
S-12 → seller row → S-13 → "Withdrawable" card shows amount and which batches are final → **Withdraw** (operator-signed for demo sellers; SIWQ seller login is F-19) → tx link → receipt built → **Verify receipt** → S-16.

| Step | Trigger | Validation | Loading | Success | Error | Next |
|---|---|---|---|---|---|---|
| Withdraw | button | ≥1 final batch with balance; not already withdrawn | stepper: Proof → Broadcast → Confirmed | withdrawal tx link, new balance | window not over → button disabled with countdown "Final in 23 min"; replay → "Already withdrawn in tx …" | receipt |
| Receipt | automatic | — | skeleton | receipt card: 6 checks ✓, download JSON | build fails → logged + retry | S-16 |

### FL-03 Verify a receipt (tamper test)
S-16: load by id, paste JSON, or drop a file → **Verify** → 6 checks each ✓/✗ with plain names → toggle **Tamper one byte** → re-verify → NOT VALID with the failing check highlighted → toggle back → VALID.
Validation: JSON parses and matches the receipt schema; else "This isn't a Turnstile receipt (missing field X)". Verification runs in the browser (no server trust); server verify is offered as a second opinion.

### FL-04 Watch the watchtower
S-17: heartbeat (last block seen, lag in blocks), batches replayed, detections. Drill timeline: bad batch posted (height, time) → detected (height, Δ s) → challenge tx (ours or outside winner) → batch status. Empty state: "No fraud detected. Last replay: batch #n, 12 s ago."

### FL-05 Developer integrates (no UI beyond S-20)
S-20 tabs: Seller (Hono / Next middleware snippet), Buyer (SDK 3-line snippet, CLI), MCP (config JSON for Claude Code / other clients). Each has a copy button; copied state for 2 s.

### FL-06 Voucher session (batch-settlement)
S-11 "Session mode" toggle → open session (deposit cap) → N calls (counter, latest voucher total) → **Close and redeem** → one inbox post → S-19 shows calls per post.

### FL-07 QoreX deposit (F-16)
S-11 → "Use my wallet" → QoreX connect → amount → QoreX signs `MsgDepositToRollup` → balance updates. Not installed → link to install; rejected → "Deposit cancelled; nothing was sent."

## 4. Navigation rules
- Top nav on every app page; active item underlined; logo → `/`.
- Back goes to the previous app page; deep links work for S-13, S-15, S-16, S-19.
- Every tx hash, address and batch number is a link (explorer or S-15) with a copy button.
- No modals for core steps; inline steppers. Sheets only for "details" (raw JSON).

## 5. Empty, blocked and offline states
| Where | State | Message |
|---|---|---|
| S-10 | indexer behind > 60 s | "Live data is 2 min behind; numbers may lag." (banner, warn colour) |
| S-12 | no sellers | not expected; "No sellers yet" + link to S-20 |
| S-13 | no withdrawable balance | "Nothing final yet. Earnings become withdrawable 1 hour after their batch." |
| S-14 | rollup not created | "Rollup turnstile-1 is not live yet." |
| S-16 | unknown receipt id | "No receipt with this id. Paste one instead." |
| S-11 | caps reached | see FL-01 step 2 |
| any | chain REST down | cached last-seen data with its timestamp; never a default that flips |

## 6. First-use journey
No accounts and no onboarding. The landing points straight to the playground with good defaults (seller and target prefilled). Developers start at S-20.
