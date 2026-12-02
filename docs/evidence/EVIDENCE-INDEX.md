---
doc: evidence-index
purpose: The single list of evidence IDs (E-xx). Every doc cites these numbers; `scripts/proof-gen.mjs` resolves each to a link in the repo-root PROOF.md.
status: active
last_updated: 2026-12-02
---
# Evidence index (E-xx)

Source of truth for numbering. BUILD-PLAN produces them, COVERAGE and CLAIMS cite them, PROOF.md shows them.
Kind: **tx** = QoreChain tx hash · **list** = query result (count) · **file** = file in the repo · **shot** = screenshot in `docs/screens/` · **log** = service log excerpt in `docs/evidence/`.

| E | What | Kind | Produced in | Cited by | Value |
|---|---|---|---|---|---|
| E-01 | `createRollup turnstile-1` | tx | P0.1 | PR-01, C-01 | 10E614CF4B1B5D0F973AA85C84E2D0E1D025D76AA68D04A7FB3DAB52D64844E9 |
| E-02 | submitter bond 1,000 QOR | tx | P0.1 | A02 | 3EE6A4611CD3C5E2E9B8BC8DCAB3FEC7472D79E69C3A372C9806D36E852B1D44 |
| E-03 | `MsgRegisterKEMKey` for every role | tx ×8 | P1.1 | PR-05, C-05 | |
| E-04 | L1 → L2 deposits | tx | P0.1 / P1.1 | A01 | A969249004508695A57A18D6A6BF4354395EDA2E5F55CB7370731B9EAB261EB8 · 96C39969EDF9494A2F31AE6A9BBBB8742D66E01424E2DE6BF95BAAC91870D08C |
| E-05 | first L2 transfers posted | tx | P0.1 | — | 039429801A81A0C6BFAB5D6A133915B51C09721F436DCE305804C4485BC3421C · EB9FAA67DC75A041C1AC85957D3B491D7310F36D81BDE9204907A32915F7023B |
| E-06 | first anchored batch (batch 0) | tx | P0.1 | PR-01 | 1B46582CE1B0C72FD20952E6F951C49CB900E2DE1FD43250C6849B7997AAF69F |
| E-07 | public repo URL + first green CI run | link | P0.2 | A05 | |
| E-08 | Railway `/health` URLs (all 200) | link | P0.2 | A06 | |
| E-09 | first x402 paid call (`exact`): facilitator's `MsgPostRollupData` | tx | P1.4 | C-03, A08 | |
| E-10 | sealed usage record on chain (or its hash in a receipt, if the P1.1 spike says posts must be qledger txs) | tx / file | P1.4 | PR-05, C-05 | |
| E-11 | withdrawals executed (≥10, ≥3 non-operator accounts) | tx list | P2.2 | PR-02, C-06 | |
| E-12 | refused replay of a withdrawal proof | tx (failed) | P2.2 | PR-02, C-06 | |
| E-13 | settlement receipt files `receipts/*.json` | file | P2.3 | PR-03, C-07 | |
| E-14 | drill batch (flipped state root) | tx | P3.3 | PR-04, C-08 | |
| E-15 | our watchtower's `challengeBatch` | tx | P3.3 | PR-04, C-08 | |
| E-16 | operator re-bond after the drill | tx | P3.3 | PR-04 | |
| E-17 | watchtower detection log for other qledger rollups | log | P3.4 | — | |
| E-18 | session: 50 calls redeemed in one post + equivocation test | tx + test | P4.1 | A15 | |
| E-19 | MCP client paid a tool | tx + log | P4.2 | A16 | |
| E-20 | Solidity `ReceiptVerifier` deploy + `eth_call` verify | tx | P7.1 | PR-03 (F-18) | |
| E-21 | QoreX browser deposit | tx | P7.2 | — | |
| E-22 | SIWQ seller login | log | P7.3 | — | |
| E-23 | IBC cash-out | tx | P7.4 | — | |
| E-24 | batch list: count and % anchored (must be 100%) | list | P2.1 → P8.1 | PR-01, C-02 | |
| E-25 | `/app/ledger` verify: VALID and NOT VALID (tamper) screenshots | shot | P6.4 | PR-03, C-07 | |
| E-26 | watchtower sync + replay log (lag, roots matched) | log | P3.1 | PR-04, C-08 | |
| E-27 | wrong-key open test (sealed answer refuses a different KEM key) | test | P1.4 | PR-05, C-05 | |
| E-28 | `THREAT_MODEL.md` + the tests it links | file | P8.2 | PR-06 | |
| E-18 | 50 voucher calls settled by one redemption (funding 73B661F2…, redemption 7C59A7BA…) | tx | P4.1 | PR-08, C-09 | **done** 19:33 IST |
| E-19 | MCP client paid tools over stdio; redeemed on exit (0623B6C7…) | tx | P4.2 | PR-09 | **done** 19:40 IST |

## 3 Dec 2026
| ID | What | Proof |
|---|---|---|
| E-27 | Facilitator fee split, 3 seller transfers | tx `028DB213…99C77`, `880999EC…024D`, `88C46432…C6A1`; facilitator rollup account balance 1,653,500 uqor |
| E-28 | `AgentSpendCap` deployed | EVM tx `0x0781630b…bdac3`, contract `0x16c2cb5600d37195C88fde5327771652b1d02dFd` |
| E-29 | Cap enforced: revoke → payment refused (`cap_revoked`) → set again → payment passes | EVM txs `0x117faba5…`, `0xaec28a9a…`; policy set `0x0b22a751…` |
| E-30 | Hosted MCP paid tool call | tx `81359A7A…6D28` |
| E-31 | ZK fee proof verified in Solidity and recorded | EVM tx `0xb477295f…c50c` (300,404 gas); contracts `0x4E499B47…1205`, `0xAE05f8fa…49A5`; `docs/evidence/zk-fee-proof.json` |
| — | Sealed exit file opened with the right key only, 8 checks valid | `receipts/exit-sealed-75-42.json`, `node scripts/claim.mjs … --verify-only --owner seller-pqready` |
| — | Watchtower dry run on real data: replay from memory 49 ms + proof build and decision 251 ms = 0.3 s | `node scripts/watch-bench.mjs` |
| E-32 | Drill 3: our watchtower's challenge won (block 11167889, other watcher 11167890), reward 499.82 QOR | tx `9DCFAF0B…4634C`, drill batch `B53D1DDD…B9FD2` |
