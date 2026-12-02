---
doc: project-page
purpose: Exactly what to enter on the build.qorechain.io project page for Turnstile. Copy and paste; tick only what is listed.
status: active
last_updated: 2026-12-03
---
# Project page (build.qorechain.io → My space → Turnstile → Edit)

| Field | Value |
|---|---|
| Name | Turnstile |
| Category | Protocol Builders |
| Tagline | x402 pay-per-call APIs for AI agents, settled by a post-quantum rollup on QoreChain |
| Repository | https://github.com/Abhishek222983101/turnstile |
| Demo | https://turnstile-seven.vercel.app |
| Video | (paste the link after recording; script: docs/06-HANDOFF/VIDEO-SCRIPT.md) |
| Cover image | `apps/web/public/cover.png` (1920×1080) |
| Regional | India · Special awards: AI-Native, Quantum Campus |

**Testnet addresses** (the form accepts 5, one per line):
```
qor14hk7glhlegyyhl3lszwyp82jyuvl8a7aszy49p
qor19zm77w2lndkdy0lupj7uvyz466vqngz828ksdy
qor1jj5lj3cvjhccsses383088faanajgf6a5mlhsh
qor1auezlu066x7eqqa6zdnjhpylfxlsvxlp05yamh
qor1q8dh6c536cas2zcfhg3pwz27fv4yqq5aqfn0gp
```
operator · watchtower · EVM deployer · seller-rating · buyer-a (sent the IBC transfer). The EVM contract `0x970B29eB9C454a836Fe6dCB3e7A616673A66B2e0` and its deployer `0x94A9F9470C95f188433089e2F39D3DeCFb24275d` (qor1jj5lj3cvjhccsses383088faanajgf6a5mlhsh) are in the description and README; the rest of our accounts are listed in `PROOF.md` and `docs/03-SYSTEM/CANON.md`.

**Kits to tick (all imported and used):** RDK · QoreSeal · QoreSign · QoreScan (cbom.json, CI) · wallet-adapter (the QoreX deposit page). Do **not** tick the MCP kit or create-qorechain-dapp (not used).

**Network features to tick (each has a transaction from a listed address):** RDK rollup · hybrid secp256k1 + ML-DSA-87 transactions · PQC key registration · ML-KEM key registry. Solidity PQC verify is checked by hand: it is explained in the README and `contracts/`.

**Description (paste):**
Turnstile lets a seller put a price on any API and lets an AI agent pay per call, with post-quantum cryptography end to end. It speaks x402 v2 on QoreChain. A call returns HTTP 402 with a quote signed with ML-DSA-87; the agent pays with an ML-DSA-44 signature inside our RDK rollup (turnstile-1); the answer comes back sealed with ML-KEM-1024. For many cheap calls an agent opens a session: 50 voucher calls settle in one on-chain post. The operator batches payments with ML-DSA-87 anchors, an independent watchtower replays every batch, and anyone can verify a settlement receipt on chain, in the CLI, and in a Solidity contract that calls the chain's pqcVerify precompile (contract 0x970B29eB…B2e0). It includes three paid APIs, a buyer SDK with spending limits, and an MCP server so assistants can pay for tools. The site shows every number live with its transaction; LIMITS.md says what is automated and what is not.

**How it's made (paste):**
TypeScript monorepo: x402 binding, seller middleware, buyer SDK/CLI, facilitator, sellers, operator, watchtower and indexer (Hono on Railway), Next.js 16 site on Vercel, Neon Postgres, Foundry contract on QoreChain's EVM. QoreChain parts: RDK (qledger-v1 rollup, batches, withdrawals, receipts), QoreSeal (ML-KEM), QoreSign (ML-DSA-87 quotes and links), the PQC and KEM registries, and the pqcVerify precompile. Built with Claude Code; see AI_USAGE.md.

**Add to the end of the description (paste):** Also live: a facilitator fee that sellers pay as rollup transfers; an on-chain spending cap for agents (a Solidity contract that only an owner with a registered ML-DSA-87 key can set, enforced on every payment); a hosted MCP server that charges per tool call; sealed exit files you can unlock in the browser; and a zero-knowledge (Groth16) proof that a fee is exactly its share of private earnings, verified by a Solidity contract on QoreChain with the BN254 pairing precompile.

**Add to the end of "How it's made" (paste):** Circom 2 + snarkjs for the fee proof (`packages/zk`), Foundry contracts `AgentSpendCap`, `FeeAudit` and `TurnstileReceipts` on QoreChain's EVM (0x16c2cb5600d37195C88fde5327771652b1d02dFd, 0xAE05f8faDD76F827B3e80A3382a54cF31A4549A5, 0x970B29eB9C454a836Fe6dCB3e7A616673A66B2e0), the MCP TypeScript SDK for the stdio server and a hand-written stateless JSON-RPC endpoint for the hosted one.

After saving, press **Check again**.

Demo video (2:15, unlisted): https://www.youtube.com/watch?v=iiFPC542Xms


## As saved on 3 Dec 05:20 IST
Kits verified on the public page: RDK, QoreSeal, QoreSign, QoreScan, Wallet adapter. Network features verified: EVM window, hybrid ML-DSA-87 transactions, IBC, PQC key registration, QoreScan, QoreSeal and the key registry, RDK rollup. Declared: Sign In With QoreChain, Solidity PQC key status, Solidity PQC signature check. Video: https://youtu.be/iiFPC542Xms
