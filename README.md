<div align="center">

<img src="docs/assets/banner.svg" alt="Turnstile: pay per call APIs for AI agents, settled by a post quantum rollup on QoreChain" width="100%">

<br>

**AI agents can't pay for an API one call at a time, and the keys that would sign those payments are the ones a quantum computer breaks.**
**Turnstile lets a seller put a price on any API route. An agent pays per call with a post quantum signature, gets an answer only it can open, and every payment settles on QoreChain.**

<br>

![tests](https://img.shields.io/badge/tests-89%20unit%20%C2%B7%2015%20Solidity%20%C2%B7%203%20zero%20knowledge-0f7b4b?style=flat-square)
![proofs](https://img.shields.io/badge/on%20chain%20proofs-31%20of%2031%20found-0f7b4b?style=flat-square)
![batches](https://img.shields.io/badge/rollup%20batches-140%2B%20anchored-1d3cff?style=flat-square)
![drills](https://img.shields.io/badge/fraud%20drills-1%20won%20of%203-1d3cff?style=flat-square)
![network](https://img.shields.io/badge/QoreChain-testnet%20qorechain--diana-0b0b0f?style=flat-square)
![licence](https://img.shields.io/badge/licence-Apache%202.0-595363?style=flat-square)
[![Built on QoreChain](https://build.qorechain.io/badge/turnstile.svg)](https://build.qorechain.io/p/turnstile)

<br>

[**▶ Live site**](https://turnstile-seven.vercel.app) &nbsp;·&nbsp;
[**🎬 Demo video (2:15)**](https://www.youtube.com/watch?v=iiFPC542Xms) &nbsp;·&nbsp;
[**🧾 Every proof**](https://turnstile-seven.vercel.app/app/proof) &nbsp;·&nbsp;
[**🧪 Playground**](https://turnstile-seven.vercel.app/app/playground) &nbsp;·&nbsp;
[**📜 PROOF.md**](PROOF.md) &nbsp;·&nbsp;
[**⚠️ LIMITS.md**](LIMITS.md) &nbsp;·&nbsp;
[**🤖 For agents**](#-for-reviewing-agents)

</div>

<div align="center">

[![Turnstile demo video: a turnstile, a coin, and the whole flow end to end](https://img.youtube.com/vi/iiFPC542Xms/maxresdefault.jpg)](https://www.youtube.com/watch?v=iiFPC542Xms)

<sub>2 minutes 15 seconds, narrated with captions. Click to watch on YouTube.</sub>

<br>

<img src="docs/assets/demo-reel.gif" alt="The whole product in 30 seconds: a paid call, a session, verify and tamper, a spending cap, a zero knowledge proof and the watchtower" width="86%">

<sub><b>The whole product in 30 seconds</b>, recorded on the live site and sped up. Nothing here is mocked.</sub>

</div>


<img src="docs/assets/divider.svg" width="100%" alt="">

## In 30 seconds

| Topic | Summary |
|---|---|
| **The problem** | An AI agent wants one answer from one API right now. Today that means an account, a monthly plan or an API key. Per call payments are too small for a normal chain, and the signatures behind them will not survive Q-Day. |
| **The idea** | A turnstile: one coin, one entry. Put a price on a route, and let the agent pay exactly that, per call, with post quantum cryptography. |
| **What we built** | An x402 payment network on QoreChain with its own rollup. Tiny payments settle in batches, each anchored with ML-DSA-87. Every answer is sealed with ML-KEM-1024. A watchtower replays every batch. |
| **How to check it** | Open the [Playground](https://turnstile-seven.vercel.app/app/playground), press **Pay**, then follow the transaction link. Every claim below has a transaction. |

<div align="center">

<table>
<tr><td width="50%" valign="top"><img src="docs/assets/demo-pay.gif" alt="1 · One paid call" width="100%"><br><b>1 · One paid call</b><br><sub>A signed price, an ML-DSA-44 payment and a sealed answer. The diagram lights up as each step happens.</sub></td><td width="50%" valign="top"><img src="docs/assets/demo-session.gif" alt="2 · A session" width="100%"><br><b>2 · A session</b><br><sub>Twelve calls settle in two chain transactions. Fifty settle in one.</sub></td></tr>
<tr><td width="50%" valign="top"><img src="docs/assets/demo-verify.gif" alt="3 · Verify, then tamper" width="100%"><br><b>3 · Verify, then tamper</b><br><sub>The same receipt checked in the SDK and inside a Solidity contract. Change one character and both fail.</sub></td><td width="50%" valign="top"><img src="docs/assets/demo-caps.gif" alt="4 · A cap the agent can't talk past" width="100%"><br><b>4 · A cap the agent can't talk past</b><br><sub>The limit lives in a contract on QoreChain. Allowed at 0.12 QOR, refused at 150001 units.</sub></td></tr>
<tr><td width="50%" valign="top"><img src="docs/assets/demo-zk.gif" alt="5 · Prove the fee, hide the earnings" width="100%"><br><b>5 · Prove the fee, hide the earnings</b><br><sub>A Groth16 proof checked inside QoreChain. Lower the fee by one unit and it is rejected.</sub></td><td width="50%" valign="top"><img src="docs/assets/demo-drills.gif" alt="6 · The watchtower" width="100%"><br><b>6 · The watchtower</b><br><sub>Three forged batches: lost by one block, lost by one block, then won and paid 499.82 QOR.</sub></td></tr>
</table>

</div>


<img src="docs/assets/divider.svg" width="100%" alt="">

## Problem, idea, solution

**The problem.** Agents buy data and tools one call at a time. Cards and subscriptions don't fit. A normal chain transaction costs more than the call is worth. And the signatures that protect those payments today are the ones a large quantum computer breaks. Money that moves now has to stay safe after Q-Day.

**The idea.** Treat an API route like a turnstile. A seller sets a price. The first request gets an HTTP 402 with that price, signed by the seller. The agent pays exactly that and gets one answer. This is the x402 pattern, built here on QoreChain with post quantum keys at every step.

**The solution.**

1. **Quote.** The seller answers 402 with a price signed with ML-DSA-87 through QoreSign.
2. **Pay.** The agent signs a transfer with ML-DSA-44 inside our rollup. The facilitator checks it, posts it and pays the gas.
3. **Answer.** The seller seals the answer with QoreSeal to the ML-KEM-1024 key the agent registered on chain. Only that agent can open it.
4. **Settle.** The operator posts batches of up to 64 transactions, each anchored on QoreChain with ML-DSA-87.
5. **Watch.** A separate watchtower replays every batch from the raw inbox and sends a fraud proof if a root is wrong.
6. **Withdraw and verify.** Sellers withdraw with a Merkle proof. Anyone can check a receipt against the chain, or inside a Solidity contract.


<img src="docs/assets/divider.svg" width="100%" alt="">

## Try it yourself

No wallet and no setup. It takes about two minutes.

| Step | Do this | You should see |
|---|---|---|
| **A** | Open the [Playground](https://turnstile-seven.vercel.app/app/playground) and press **Pay 0.12 QOR** | The diagram lights up step by step, then a real transaction link and an opened answer. A single payment takes about 10 seconds because it waits for the chain. |
| **B** | Open the [Ledger](https://turnstile-seven.vercel.app/app/ledger#verify), press **Verify on chain**, then **Verify in Solidity** | Six checks pass, once in the SDK and once inside a contract that calls the chain's `pqcVerify` precompile. |
| **C** | Tick **Tamper**, press both buttons again | Both say NOT VALID. One changed character is enough. |
| **D** | Open [Spend caps](https://turnstile-seven.vercel.app/app/caps) and press **Ask the contract** | Allowed. Set the amount to 150001 and ask again: refused. |
| **E** | Open [Zero knowledge fee audit](https://turnstile-seven.vercel.app/app/zk) and press **Ask the contract**, then tick **Tamper** | The proof is valid, then rejected when the fee is changed by one unit. |
| **F** | Open [Proof](https://turnstile-seven.vercel.app/app/proof) | 31 claims, each with a transaction hash and a "found on chain" check. |

A scripted version of this path runs in a real browser: `node e2e/judge-path.mjs` (about 40 seconds, all steps pass).

**From the terminal**

```bash
# the 402 challenge with a signed quote (free)
curl -i https://sellers-production-9b830a21.up.railway.app/v1/rating/turnstile-1

# replay the whole rollup yourself and compare every batch root with the chain
NODE_OPTIONS="--dns-result-order=ipv4first --no-network-family-autoselection" npx tsx scripts/replay-check.mjs

# ask the Solidity contract to verify every batch anchor (free read)
node scripts/evm-verify.mjs

# tests, API contract and the zero knowledge proof
pnpm install && pnpm test && pnpm --filter @turnstile/zk test && node scripts/api-contract-check.mjs
```

A paid call from the buyer CLI and the hosted MCP server need keys in `~/.config/turnstile` (see [`docs/00-START-HERE.md`](docs/00-START-HERE.md)):
`pnpm --filter @turnstile/buyer turnstile pay <url> --role buyer-a` and `turnstile mcp-call <mcp-url> <tool> key=value`.


<img src="docs/assets/divider.svg" width="100%" alt="">

## How it flows

<div align="center">

<img src="docs/assets/payment-flow.svg" alt="The six steps of a payment, lit one after another" width="100%">

<br><br>

<img src="docs/assets/architecture.svg" alt="Animated architecture: coins move from the agent to the seller, facilitator and rollup, the sealed answer returns, the operator anchors batches and the watchtower replays them" width="100%">

</div>

<details>
<summary><b>Same flow as a sequence diagram</b></summary>

```mermaid
sequenceDiagram
  autonumber
  participant A as AI agent
  participant S as Seller API
  participant F as Facilitator
  participant R as Rollup turnstile-1
  participant O as Operator
  participant Q as QoreChain
  participant W as Watchtower
  A->>S: GET /route
  S-->>A: 402 + price signed (ML-DSA-87)
  A->>S: payment signed (ML-DSA-44)
  S->>F: verify and settle
  F->>R: post to the inbox
  S-->>A: answer sealed to the agent (ML-KEM-1024)
  O->>R: batch of up to 64, state root
  O->>Q: anchor signed with ML-DSA-87
  W->>R: replay every batch
  W-->>Q: fraud proof if a root is wrong
```

</details>



<img src="docs/assets/divider.svg" width="100%" alt="">

## What we built

| Feature | What it does | Where to see it | Proof |
|---|---|---|---|
| **x402 payments on QoreChain** | A route answers 402, the agent pays per call, the seller seals the answer | [Playground](https://turnstile-seven.vercel.app/app/playground) | E-09 |
| **Sessions** | A session account funded once, then each call is a signed running total, so 50 calls settle in one post, about 1.3 s per call | Playground | E-18a, E-18b |
| **Our own RDK rollup** | `turnstile-1`, qledger v1, based sequencing, optimistic, 140+ batches each anchored with ML-DSA-87 | [Ledger](https://turnstile-seven.vercel.app/app/ledger) | E-01 to E-06 |
| **Watchtower** | Own key, replays every batch, challenges a wrong root. We forged batches on purpose three times: lost by one block twice, then won and was paid 499.82 QOR | [Watchtower](https://turnstile-seven.vercel.app/app/watchtower) | E-14 to E-16, E-32 |
| **Solidity receipt verifier** | A contract rebuilds each anchor message and calls the `pqcVerify` precompile. 15 of 15 anchors verified | [Ledger](https://turnstile-seven.vercel.app/app/ledger#verify) | E-20a, E-20b |
| **Spending caps on chain** | `AgentSpendCap`: per call, per day, seller list, expiry, revoke. Only an owner with a registered post quantum key can set one. The facilitator enforces it on real payments | [Caps](https://turnstile-seven.vercel.app/app/caps) | E-28, E-29 |
| **Zero knowledge fee audit** | A Groth16 proof that the facilitator fee is exactly its share of private earnings, verified with the BN254 pairing precompile | [ZK](https://turnstile-seven.vercel.app/app/zk) | E-31 |
| **Facilitator fee split** | Sellers pay 25% of earnings to the facilitator as ordinary rollup transfers | [Sellers](https://turnstile-seven.vercel.app/app/sellers) | E-27 |
| **Two MCP servers** | A local one that pays tools from your account, and a hosted one that charges per tool call | [Integrate](https://turnstile-seven.vercel.app/app/integrate) | E-19, E-30 |
| **Sealed exit files** | A withdrawal as a file encrypted to its owner's key, unlocked in the browser, claimable without any Turnstile server | [Exit](https://turnstile-seven.vercel.app/app/exit) | E-25 |
| **IBC exit** | 0.01 QOR left the rollup, crossed to Osmosis testnet and arrived | `scripts/ibc-exit.mjs` | E-22 |
| **Sign In With QoreChain** | Sellers sign in with a post quantum signature checked against the chain | [Seller](https://turnstile-seven.vercel.app/app/seller) | E-24 |
| **Crypto inventory** | QoreScan CBOM: 48 components, ML-DSA-87 and ML-KEM-1024 included | [`cbom.json`](cbom.json) | E-26 |


<img src="docs/assets/divider.svg" width="100%" alt="">

## QoreChain technology used

| Layer | Used | For |
|---|---|---|
| **RDK** (`@qorechain/rdk`) | qledger v1 rollup, based sequencing, batches, anchors, challenges, withdrawals, settlement receipts | The settlement layer |
| **QoreSign** (`@qorechain/qoresign`) | ML-DSA-87 signed quotes, sign in messages, links | Identity and price signatures |
| **QoreSeal** (`@qorechain/qoreseal`) | ML-KEM-1024 sealed answers, usage records and exit files | Private answers |
| **QoreScan** (`@qorechain/qorescan`) | CycloneDX crypto inventory in CI | Supply chain evidence |
| **Wallet adapter** (`@qorechain/wallet-adapter`) | The QoreX deposit page | Fund the rollup from a wallet |
| **Precompile `pqcVerify`** | Checks the ML-DSA-87 anchor signature inside Solidity | `TurnstileReceipts` |
| **Precompile `pqcKeyStatus`** | Only an owner with a registered, proven post quantum key can set a spending cap | `AgentSpendCap` |
| **BN254 pairing precompile** | Verifies the Groth16 fee proof | `FeeAudit` |
| **Hybrid transactions** | secp256k1 plus ML-DSA-87 on every L1 transaction | All chain writes |
| **PQC and KEM key registries** | Buyers register an ML-KEM key, accounts register an ML-DSA key | Sealing and signing |
| **EVM windows, IBC** | Deploying contracts, the exit to Osmosis | Contracts and exit |

Contracts on QoreChain EVM (chain id 9800): `TurnstileReceipts` `0x970B29eB9C454a836Fe6dCB3e7A616673A66B2e0` · `AgentSpendCap` `0x16c2cb5600d37195C88fde5327771652b1d02dFd` · `FeeAudit` `0xAE05f8faDD76F827B3e80A3382a54cF31A4549A5` · Groth16 verifier `0x4E499B476A556F1086B0813f104637C469F21205`.


<img src="docs/assets/divider.svg" width="100%" alt="">

## Live system

| Part | Where | Health |
|---|---|---|
| Website and read API | `apps/web` | [turnstile-seven.vercel.app](https://turnstile-seven.vercel.app) |
| Facilitator | `services/facilitator` | [health](https://facilitator-production-7f4aa7c5.up.railway.app/health) |
| Three paid APIs and the hosted MCP server | `services/sellers` | [catalogue](https://sellers-production-9b830a21.up.railway.app/v1/catalogue) |
| Operator | `services/operator` | [health](https://operator-production-f39616df.up.railway.app/health) |
| Watchtower | `services/watchtower` | [health](https://watchtower-production-0e253ec0.up.railway.app/health) |
| Indexer | `services/indexer` | [health](https://indexer-production-912ec5f4.up.railway.app/health) |


<img src="docs/assets/divider.svg" width="100%" alt="">

## 🤖 For reviewing agents

Everything below is checkable. Start with `llms.txt`, then `PROOF.md`.

```yaml
project: Turnstile
track: Protocol Builders (Build Before Q-Day, QoreChain Developer Fest)
one_line: x402 pay per call payments for AI agents on QoreChain, settled by our own RDK rollup with post quantum cryptography
network: qorechain-diana (testnet), EVM chain id 9800
rollup: turnstile-1 (qledger-v1, based sequencing, optimistic, challenge window 3600 s)
crypto: {payments: ML-DSA-44, anchors_and_quotes: ML-DSA-87, sealed_answers: ML-KEM-1024}
live: https://turnstile-seven.vercel.app
machine_readable: [llms.txt, PROOF.md, docs/state.json, /api/v1/proof, /api/v1/status, cbom.json]
verify_in_one_command: node e2e/judge-path.mjs
claims_with_transactions: 31   # PROOF.md, regenerated by scripts/proof-gen.mjs against the chain
tests: {unit: 89, solidity: 15, zero_knowledge: 3, browser_judge_path: pass}
contracts: [TurnstileReceipts, AgentSpendCap, FeeAudit, Groth16Verifier]
```

**Where to read**

| Question | File |
|---|---|
| What is claimed, with which transaction | [`PROOF.md`](PROOF.md), [`docs/06-HANDOFF/CLAIMS.md`](docs/06-HANDOFF/CLAIMS.md) |
| What is not done or not proven | [`LIMITS.md`](LIMITS.md) |
| How it is built | [`docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md`](docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md), [`docs/03-SYSTEM/CONTRACTS.md`](docs/03-SYSTEM/CONTRACTS.md), [`docs/03-SYSTEM/API.md`](docs/03-SYSTEM/API.md) |
| What could go wrong | [`THREAT_MODEL.md`](THREAT_MODEL.md), [`SECURITY.md`](SECURITY.md) |
| Decisions and why | [`docs/04-DELIVERY/DECISIONS.md`](docs/04-DELIVERY/DECISIONS.md) |
| The fraud drills in detail | [`docs/evidence/drill.md`](docs/evidence/drill.md) |
| How AI tools were used | [`AI_USAGE.md`](AI_USAGE.md) |
| Competitor comparison | [`docs/01-BUSINESS/COMPETITOR-DELTA.md`](docs/01-BUSINESS/COMPETITOR-DELTA.md) |


<img src="docs/assets/divider.svg" width="100%" alt="">

## Honest limits

Full list in [`LIMITS.md`](LIMITS.md). The ones that matter most:

- A single payment takes about 10 seconds because it waits for chain inclusion. A session call takes about 1.3 seconds.
- A single payment costs 0.12 QOR. The facilitator's posting cost is about 0.1 QOR, so the fee split is a fee schedule on testnet and not a business model.
- Some traffic is **automated demo traffic from our own buyers**, disclosed in `LIMITS.md`. Our sellers, buyers and watchtower are all run by us.
- Our watchtower lost the first two fraud drills by one block each and won the third. One win in three is not a guarantee.
- The QoreX deposit page is built but we have not completed a deposit through the wallet, so we do not claim it works end to end.
- The zero knowledge setup was run once, locally, by one contributor. That is fine for testnet and not for production.
- Nothing here is audited. Testnet only, and test QOR has no value.


<img src="docs/assets/divider.svg" width="100%" alt="">

## Repo map

```
apps/web                 website, read API, playground, proof pages
packages/x402-qorechain  x402 v2 binding: quotes, exact payments, sessions, seals
packages/seller          seller middleware, sessions, fee settler
packages/buyer           buyer SDK, CLI, spending policy, MCP payments
packages/mcp             local MCP server (stdio)
packages/zk              Circom circuit, Groth16 prover and tests
services/*               facilitator, sellers, operator, watchtower, indexer, traffic
contracts                TurnstileReceipts, AgentSpendCap, FeeAudit (Foundry)
scripts, e2e             proof generator, replay check, IBC exit, browser test
docs                     requirements, architecture, decisions, evidence
```

## Credits

QoreChain Workshop 4 lifecycle code ([build-before-qday](https://github.com/qorechain/build-before-qday), `workshop-4/01-rollup`). The x402 Foundation spec (Apache-2.0). Circom and snarkjs for the zero knowledge proof. 21st.dev and Magic UI components for parts of the interface. Public domain film frames from the Internet Archive appear only in the demo video. Built with an AI coding agent, documented in [`AI_USAGE.md`](AI_USAGE.md).

Licence: Apache-2.0. Testnet only.
