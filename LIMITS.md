# Limits: what Turnstile does not do, and what is not proven

Honest by construction. Each line says what is true today, with where to see it. Updated 2 Dec 2026.

## What is automated, and what is ours
- **The demo is ours.** Testnet `qorechain-diana`, test QOR. The three sellers, the buyers, the facilitator, operator and watchtower are all run by us.
- **Automated demo traffic.** `services/traffic` runs sessions of 50 voucher calls and small withdrawals from our own buyers on a timer, so the live numbers (calls, batches, withdrawals) keep moving. It is real activity on testnet, started on 2 Dec 2026 (restarted on 3 Dec to run until 12:00 UTC) and stopped on a fixed date. It is not organic usage. The recorded single payments (`/api/v1/payments`) come from the playground, the CLI and manual tests.
- **The fraud drill was deliberate.** One batch with one flipped bit, submitted by us. An outside watcher's challenge landed one block before ours (see `docs/evidence/drill.md`). We did not win that race.

## Performance
- **A single `exact` payment takes about 10 seconds**: it waits to be included on QoreChain (about 4 s per post, posts are serial) and then for the answer. A **session call takes about 1.3 seconds** (a local voucher check, no chain wait). The site says so on the playground.
- Block time is about 1.46 s; the 3,600 s challenge window gates withdrawals. A withdrawal is claimable an hour after its batch.

## Economics
- A single payment costs 0.12 QOR: it covers the roughly 0.1 QOR it costs to post one payment on QoreChain (data fee plus gas), paid by the facilitator. A session call costs 0.002 QOR because one redemption post serves 50 calls. In this deployment the seller and the facilitator are both ours.
- The earlier single-payment price of 0.05 QOR was below cost; the 25 payments recorded at that price remain in the evidence.

## Security and trust
- **Seller risk in a session** is bounded by the redeem threshold (0.1 QOR = 50 calls at 0.002): a buyer who drains the session account before redemption makes that redemption a no-op. **Buyer risk** is exactly what it funded; unused credit is swept back on close.
- **Buyer link (D-19):** someone who sees a payment header could claim another account's encryption link first (Q-19); we accepted this on testnet.
- **The browser playground opens the sealed answer on our server** with the demo buyer's key and says so. A real buyer opens it locally (CLI, SDK, MCP).
- **QoreChain transactions are hybrid** (secp256k1 + ML-DSA-87) by a chain rule; payments, quotes, anchors and sealed answers use ML-DSA and ML-KEM only.
- The quote's signer key is cached for 5 minutes in the buyer (the key itself always comes from the chain registry, never from a message).

## Built but not exercised by us
- **QoreX deposit page (`/app/deposit`)**: it builds the `MsgDepositToRollup` message and hands it to the QoreX extension (wallet-adapter `qorexSignAndBroadcast`). We detect the extension and build the message, but a deposit needs the wallet owner's approval inside QoreX, so we have not completed one ourselves. The same message type is proven on chain by our own deposits (E-04).

## Not built
- Nothing from the QoreChain-track plan is left unbuilt except what is listed here. QoreScan was run with the owner's approval: see `cbom.json`.
- **IBC to Osmosis in production use**: one real exit was sent and arrived (E-22); there is no UI for it and no automation.

## Added on 3 Dec 2026 and what each one does not do
- **Facilitator fee split**: the fee (25% of seller earnings, `FEE_BPS`) is settled by the seller as one rollup transfer once 0.2 QOR is due, not inside each quote. It does not cover the facilitator's gas on single payments (about 0.1 QOR each); it is a protocol fee schedule on a testnet.
- **On-chain spend cap** (`AgentSpendCap`): exact payments are checked against the payer account that signed them. For sessions the check uses the payer account the buyer *declares* at session open, and a session's credit is capped at 0.2 QOR, so a session can overspend a policy by at most that. An agent with no policy has no limit. If the chain cannot be read the check fails open and logs it. Policies are set with an EVM transaction by an owner whose ML-DSA-87 key is registered; there is no wallet UI for setting one (the page reads and tests policies).
- **Hosted MCP server** (`POST /mcp`): stateless JSON-RPC over HTTP, no SSE and no sessions. The payment travels in `_meta["x402/payment"]`; the answer is sealed to the caller's ML-KEM key, so a plain MCP client without x402 support gets the quote but cannot pay. Our `turnstile mcp-call` command and `payMcp` SDK function do.
- **Zero-knowledge fee audit**: a Groth16 proof over up to 16 payments per proof, setup run once locally by one contributor (testnet only; production needs a public ceremony). It proves the fee arithmetic over a committed list; it does not prove the list is the seller's complete earnings.
- **Sealed exit files**: encrypted to the recipient's registered ML-KEM key. They open with `scripts/claim.mjs` or in the browser at `/app/exit` using the *seal seed* (`turnstile seal-seed`), which opens sealed files but cannot sign or spend, so no recovery phrase is ever pasted into a page. We do not add a separate signed recipient card: the recipient's key already comes from the chain's KEM registry, which only the account itself can write.
- **Watchtower speed**: measured on real data. Re-raced in a second drill and **lost by one block again** (`docs/evidence/drill.md`); a fix for a 2 s database wait before the send was deployed afterwards and has not been proven by a third drill.

## Infrastructure
- Railway services run in US East (the Singapore region failed to deploy), the database is in Singapore; Railway is on a free credit; Vercel hosts the site.
- Nothing here is audited. Testnet only.
- The agent supply chain (rating buys from oracle) caches 15 minutes and stops at a daily cap, then the rating reads the chain directly.
