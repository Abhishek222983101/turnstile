---
doc: scenarios
purpose: What-if scenarios with the planned response, so nobody improvises under deadline pressure.
status: active
last_updated: 2026-12-02
---
# What-if scenarios

| ID | Scenario | Signal | Response | Owner |
|---|---|---|---|---|
| SC-01 | Funding is late | operator balance < 12,200 QOR | Build P1 code against a local `QledgerLedger`; create the rollup the minute funds land; tell the owner the cost in hours | Abhishek |
| SC-02 | `createRollup` refused | non-zero code | Decode with `decodeRdkTxError`; check stake, PQC key registration (pqc code 8 → register first), rollup id taken → `turnstile-2` + DECISIONS entry | agent |
| SC-03 | Batches not anchored | anchors < batches | Check `min_anchor_interval` (Q-04); slow the batch cadence; never claim 100% unless true | agent |
| SC-04 | Outside watcher wins our drill challenge | challenge tx from another address | Record it honestly: our detection height/time vs theirs. No second drill without the owner's OK (it costs another 1,000 bond) | agent |
| SC-05 | Withdrawal refused | non-zero code | Check the batch is final (3,600 s), proof against the right state root, no prior withdrawal; never retry blindly | agent |
| SC-06 | `@x402/core` rejects `cosmos:` (Q-02) | unit test fails | Keep the x402 v2 wire format and our own types; state "x402 v2 compatible format; core registration pending" in LIMITS | agent |
| SC-07 | Envelope too big for one inbox post (Q-03) | > 6 KiB | Post the envelope hash + metadata on chain, return the body directly; sealed usage records stay small | agent |
| SC-08 | Railway credit runs out | services stop | Merge sellers + facilitator into one service; watchtower and operator stay separate (independence matters) | Abhishek |
| SC-09 | Neon unavailable | DB errors | Services keep running from chain state; the web app reads the chain through the proxy with cached data; banner shows "live data delayed" | agent |
| SC-10 | Public demo abused | caps hit repeatedly | Caps already bound spend (D-13); lower `DEMO_DAILY_CAP_UQOR`; never raise without the owner | agent |
| SC-11 | QoreX can't sign the deposit (Q-05) | QoreX error | Drop F-16 from the claim; keep the code path behind a flag; LIMITS entry | agent |
| SC-12 | Out of time at 21:00 IST | P1 not green | Cut in order: P3 → IBC → SIWQ → Solidity; video and submission start at 21:00 regardless | Abhishek |
| SC-13 | A key leaks (printed, committed) | secret scanner hit / visible in a log | Stop; rotate that role (new key, move funds); purge from history before the repo goes public; note in SECURITY | Abhishek |
| SC-14 | Chain REST rate-limited | 429s | Back off; the indexer uses RPC + WebSocket; ≤1 req/s per process to REST | agent |
| SC-15 | Judge opens the site after the hackathon and services are down | 5xx | The landing and proof pages are static or cached and still show the numbers with links; README says which services are live until when | Abhishek |
