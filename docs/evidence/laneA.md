---
doc: evidence-p1
purpose: P1 evidence: real x402 payments on turnstile-1 with the transactions that prove them.
status: active
last_updated: 2026-12-02
---
| ID | What | Proof |
|---|---|---|
| E-09 | **First x402 paid call** (scheme `exact`): `GET /v1/rating/turnstile-1` → 402 with ML-DSA-87 signed quote → buyer-a signs one ML-DSA-44 transfer (0.05 QOR) → facilitator posts it to the inbox → answer sealed with ML-KEM-1024 to buyer-a's registry key and opened by the buyer | L1 tx `69D7211EBF5A99DC309276E802C43202E4E6514C1A96C85C1536EB502AB79C67`, inbox seq 20, paymentId `b45a51ef681fde3eea1a3466c8da91ac180e05c4b172c49a2fe2e6ab26cb2de7`; total 10.9 s (challenge 0.5 s, pay 8.6 s) |
