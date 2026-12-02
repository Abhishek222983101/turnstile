---
doc: overview
purpose: Turnstile in plain words, for humans and judges. Read this first; engineering detail is in 03-SYSTEM.
status: active
last_updated: 2026-12-02
---
# Turnstile: the overview (read this first)

## The idea in 30 seconds
AI agents increasingly call paid tools: data APIs, MCP servers, other agents. The web already has a standard for "pay for this call": **x402**, an HTTP status code (402 Payment Required) plus three headers. QoreChain isn't on the x402 network yet, and the usual x402 has two weak spots: it signs payments with classical keys a quantum computer could forge, and it settles every call on chain, which costs more than a small call is worth.

**Turnstile** fixes both:
- A seller puts one middleware line in front of an API. Unpaid requests get a **402 with a signed price**.
- The agent pays with a **post-quantum signature (ML-DSA-44)** on a transfer inside our rollup. It pays from **one deposit** that works for every seller.
- The answer comes back **sealed with ML-KEM-1024**, so only the buyer can read it, now or after Q-Day.
- Our rollup `turnstile-1` packs thousands of payments into a few **batches signed with ML-DSA-87** and anchored on QoreChain.
- A **watchtower** with its own key replays every batch and challenges any fraud.
- After the one-hour challenge window, sellers **withdraw** with a Merkle proof and get a **settlement receipt** anyone can check.

## The pieces
```mermaid
flowchart LR
  A[AI agent or MCP client] -- "1. call" --> S[Seller API + Turnstile middleware]
  S -- "2. 402 + signed quote" --> A
  A -- "3. ML-DSA-44 signed payment" --> F[Facilitator]
  F -- "4. post to inbox (pays gas)" --> R[(Rollup turnstile-1 on QoreChain)]
  S -- "5. answer sealed with ML-KEM-1024" --> A
  O[Operator] -- "6. ML-DSA-87 anchored batches" --> R
  W[Watchtower, own key] -- "7. replays, challenges fraud" --> R
  S -- "8. withdraw + receipt" --> R
  V[Anyone] -- "9. verify receipt: CLI, browser, Solidity" --> R
```

| Piece | What it does, in one line |
|---|---|
| Seller middleware | Puts a price on a route and answers unpaid calls with 402 and a quote signed by the seller |
| Buyer SDK / CLI / MCP | Reads the 402, signs the payment, opens the sealed answer |
| Facilitator | Checks a payment and posts it to the rollup inbox, paying the L1 fee so the buyer doesn't have to |
| Operator | Turns inbox posts into batches, anchors them, handles withdrawals and receipts |
| Watchtower | Independently replays every batch; if a batch is wrong, it sends a fraud challenge |
| Indexer + database | Copies chain events into Postgres so the web app is fast |
| Web app | Landing page, a playground where you pay for a real call, seller earnings, batches, receipt verify, watchtower, proof table |

## Two ways to pay
| Scheme | How it works | Good for |
|---|---|---|
| `exact` | One signed transfer per call, posted to the rollup | A few calls; each one has its own on-chain proof |
| `batch-settlement` | The buyer signs a running-total "voucher" per call; the seller redeems only the latest | Many calls: 1,000 calls become one post |

## One call, start to finish
1. A judge opens the playground and picks "Rate a rollup".
2. The page shows the 402: price 0.001 QOR, payee, quote signed with ML-DSA-87.
3. Press **Pay**. The demo buyer signs the transfer, the facilitator posts it, the page shows the inbox transaction.
4. The answer arrives as a sealed envelope; opening it shows the rating. A wrong key fails.
5. Within minutes the payment is in an anchored batch; an hour later the seller can withdraw it and a receipt appears on the Ledger page.

## Why this is hard to copy
- It speaks **standard x402 v2**, so existing x402 clients and MCP clients can use it. That's a real integration, not a homemade format.
- It is the only entry where the **rollup itself is the payment network**: one deposit pays many sellers, and sellers can pay their own suppliers inside it.
- **Post-quantum everywhere it matters:** payments (ML-DSA-44), quotes and batches (ML-DSA-87), answers (ML-KEM-1024), and nothing classical anywhere in the path.
- Everything we claim links to a transaction (`PROOF.md`), and CI re-checks it daily.

## Where to look next
| You are… | Read |
|---|---|
| A judge | `README.md` judge box → `PROOF.md` → `docs/06-HANDOFF/JUDGE-QA.md` |
| A reviewer agent | `llms.txt` → `AGENTS.md` → `docs/00-START-HERE.md` |
| A developer | `docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md` → `docs/03-SYSTEM/API.md` |

## Words you'll hear
| Word | Meaning |
|---|---|
| x402 | The open standard for "HTTP 402 Payment Required" payments |
| Rollup | A side ledger whose batches are posted to and secured by QoreChain |
| Inbox | Where signed rollup transactions are posted on QoreChain |
| Batch / anchor | A group of rollup transactions; the anchor is its ML-DSA-87 signature recorded on chain |
| Challenge window | 3,600 s during which anyone can prove a batch wrong |
| Watchtower | A service that re-runs batches looking for fraud |
| ML-DSA / ML-KEM | NIST post-quantum signature / key-encapsulation standards |
| Voucher | A signed running total for a session of calls |
| Receipt | A file proving a withdrawal settled correctly; verifiable by anyone |
