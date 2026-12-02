---
doc: video-script
purpose: A 2:55 video for the project page: exactly what to click and say. Record at 1080p on the live site; the numbers on screen are real and will differ.
status: active
last_updated: 2026-12-03
---
# Video script (2:55)
Record https://turnstile-seven.vercel.app in a private window, 1080p, browser zoom 100%, light mode. Speak plainly; no music needed. Captions: export the lines below as subtitles.

| Time | On screen (click) | Say |
|---|---|---|
| 0:00–0:12 | Landing page, hero. | "AI agents can't pay per call today. Turnstile is the x402 payment network for QoreChain, settled by a post-quantum rollup." |
| 0:12–0:40 | **Playground**: pick "Rollup risk rating", press **Pay**. Watch the diagram light up; point at the transaction link. | "One real call. The seller answers 402 with a signed price. The agent signs a payment with ML-DSA-44. It lands in our rollup, and the answer comes back sealed with ML-KEM." |
| 0:40–1:05 | Scroll to the **session** section, press **Run 12 calls**. Point at the counters. | "For many cheap calls the agent funds a session: about a second a call, fifty calls in one chain post." |
| 1:05–1:30 | **Ledger → Verify**: Verify on chain (VALID), Verify in Solidity (VALID), tick **Tamper**, press both again (NOT VALID). | "Anyone can verify a receipt on chain and in a Solidity contract that calls the post-quantum precompile. Change one character and both fail." |
| 1:30–1:50 | **/app/caps**: press **Ask the contract** (allowed); set the amount to 150001 and ask again (refused). Point at the revoke and refused-payment line. | "An agent's spending limit lives on chain. We revoked it, a real payment was refused, we set it again, and payments passed." |
| 1:50–2:10 | **/app/zk**: Ask the contract (valid), tick Tamper and ask again (rejected). | "A zero-knowledge proof shows the facilitator fee is exactly its share of private earnings, and a Solidity contract checks it on QoreChain." |
| 2:10–2:25 | **/app/sellers**: scroll to the fee split and its transactions. Mention the hosted MCP endpoint. | "Sellers pay the facilitator a fee as ordinary rollup transfers. Agents can also pay an MCP server per tool call." |
| 2:25–2:42 | **Watchtower** page. | "We tested the watchtower on ourselves. It detected a forged batch in under two seconds; an outside watcher beat us by one block twice. We found our own delay, fixed it, and the third time our challenge landed first and the chain paid our watchtower about 500 QOR." |
| 2:42–2:55 | **Proof** page: the table and "found on chain" column. Then the README. | "Every claim has a transaction. Turnstile: pay per call, settled on QoreChain." |

Do not show: key files, `.env`, dashboards with account details, the Railway/Neon/Vercel consoles.
