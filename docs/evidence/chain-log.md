---
doc: evidence-chain-log
purpose: Raw on-chain milestones in order; scripts/proof-gen turns these into PROOF.md (E-xx).
status: active
last_updated: 2026-12-02
---
| When (IST) | Event | Height | Transaction |
|---|---|---|---|
| 16:53 | rollup `turnstile-1` created (optimistic, based, qledger-v1, window 3,600 s, escrow 9,900 QOR) | 11143821 | 10E614CF4B1B5D0F973AA85C84E2D0E1D025D76AA68D04A7FB3DAB52D64844E9 |
| 16:53 | operator bonded as submitter (1,000 QOR) | 11143824 | 3EE6A4611CD3C5E2E9B8BC8DCAB3FEC7472D79E69C3A372C9806D36E852B1D44 |
| 16:55 | L2: buyer-a pays seller-rating 0.05 QOR (ML-DSA-44 qledger transfer, nonce 0) | 11143900 | 039429801A81A0C6BFAB5D6A133915B51C09721F436DCE305804C4485BC3421C |
| 16:55 | L2: buyer-a withdraws 0.5 QOR to qor1q8dh…0gp (nonce 1) | 11143903 | EB9FAA67DC75A041C1AC85957D3B491D7310F36D81BDE9204907A32915F7023B |
| 16:56 | batch 0: 4 entries, 1 withdrawal, state root signed ML-DSA-87 | 11143929 | 1B46582CE1B0C72FD20952E6F951C49CB900E2DE1FD43250C6849B7997AAF69F |
| 17:57 | E-11: first withdrawal executed — buyer-a 0.5 QOR to qor1q8dh…0gp, batch 0, Merkle proof, after the 3,600 s window | 11146478 | 3F164F4E7A7CF8213945BC7FFFB1574FC2A017D0B9B5685CA85C47E4E2AAC80C |
| 17:57 | E-12: same proof replayed — **refused** by the chain (`withdrawal already done`, code 28) | 11146481 | 39F58707BB6A6EB50AF40ADC8ADAB7C7956682AC73B6F0E47196AC7264DFF827 |
| 18:04 | batch 1: 15 entries (spikes + sealed record), ML-DSA-87 anchor seen (4,627-byte signature) | 11146647 | 70B6FB7C52B415CD309F64351027297E6720A0043F351445EDC9F01D8D4A8ED7 |
| 18:20 | E-09: first x402 paid call, 0.05 QOR buyer-a → seller-rating, inbox seq 20 | — | 69D7211EBF5A99DC309276E802C43202E4E6514C1A96C85C1536EB502AB79C67 |
| 18:42 | E-14: drill batch 4 (flipped root) | 11148306 | D6F1463C0549BC524B2A48CF25DC95CDE41C7BFF9F6CD4F8A012B5798A73EBAF |
| 18:42 | batch 4 rejected by a third-party challenge | 11148307 | 32340585FEDBD730DAA3DDED1F96B2B47BFB2FE5EF436ABD71F2CA10BF19E580 |
| 18:42 | E-15: our watchtower's challenge (detected 1.8 s; lost the race by about one block) | — | C3AA7796FC7A727614E02365C7BEC902D92E3450312E17F483827CAB20B5EEBE |
| 18:44 | E-16: operator re-bond 1,000 QOR | 11148354 | B093CE2B7993945BBED64C53A710F6C4A9B5DFB3691AC43B3E5E910640ADC488 |
| 18:44 | batch 4 re-submitted honestly, anchored | 11148356 | B61DC3EAFA991406473B165F185C8C6DE480537DBC582C7639C9351E8580011B |
| 19:32 | E-18a: session funded (0.2 QOR to a fresh session account) | — | 73B661F296428432856815949226AC944DEE1DEBC63D59425466056E84FBCCB5 |
| 19:33 | E-18b: 50 voucher calls settled by one redemption (0.1 QOR), session nonce 0→1 | — | 7C59A7BA832D50AAC93B0DF307C56AAF5015136131A2D3C23A399EC85E2B75D5 |
| 19:40 | E-19: MCP server over stdio paid by session vouchers; redeemed open sessions on exit | — | 0623B6C75531191627A1500FB670068693598FB9C7C663D8EC500E81789FFA17 |

## 3 Dec 2026 (IST)
- 00:22 three fee transfers (E-27); 00:28 `AgentSpendCap` deployed (E-28); 00:32 to 00:36 revoke, refused payment, set again, passing payment (E-29); 00:47 hosted MCP paid call (E-30); 01:28 FeeAudit verifier deployed and proof recorded (E-31).
