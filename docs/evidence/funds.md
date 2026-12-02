---
doc: evidence-funds
purpose: Every QOR movement for Turnstile, with the transaction that proves it (testnet qorechain-diana).
status: active
last_updated: 2026-12-02
---
# Funds ledger
Explorer: `https://dashboard.qorechain.io/explorer/tx/<hash>`

| When (IST, 2 Dec) | From → to | Amount | Transaction |
|---|---|---|---|
| 16:52 | owner → operator qor14hk7…zy49p | 14,000 QOR | E7F4CAEE2F1A112C3E3FA51B19A7324CD92A7F2C34078952B60BC37BE52DC295 |
| 16:53 | operator → rollup escrow (createRollup `turnstile-1`, 1% burned) | 10,000 QOR | 10E614CF4B1B5D0F973AA85C84E2D0E1D025D76AA68D04A7FB3DAB52D64844E9 |
| 16:53 | operator → submitter bond | 1,000 QOR | 3EE6A4611CD3C5E2E9B8BC8DCAB3FEC7472D79E69C3A372C9806D36E852B1D44 |
| 16:55 | operator → watchtower 50, facilitator 60, 3 sellers 10 each, 2 buyers 15 each (one hybrid-signed tx) | 170 QOR | EA6CDA3D34888559E85E0F79C111C391619D0920DE15C8F454613702AA75A852 |
| 16:55 | operator → rollup deposits for buyer-a, buyer-b | 5 + 5 QOR | A969249004508695A57A18D6A6BF4354395EDA2E5F55CB7370731B9EAB261EB8 · 96C39969EDF9494A2F31AE6A9BBBB8742D66E01424E2DE6BF95BAAC91870D08C |

No layer stake was charged: `createRollup` made layer `turnstile-1` itself [OBSERVED].
