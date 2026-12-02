---
doc: video-features
purpose: Every feature the video can show, where it lives on the site, and the proof behind it. The script may only use rows from this table.
status: active
last_updated: 2026-12-03
---
# What we built (plain words) and where to see it

| # | Feature (plain words) | Page / action | Proof |
|---|---|---|---|
| 1 | One paid API call: 402 with a signed price → ML-DSA-44 payment → on-chain post → answer sealed with ML-KEM-1024 | `/app/playground` → Pay | E-09, live tx link on screen |
| 2 | Sessions: many cheap calls, about 1 s each, 50 settle in one post | `/app/playground` → session section → Run 12 calls | E-17/E-18 |
| 3 | Every batch anchored with ML-DSA-87; receipt verified on chain and in Solidity (pqcVerify precompile); tamper fails | `/app/ledger#verify` → Verify on chain, Verify in Solidity, Tamper | E-20, E-20a |
| 4 | On-chain spend cap for agents (owner needs a registered PQ key); revoke → refused, set → passes | `/app/caps` → Ask the contract | E-28, E-29 |
| 5 | Zero-knowledge fee proof (Groth16) verified by a contract on QoreChain; tamper fails | `/app/zk` → Ask the contract, Tamper | E-31 |
| 6 | Facilitator fee split paid as rollup transfers | `/app/sellers` → Facilitator fee split | E-27 |
| 7 | Watchtower: three drills, lost twice by one block, won the third, paid 499.82 QOR | `/app/watchtower`, `docs/evidence/drill.md` | E-32 |
| 8 | Hosted MCP server that charges per tool call | `/app/integrate` → Charge MCP callers | E-30 |
| 9 | Exit files sealed to the owner, unlocked in the browser; IBC exit to Osmosis | `/app/exit`, E-22 | E-22 |
| 10 | Every claim with a transaction | `/app/proof` | 31 rows, all found |
