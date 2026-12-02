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
