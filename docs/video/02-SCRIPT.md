---
doc: video-script-voice
purpose: The voice-over, one line per take, written for the ear. The TTS reads the L-lines; the table says what is on screen.
status: active
last_updated: 2026-12-03
---
# Voice-over script (≈ 400 words, target 2:52)

Rules: one breath per line, contractions, numbers as words, no hype words, no one-word fragments. Pronunciation: QoreChain → "Core Chain", QOR → "core", ML-DSA → "M L D S A", ML-KEM → "M L kem", x402 → "x four oh two".

| Scene | Est. start | Picture |
|---|---|---|
| S1 Cold open | 0:00 | Archival: a 1920s–30s subway turnstile, a coin drops, a man walks through. Big white word: **ONE COIN. ONE RIDE.** |
| S2 Problem | 0:11 | Archival: switchboards, ticker tape, a locked door; words **AGENTS**, **PAY PER CALL?**, **Q-DAY** |
| S3 What we built | 0:33 | Film burns to white → the Turnstile landing page, pipeline lighting up |
| S4 One call | 0:52 | Playground: Pay; diagram lights step by step; tx link; answer opens (wait sped up 2×) |
| S5 Sessions | 1:13 | Playground session: Run 12 calls; counters climb |
| S6 Verify | 1:25 | Ledger: Verify on chain (VALID), Verify in Solidity (VALID), Tamper → both NOT VALID |
| S7 Spend cap | 1:44 | Caps page: policy card; Ask → allowed; amount 150001 → refused; zoom on revoke line |
| S8 ZK + fee | 1:59 | Sellers fee panel (2 s) → ZK page: Ask → valid; Tamper → rejected |
| S9 Drill | 2:15 | Watchtower page; three-row card: lost · lost · **won, block 11167889, +499.82 QOR** |
| S10 Close | 2:35 | Fast montage: integrate MCP snippet, exit unlock, proof page scroll; end card with URL |

## Plain text for the voice
L01: A hundred years ago a subway turnstile took one coin and let one person through, no account, no monthly bill, you paid for exactly what you used.
L02: Now the ones paying are AI agents, and they don't want a subscription, they want one answer from one API, right now.
L03: There's still no simple way for an agent to pay per call, and the keys that would sign those payments are exactly what a quantum computer is built to break.
L04: That day has a name, Q-Day, and the money moving before it should already be safe after it.
L05: So we built Turnstile. A seller puts a price on any API, an agent pays per call with a post-quantum signature, and every payment settles on Core Chain in our own rollup.
L06: Here's one real call. The API answers with a price the seller signed with M L D S A, the agent signs a payment from its rollup account, and it lands on chain.
L07: The answer comes back sealed with M L kem, so only that agent can open it.
L08: For lots of small calls the agent opens a session, each call takes about a second, and fifty of them settle in a single transaction.
L09: Every batch is anchored with a post-quantum signature, and anyone can check a receipt against the chain and inside a Solidity contract that calls Core Chain's own verifier.
L10: Change one character and both of them say no.
L11: Agents also get a spending limit they can't talk their way out of, because it lives in a contract on chain. We revoked it and a real payment was refused, then set it again and the next one went through.
L12: Sellers pay the network a fee as plain rollup transfers, and a zero knowledge proof shows the fee is exactly right without revealing what the seller earned. Core Chain checks that proof too.
L13: And all of it is watched. We forged a batch on purpose three times. Twice another watcher beat us by one block, so we found our own delay and fixed it, and the third time our challenge landed first and the chain paid us about five hundred core.
L14: There's a hosted MCP server that charges per tool call, exit files only their owner can open, and a way out to Osmosis over IBC.
L15: Thirty one claims, each with a transaction you can check yourself, and the limits are written down too. Turnstile, pay per call, settled on Core Chain.
