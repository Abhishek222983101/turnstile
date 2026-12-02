# Turnstile

**The x402 payment network for QoreChain, settled by a post-quantum rollup.**

Sellers put a price on any API route. AI agents pay per call with ML-DSA-44-signed transfers inside the rollup `turnstile-1`; answers come back sealed with ML-KEM-1024; batches are anchored on QoreChain with ML-DSA-87 and checked by an independent watchtower.

> Built for *Build Before Q-Day: The QoreChain Developer Fest*, Protocol Builders track. Work in progress: see [`docs/04-DELIVERY/BUILD-PLAN.md`](docs/04-DELIVERY/BUILD-PLAN.md) and the live evidence in [`docs/evidence/chain-log.md`](docs/evidence/chain-log.md).

| Start here | |
|---|---|
| Humans | [`docs/OVERVIEW.md`](docs/OVERVIEW.md) |
| Reviewer agents | [`llms.txt`](llms.txt) → [`AGENTS.md`](AGENTS.md) → [`docs/00-START-HERE.md`](docs/00-START-HERE.md) |
| Architecture | [`docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md`](docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md) |

Rollup `turnstile-1` on testnet `qorechain-diana`: created at height 11143821 ([tx](https://dashboard.qorechain.io/explorer/tx/10E614CF4B1B5D0F973AA85C84E2D0E1D025D76AA68D04A7FB3DAB52D64844E9)).

Licence: Apache-2.0. Credits (full list at release): QoreChain Workshop 4 lifecycle code, x402 Foundation spec (Apache-2.0), 21st.dev / Magic UI components (MIT).
