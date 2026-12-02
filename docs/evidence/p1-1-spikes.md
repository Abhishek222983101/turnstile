---
doc: evidence-p1-1
purpose: P1.1 setup transactions and the inbox spikes, with the numbers measured on testnet.
status: active
last_updated: 2026-12-02
---
# P1.1 results (2 Dec 2026, IST afternoon)
| Spike | Result |
|---|---|
| Sealed usage record (QoreSeal ML-KEM, 1 KiB plaintext, 2 recipients) | **4344 bytes**, limit 6,144; **chain accepted it as an inbox post** (code 0) → on-chain sealed usage records are possible (closes Q for R5) |
| Post → included latency, 10 sequential posts from one account | p50 **4136 ms**, max 4206 ms (broadcast + wait for inclusion) |
| Facilitator balance after 8 KEM-less posts + 1 KEM registration + 1 sealed + 10 transfers | 58.649009 QOR (started 60) → **≈0.1 QOR per post all-in** [OBSERVED, balance delta over ~12 txs; exact per-post gas to be logged by the facilitator] |

Consequence: an `exact` payment priced 0.05 QOR is **below facilitator cost**; sessions (one post per N calls) are the economic answer, and the price is configuration (`resources.price_uqor`), not code. Stated in LIMITS.

# Transactions
| Step | Tx |
|---|---|
| kem-operator | `712BE686A4145FFF890E1265598A7A5BCD4BA796D94276D847CF340CC626AAEC` |
| kem-watchtower | `D84DC112389C13E487FAE6B7893460B36CCD29ADE9381F542304033A5E5169BF` |
| kem-facilitator | `01F3E21F0AC013AFE6C4364BA9F893C29CC8FE0AA32CF7BCA56ACFBE9B3630AE` |
| kem-seller-rating | `1B99C274DD6D81E85138DD0EF676E87E4E98DC55576CCA09326B5CCFB3D8E91C` |
| kem-seller-pqready | `9C5706E52C9718BA4AE535FE449F3F40E81093EE7B01157B71EFD20076AA4A9D` |
| kem-seller-oracle | `C019F0A8761D6DF1A726C802AE5ACCC4B3FDD3B9B741B8C791F1DB0D4C663386` |
| kem-buyer-a | `8D4FBA74974988BEC20B204637C9352A82BCCE9B643B029563503299FCD2D08B` |
| kem-buyer-b | `FA7784EA9E9A376CB6633BC2E46E33CA5BE60EB531E5622C150C43C6CBFF071B` |
| dep-seller-rating | `BBF866EDD90CF01DA57B95512E46BC3F8B10796023FFAE7933151F16FE6A825F` |
| dep-seller-pqready | `A130E7581B8366F3CA537F0E7F8F194BD3DFF41A8FBA97AC6F9E8D79815CB093` |
| dep-seller-oracle | `DCBAFD6CF5C087295A4AE932D6256AAF731B8273DDA1040541804A56C0209DB4` |
| sealed-usage-record-spike | `7AC67EE33F20E3DE5B89E1718E51CE5EF9130F42832148A2764EEA8A3B5BA605` |
| spike-first-transfer | `FE2838FA1C5014A6B55C80EDE8D13B63BDEFD3A3DA5FD471DB6F9F08E614B0F3` |
