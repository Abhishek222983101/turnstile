---
doc: evidence-drill
purpose: The one fraud drill (P3.3): what we did, what each party did, and the honest outcome, with every transaction.
status: active
last_updated: 2026-12-02
---
# Fraud drill, 2 Dec 2026 (18:42 IST, 13:12 UTC)
| Step | Time (UTC) | What | Proof |
|---|---|---|---|
| 1 | 13:12:50 | Our operator submitted **batch 4 with one bit of the state root flipped**, on purpose, with the anchor off (E-14) | tx `D6F1463C0549BC524B2A48CF25DC95CDE41C7BFF9F6CD4F8A012B5798A73EBAF`, height 11148306 |
| 2 | 13:12:51 | An **independent third-party watcher** (`qor1ratyegj6gxuvdaqjzh7f7x2ufs5f5rgmpu79vw`, which has challenged other teams' rollups before) challenged the batch first; the chain **rejected batch 4** | tx `32340585FEDBD730DAA3DDED1F96B2B47BFB2FE5EF436ABD71F2CA10BF19E580`, height 11148307 |
| 3 | 13:12:52 | **Our watchtower** (own key, separate process) logged `replay_mismatch` for batch 4: **detected in 1,823 ms** from block time, expected root `bf3f5c9f…` vs posted root differing in the last byte | watchtower log, table T-12 |
| 4 | 13:12:56 | Our watchtower built the fraud proof (20,116 bytes), decided it locally with `checkQledgerFraud` = fraud, and sent `challengeBatch` (proof build + send 5.9 s) (E-15). **It lost the race**: the chain answered `batch 4 is rejected: batch already finalized` | tx `C3AA7796FC7A727614E02365C7BEC902D92E3450312E17F483827CAB20B5EEBE` (code 9) |
| 5 | 13:14:00 | The operator's submitter bond had been slashed to 0; it **re-bonded 1,000 QOR** by itself (E-16) | tx `B093CE2B7993945BBED64C53A710F6C4A9B5DFB3691AC43B3E5E910640ADC488` |
| 6 | 13:14:03 | The operator resumed honest batching: batch 4 re-submitted with the same inbox entries, anchored | tx `B61DC3EAFA991406473B165F185C8C6DE480537DBC582C7639C9351E8580011B` |

## What this proves, and what it does not
- **Proven:** a wrong batch is detected by an independent replay in under 2 s, a valid fraud proof is built and judged fraud by the chain's own decision function, the chain rejects the batch, slashes the bond, and the operator recovers without losing any payment.
- **Not proven:** that *our* challenge was the one that won. A third-party bot was faster by about one block. We state this as it happened. The drill burned 1,000 QOR of bond (re-bonded) and is the only drill we ran.
- **Why the bot was faster:** it reacts at the block that includes the batch with a proof it builds immediately; ours spent ≈2.4 s building the proof and ≈3.4 s waiting for inclusion. Possible speed-ups (not done): build proofs speculatively from the inbox before the batch lands, broadcast without waiting for inclusion.

## Guard failure found and fixed during the drill
The operator crashed writing `var/drill.done` (Railway has no `var/` folder) after the drill batch landed, before saving its durable guard to Neon. We disarmed it within a minute (`DRILL=off`, token consumed) and wrote the guard row (`chain_cursor operator:drill-batch = 5`). No second drill ran. Fix: the guard is written to Neon before the file (follow-up).

---
# Second fraud drill, 3 Dec 2026 (02:08 IST = 20:38 UTC on 2 Dec), run with the owner's approval after the speed-ups
| Step | Time (UTC) | Block | What | Proof |
|---|---|---|---|---|
| 1 | 20:38:40 | 11166566 | Our operator submitted **batch 108 with one bit of the state root flipped**, on purpose | tx `A22518C344FAD9B852FE55A4D3658494A9C7E5FF13EAC3EBDC2834687F97BF86` |
| 2 | 20:38:42 | | **Our watchtower detected it 1,796 ms after the block** (`replay_mismatch`, batch 108) | watchtower log, T-12 watch event |
| 3 | 20:38:43 | **11166568** | **Another watcher's challenge landed first**; the chain rejected the batch | `MsgChallengeBatch` from `qor1axgklr83…` |
| 4 | 20:38:44 | 11166569 | Our challenge and three others landed one block later and were refused: "batch 108 is rejected: batch already finalized" | our tx `75F5A15E8CF981BA9932A3BCCDF8C7C677A3610439DCBCD5CE5574C271BC9136` (code 9) |
| 5 | 20:41:48 | | The operator re-bonded 1,000 QOR and resumed honest batching | tx `CA5400F97559BF28D90BED965D9165469E6C75F0DFD5884CD6C9DF4C7C62D5FE` |

**Result: we lost the race again, by one block.** Detection (1.8 s from block time, which is about 0.4 s after the block committed) was good. The loss was on our side after detection: the challenge was sent at 20:38:44, 2.2 s after the decision, because the watchtower awaited two database writes (to a database in Singapore) before it sent. Fixed afterwards (the challenge now starts before any database write); not yet re-proven by a drill.
Funds used: the operator's 1,000 QOR bond was slashed and re-bonded; the watchtower's challenge bond was not taken because its challenge was refused.

---
# Third fraud drill, 3 Dec 2026 (02:41 IST = 21:10 UTC on 2 Dec): **our watchtower won**
Run with the owner's approval after the fix from drill 2 (the challenge now starts before any database write).
| Step | Time (UTC) | Block | What | Proof |
|---|---|---|---|---|
| 1 | 21:10:55 | 11167887 | The operator submitted **batch 115 with one bit of the state root flipped**, on purpose | tx `B53D1DDD2D27F33BA9FE6BBCAC45A8DBE788C70DEDB84AD12F13E078876B9FD2` |
| 2 | 21:10:57 | | Our watchtower detected it **1,771 ms after the block** (`replay_mismatch`) and sent a 25,369-byte fraud proof | watchtower log |
| 3 | 21:10:58 | **11167889** | **Our challenge was included first** (code 0); the chain rejected batch 115 and paid our watchtower **499.82 QOR** (`challenge_won`, balance delta 499,820,000 uqor) | tx `9DCFAF0BF88349ABEFA81161C750567A9111EBA73CA6401279471646C344634C` |
| 4 | 21:11:00 | 11167890 | The other watcher's challenge (`qor1axgklr83…`) landed **one block later** | block 11167890 |
| 5 | 21:14:00 | | The operator re-bonded 1,000 QOR and resumed honest batching | tx `8BC8B9F93747AE3DBE485D3BD8FB6A451C84C077EE5C9B62821D17A93692F023` |

**Result: we won the race by one block.** This is one win in three drills; drills 1 and 2 were lost by one block each (see above), so the honest summary is "close race, won once after fixing our own delay", not "always first". Funds: the operator's 1,000 QOR bond was slashed and re-bonded; the watchtower earned about 500 QOR.
