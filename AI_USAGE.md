# AI usage

Turnstile was built by Abhishek (decisions, approvals, accounts, funding, review) working with **Claude Code** (Anthropic; Opus 5.5 and Sonnet 5.5) as the main coding partner. Everything below is disclosed so a reviewer can weigh it.

## What the AI did
- Wrote almost all of the code and documentation in this repository under the owner's direction, one phase at a time and only after the owner approved each phase.
- Researched the competition and the standards (x402, QoreChain RDK, QoreSeal, QoreSign) with web search, and read the installed SDK types before using any function.
- Used short-lived sub-agents for parts of the documentation and the first build of the facilitator, sellers, operator and watchtower; their output was reviewed, tested and run before it was kept.
- Ran the on-chain steps (creating the rollup, batches, withdrawals, the drill, deployments) with keys that stay on the owner's machine and in service secrets; it never printed a key.

## What the humans decided and checked
- The product idea, the track, the scope of each phase, the budget and every funding step, the single fraud drill, which accounts exist, and what is published.
- They ran the checks themselves: the live site, the commands in the README, and the on-chain transactions in the explorer.

## How outputs were verified
- 77 unit tests with real ML-DSA and ML-KEM keys; 6 Solidity tests, one of which pins the Solidity anchor message byte for byte to the SDK's.
- Every claim on the website's proof page links to a transaction that `scripts/proof-gen.mjs` re-checks on chain.
- A browser end-to-end test runs the judge path against the live site; an API contract check runs against the live API.
- Mistakes are recorded where they happened, for example the layer-stake claim corrected in `docs/evidence/funds.md`, and the drill result in `docs/evidence/drill.md`.

## Attribution in the product
The website and README credit the tools and kits used and the projects we learned from. No AI is presented as a person.
