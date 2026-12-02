# Limits: what Turnstile does not do, and what is not proven

Honest by construction. Each line says what is true today, with where to see it. Updated 2 Dec 2026.

## What is automated, and what is ours
- **The demo is ours.** Testnet `qorechain-diana`, test QOR. The three sellers, the buyers, the facilitator, operator and watchtower are all run by us.
- **Automated demo traffic.** `services/traffic` runs sessions of 50 voucher calls and small withdrawals from our own buyers on a timer, so the live numbers (calls, batches, withdrawals) keep moving. It is real activity on testnet, started on 2 Dec 2026 and stopped on a fixed date. It is not organic usage. The recorded single payments (`/api/v1/payments`) come from the playground, the CLI and manual tests.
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

## Not built
- **IBC cash-out** to another chain: the QoreChain docs describe IBC as designed; we did not run a channel.
- **QoreX wallet deposit and sign-in with QoreChain (SIWQ)** in the browser: they need a wallet extension; not built.
- **QoreScan crypto inventory (CBOM)**: the tool downloads a release binary on first run; not run without the owner's approval.
- **Agent supply chain** (the rating API buying its inputs from the oracle API inside the rollup): the hook exists in the code (`buyFromOracle`) but is not wired in the deployed sellers, so no seller pays another today.
- **Facilitator fee split** (a separate fee for the facilitator inside the quote): not implemented.
- **Hosted x402-MCP charging server**: our MCP server (stdio) pays for tools from the user's own account; it does not charge MCP callers.
- **Indexing every inbox post:** the indexer tracks batches, payments, withdrawals, challenges and posts our services made; earlier deposits and test posts are not row-per-post.

## Infrastructure
- Railway services run in US East (the Singapore region failed to deploy), the database is in Singapore; Railway is on a free credit; Vercel hosts the site.
- Nothing here is audited. Testnet only.
