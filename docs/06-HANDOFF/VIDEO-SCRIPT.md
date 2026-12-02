---
doc: video-script
purpose: A 2:50 video for the project page: exactly what to click and say. Record at 1080p on the live site; the numbers on screen are real and will differ.
status: active
last_updated: 2026-12-02
---
# Video script (2:50)
Record https://turnstile-seven.vercel.app in a private window, 1080p, browser zoom 100%, light mode. Speak plainly; no music needed. Captions: export the lines below as subtitles.

| Time | On screen (click) | Say |
|---|---|---|
| 0:00–0:15 | Landing page, hero. Slowly scroll to "How it works". | "AI agents can't pay per call today. Turnstile is the x402 payment network for QoreChain, settled by a post-quantum rollup." |
| 0:15–0:45 | **Playground**: pick "Rollup risk rating", press **Pay**. Watch the diagram light up; point at the transaction link. | "One real call. The seller answers 402 with a signed price. The agent signs a payment with ML-DSA-44. It lands in our rollup on QoreChain, and the answer comes back sealed with ML-KEM." |
| 0:45–1:15 | Scroll to the **session** section, press **Run 12 calls**. Point at the two counters. | "For many cheap calls, the agent funds a session. Twelve calls, about a second each, settled in two chain transactions. Fifty calls settle in one." |
| 1:15–1:40 | **Ledger**: show the batch table (anchored, status, window). Click the newest batch. | "Every batch is anchored with ML-DSA-87 and checked by an independent watchtower." |
| 1:40–2:15 | **Ledger → Verify**: press Verify on chain (VALID, six checks). Press **Verify in Solidity** (VALID). Tick **Tamper**, press both again (NOT VALID). | "Anyone can verify a receipt, on chain, and in a Solidity contract that calls the chain's post-quantum precompile. Change one character and both fail." |
| 2:15–2:35 | **Watchtower** page: the drill. | "We tested the watchtower on ourselves. It detected a forged batch in under two seconds. An outside watcher's challenge landed one block earlier, and we say so." |
| 2:35–2:50 | **Proof** page: the table and "found on chain" column. Then the README on GitHub. | "Every claim has a transaction. The code, the docs and the limits are in the repo. Turnstile: pay per call, settled on QoreChain." |

Do not show: key files, `.env`, dashboards with account details, the Railway/Neon/Vercel consoles.
