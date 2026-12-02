---
doc: open-questions
purpose: Everything we have not verified yet. Nothing here may be stated as fact in other docs until it is closed.
status: active
last_updated: 2026-12-02
---
# Open questions (Q-xx)

Close a row by writing the answer, the evidence (file:line, tx hash or command) and the date, then move any consequence into DECISIONS.

| ID | Question | Why it matters | How to close | Blocks | Status |
|---|---|---|---|---|---|
| Q-01 | qledger-v1 tx fields in RDK 0.9.0: exact nonce rule (strictly +1?), memo field?, expiry? | `exact` replay protection; voucher = transfer at a fixed session nonce; binding quote to tx | Read `node_modules/@qorechain/rdk/dist/index.d.ts` (`QledgerTx`, `signQledgerTx`) + a local `QledgerLedger` test | F-02, F-11 | open |
| Q-02 | Does `@x402/core` 2.33 accept a `cosmos:` CAIP-2 namespace and custom scheme registration? | Interop claim (D-02) | Unit test registering our SchemeNetworkClient/Server/Facilitator | F-02, F-13 | open |
| Q-03 | QoreSeal mlkem envelope size per answer vs the 6 KiB user-post cap | Whether answers go on chain whole or as hash + off-chain body | `envelopeSize()` for 1 recipient and typical answers; measured | F-05, F-12 | open (estimate: 56 + 1,632 per recipient + plaintext [ASSUMED]) |
| Q-04 | Does `min_anchor_interval` = 100 limit how often batches can be anchored? | Batch cadence and "100% anchored" | Read multilayer params + submit 2 batches < 100 blocks apart on testnet | F-01 | open |
| Q-05 | Does the QoreX build in use sign `MsgDepositToRollup`? (FAQ: app 1.2.6 / extension 0.4.6) | F-16 | Try in browser with the owner | F-16 | open (needs owner) |
| Q-06 | Full text of the USENIX Security '26 paper's 8 facilitator rules | THREAT-MODEL mapping | Fetch the paper PDF | THREAT-MODEL | open |
| Q-07 | Voucher front-running: can a buyer spend the session nonce elsewhere before the seller redeems? | Residual risk for `batch-settlement` | Analyse nonce rule (Q-01); bound by redemption frequency; document in THREAT-MODEL | F-11 | open (residual risk to document) |
| Q-08 | Can the watchtower win the race against outside roaming watchers (who react in 5–16 s)? | M-5 / PR-04 evidence | Pre-sync + WebSocket subscription; measure on the drill | F-09 | open |
| Q-09 | How does the browser playground open a sealed answer? The demo buyer's KEM secret can't go to the browser | Honest F-15 | Options: (a) server opens with the demo buyer key and labels it so; (b) browser generates an ephemeral ML-KEM key and the seller seals to it in addition to the registry key; decide in TRD | F-15 | open |
| Q-10 | Does `@qorechain/mcp` / our MCP server pass the x402 MCP transport (`isError` + `_meta["x402/payment"]`) with a real MCP client? | F-13 claim | Test with Claude Code as the client | F-13 | open |
| Q-11 | Neon free plan: project limit (CLI reported `projects_limit: 0`) | Hosting D-07 | Try `neonctl projects create`; else ask the owner for a `DATABASE_URL` | all services | open |
| Q-12 | Railway $5 credit: enough for 5 always-on services until judging ends? | Uptime during judging | Estimate per-service usage after deploy; merge sellers into one service if needed | hosting | open |
| Q-13 | Which features does the site's checker mark Verified from our addresses (QoreSign, MCP, Solidity PQC)? | M-7 | Press "Check again" after each feature tx | M-7 | open |
| Q-14 | Is the IBC channel to Osmosis testnet open and funded for QORel today? | F-20 | Workshop 4 part 2 script dry run | F-20 | open |
| Q-15 | Does a buyer need L1 QOR at all (KEM key registration costs gas)? | "Buyer needs no L1 gas" claim | Facilitator or operator could sponsor; else buyers get faucet QOR; decide in TRD | F-03, F-05 | open |
