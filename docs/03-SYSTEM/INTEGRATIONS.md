---
doc: integrations
purpose: Every external service and library Turnstile depends on: what for, limits, who owns the credential, and what happens when it fails.
status: active
last_updated: 2026-12-02
reads_with: [TRD.md, CANON.md]
---
# Integrations

| Service / library | Purpose | Limits we design for | Credential (owner) | Failure mode → our behaviour |
|---|---|---|---|---|
| **QoreChain REST** `https://api-testnet.qore.host` | Reads: params, balances, rollup, batches, inbox, KEM/PQC registry | Rate-limited [OBSERVED 429s at high rates]; **no CORS headers** | none | Retries with backoff (max 5, jitter); browser reads go through `apps/web` proxy; indexer pauses and resumes from `chain_cursor` |
| **QoreChain RPC** `https://rpc-testnet.qore.host` | Broadcast, tx search, WebSocket new-block subscription (watchtower) | WebSocket can drop | none | Watchtower falls back to 1 s REST polling and logs a `lag` event; reconnect with backoff |
| **QoreChain EVM** `https://evm-testnet.qore.host` (chain id 9800) | `ReceiptVerifier` contract, PQC precompile calls | gas in QOR | deployer key (operator role) | On failure, CLI/browser verification still work; EVM check shown as unavailable |
| `@qorechain/rdk@0.9.0` | Rollup lifecycle, qledger tx/ledger, receipts, watchtower helpers | — (library) | — | Pinned exactly; `transitionRootValidator` not used (known issue reported by other teams) |
| `@qorechain/qoreseal@0.1.0` | ML-KEM-1024 sealed answers | envelope sizes in TRD §10.8 | — | If the buyer has no KEM key on chain, verify fails with `buyer_no_kem_key` (TRD V10) and the 402 body links to `turnstile register-kem` |
| `@qorechain/qoresign@0.2.0` | ML-DSA-87 message signing for quotes, responses, SIWQ | — | seller keys | Quote verification failure → client refuses to pay |
| `@x402/core@2.33.0` (+ `@x402/mcp@2.33.0`) | Standard x402 v2 types, schemas, client/server/facilitator plumbing; MCP transport | Apache-2.0 | — | Our scheme implementations plug into its interfaces (TRD §11) |
| **Neon** Postgres | Mirror + off-chain state | Free plan: compute autosuspends when idle (cold start ~0.5–1 s) [ASSUMED from Neon docs], storage cap per project | owner's Neon account; `DATABASE_URL` in Railway + Vercel env | Services retry connect; public pages show last-known data with "as of" time |
| **Railway** | Hosts facilitator, operator, watchtower, indexer, sellers | owner's personal account, $5 trial credit → keep services small (512 MB) | owner | Restart policy on failure; `/health` checks; if credit runs out, the chain keeps all state and the mirror rebuilds after redeploy |
| **Vercel** | Hosts `apps/web` | Hobby plan limits (function duration) | owner | Static pages still serve; API routes degrade to "chain unreachable" banners |
| **Sentry** (optional) | Error tracking for web + services | free plan quota | owner (`SENTRY_DSN`) | Off when unset; logs still go to stdout (Railway logs) |
| **21st.dev** components | Landing UI blocks (via the NiryatIQ shell) | CLI credits per login | owner | Components vendored into the repo; no runtime dependency |
| **QoreX** browser wallet | Buyer deposits L1 → L2 from the browser, SIWQ sign-in | user-installed extension | the user | Deposit page also shows the CLI command |
| GitHub Actions | CI (`pnpm verify`, `forge test`, secret scan) | free minutes | owner | — |
