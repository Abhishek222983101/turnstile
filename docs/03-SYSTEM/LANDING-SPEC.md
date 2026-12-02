---
doc: landing-spec
purpose: Exactly how the NiryatIQ shell becomes the Turnstile landing and marketing pages — every file, every prop, every line of copy. A coding agent builds P6.1 from this file alone.
status: active
last_updated: 2026-12-02
reads_with: [03-SYSTEM/DESIGN-SYSTEM.md, 02-PRODUCT/APP-FLOW.md, 03-SYSTEM/CANON.md, 06-HANDOFF/JUDGE-QA.md]
source_shell: "NiryatIQ shell (github.com/Abhishek222983101/niryatiq), owner's own project; inventory taken from its files on 2 Dec 2026 [OBSERVED]"
---
# Landing spec: NiryatIQ shell → Turnstile

**Rule zero.** Files marked **21st / Magic UI / chatcn** are third-party components: copy them byte for byte; change only the props and data we pass in. Files marked **own** are the owner's NiryatIQ sections: keep their layout, classes and motion, replace their hard-coded constants and copy. Never restyle a 21st component's internals; never add a new visual language. Copy below is final; change it only through DECISIONS.

Truth rule for copy: every number on the landing is either (a) read live from `/api/v1/status` with its "from chain · updated Xs ago" line, or (b) a fixed fact with a public source listed in §2.12. Example values inside animated diagrams are labelled by the shell's `[ example ]` frame (already in `Diagram.tsx`).

---

## 1. Copy manifest
Source paths are relative to the shell's `src/`. Target is `apps/web/src/` (same relative path unless stated). Action: **copy** = byte for byte · **props** = copy, change only what the caller passes · **edit** = own component, replace constants/copy as specified in §2–§4 · **drop** = do not copy.

### 1.1 App frame, styles, fonts
| Source | Lines | Origin | Action | Notes |
|---|---|---|---|---|
| `app/layout.tsx` | 37 | own | edit | keep fonts, ThemeProvider (`defaultTheme="light"`, `enableSystem={false}`), skip link, Sonner. Replace `metadata` (§2.0) |
| `app/globals.css` | — | own | copy | tokens unchanged (DESIGN-SYSTEM §2). Remove only the `.paper` block if no Turnstile screen uses it; keep `.niryat-ink` selector renamed to `.ts-ink` (used by `WhatYouGet`) |
| `fonts/AlloVariable.woff2` | — | Allo (Josh Puckett, SIL OFL 1.1) | copy | credit in README |
| `components.json` | — | shadcn `base-nova`, lucide | copy | to `apps/web/components.json` |
| `lib/utils.ts` (`cn`) | — | shadcn | copy | |
| `app/(site)/layout.tsx` | 16 | own | copy | `SiteHeader` + `<main id="main">` + `LandingFooter` |
| `app/(site)/page.tsx` | 81 | own | edit | §2 |
| `app/(site)/product/page.tsx` | 51 | own | edit → `app/(site)/protocol/page.tsx` | §3.1 |
| `app/(site)/trust/page.tsx` | 53 | own | edit → `app/(site)/security/page.tsx` | §3.2 |
| `app/(site)/pricing/page.tsx` | 78 | own | edit | §3.3 |

### 1.2 Landing sections (`components/landing/`)
| File | Lines | Origin | Action | Used on (Turnstile) |
|---|---|---|---|---|
| `pipeline-hero.tsx` (`RevopsPipelineHero`) | 1701 | **21st** "RevOps Pipeline Hero" by wrapcoders, already adapted (secondary CTA, tokens) | **copy** | `/` hero via `LandingHero` |
| `LandingHero.tsx` | 138 | own (props wrapper) | edit: SOURCES, DESTS, PRESETS, PARTNERS, props | `/` |
| `Frame.tsx` (`Frame`, `Eyebrow`) | 56 | own | copy | every section |
| `SourceMarquee.tsx` | 36 | own (uses Magic UI `Marquee`) | edit: `ITEMS`, label | `/` |
| `HowItWorks.tsx` | 86 | own | edit: `STEPS`, h2, intro | `/` |
| `HubDiagram.tsx` | 216 | own | edit: `INPUTS`, `OUTPUTS`, `CANDIDATES`, `RULES`, `LINES`, hub label + per-step status words | inside `HowItWorks` |
| `Diagram.tsx` (`useAutoplay`, `Frame`, `Captions`, `Replay`) | 98 | own | copy | diagrams |
| `HowTo.tsx` | 41 | own | copy (data via props) | `/`, sub-pages |
| `PageHero.tsx` | 23 | own | copy | sub-pages |
| `FinalCta.tsx` | 39 | own (uses Magic UI `AnimatedGridPattern`) | edit: copy, hrefs, checklist | all pages |
| `Faq.tsx` | 39 | own (shadcn Accordion) | edit: `QA` | `/security`, `/` |
| `TrustBeam.tsx` | 149 | own (uses Magic UI `AnimatedBeam`) | edit: nodes, `LOG`, heading, bullets | `/security` |
| `ink-orbit-features.tsx` (`InkOrbitFeatures`) | 857 | **21st** "ink orbit features" bento (via the team's earlier landing) | **copy** | `/protocol` via `WhatYouGet` |
| `WhatYouGet.tsx` | 34 | own (props wrapper) | edit: props | `/protocol` |
| `ProductDiagrams.tsx` | 193 | own | edit: keep `Split` + autoplay pattern, replace both sections (`IncentiveSection` → `MoneyPathSection`, `DocCheckSection` → `PaymentCheckSection`) | `/protocol` |
| `RulebookChangelog.tsx` | 84 | own (uses Magic UI `NumberTicker`) | edit: `CHANGES`, heading, intro → "Why now" for agent payments | `/protocol` |
| `Pricing.tsx` | 110 | own | edit: `PLANS` | `/pricing` |
| `halftone-wordmark-footer.tsx` | 425 | **21st** "Halftone Wordmark Footer" | **copy** | footer via `LandingFooter` |
| `LandingFooter.tsx` | 51 | own (props wrapper) | edit: props | every site page |
| `PackPreview.tsx` | 77 | own, depends on NiryatIQ engine | **drop** | replaced by `LiveNumbers` (§2.6) |

### 1.3 Site chrome (`components/site/`)
| File | Lines | Origin | Action |
|---|---|---|---|
| `SiteHeader.tsx` | 98 | own | edit: `LINKS`, brand text, CTA (§4) |
| `Mark.tsx` | 10 | own (port-stamp roundel) | edit: new turnstile mark (§6) |
| `ThemeToggle.tsx` | 28 | own | copy |
| `SiteFooter.tsx` | 72 | own, **unused** on the site | drop (the app shell has its own footer) |

### 1.4 UI primitives (`components/ui/`)
| File | Lines | Origin | Action | Used by |
|---|---|---|---|---|
| `marquee.tsx` | 74 | Magic UI | copy | SourceMarquee |
| `animated-beam.tsx` | 189 | Magic UI | copy | TrustBeam |
| `animated-grid-pattern.tsx` | 178 | Magic UI | copy | FinalCta |
| `grid-pattern.tsx` | 70 | Magic UI | copy | Frame, PageHero, FinalCta |
| `number-ticker.tsx` | 74 | Magic UI | copy | RulebookChangelog, LiveNumbers |
| `border-beam.tsx` | 107 | Magic UI | copy | LiveNumbers "live" card, playground ticket |
| `dot-pattern.tsx` | 185 | Magic UI | copy (unused on landing; app empty states) | — |
| `globe.tsx` | 132 | Magic UI (cobe) | copy only if `tool-call` is copied | — |
| `safari.tsx` | 238 | Magic UI | copy | `/protocol` screenshot of the playground |
| `tool-call.tsx` | 1547 | 21st / chatcn "Tool Call", kept as downloaded | copy | `/protocol` MCP section (an assistant calling `rollup_risk_rating`) |
| `accordion`, `button`, `card`, `badge`, `sheet`, `separator`, `tooltip` | — | shadcn base-nova | copy | Faq, header sheet, ink-orbit, app |

### 1.5 Dependencies to add to `apps/web/package.json` (versions from the shell)
`@base-ui/react ^1.9.0` · `@number-flow/react ^0.6.2` · `@radix-ui/react-popover ^1.3.1` · `class-variance-authority ^0.7.1` · `clsx ^2.1.1` · `cobe ^0.6.5` (only with globe) · `lucide-react ^1.84.0` · `motion ^14.14.0` · `next 16.4.6` · `next-themes ^0.4.6` · `react/react-dom 19.3.x` · `shadcn ^4.23.1` · `sonner ^2.0.8` · `tailwind-merge ^3.7.1` · dev: `tailwindcss 4.3.x`, `@tailwindcss/turbopack`, `tw-animate-css ^1.4.0`, `@axe-core/playwright`. Not needed: `allo-font`, `dotted-map`, `json-logic-js`, `minisearch`, `unpdf`.

---

## 2. Landing page `/` — section by section, in order

### 2.0 Metadata (`app/layout.tsx`)
- `title`: **Turnstile — x402 payments for AI agents, settled by a post-quantum rollup on QoreChain**
- `description`: **Sellers put a price on any API. Agents pay per call with ML-DSA signatures from one deposit. Answers come back sealed with ML-KEM-1024, payments settle in ML-DSA-87-anchored batches on QoreChain, and an independent watchtower checks every batch.**
- `openGraph.images`: `/og.png` (1200×630, §6).

### 2.1 Hero — `LandingHero` → `RevopsPipelineHero`
Props (all others default as in the shell):
```
showNavbar={false}
eyebrow={<span>x402 v2 · QoreChain testnet · rollup turnstile-1</span>}
headline="Pay-per-call APIs for AI agents, settled by a post-quantum rollup."
subtitle="A seller puts a price on any route. An agent pays per call with an ML-DSA-44 signature from one deposit, gets an answer only it can open, and every payment settles on QoreChain in batches signed with ML-DSA-87."
ctaLabel="Pay for a call"            ctaHref="/app/playground"
secondaryCtaLabel="See the proof"   secondaryCtaHref="/app/proof"
connectLabel="Pay"   syncLabel="Settle"
defaultPresetId="rate-rollup"
showPartnerStrip={false}   backedByLabel="Built with"   partners={PARTNERS}
animatePulses
```
**Sources** (node `id`s are fixed by the hero's path layout — keep them exactly; only `name`, `status`, `category`, `icon` change). Icons from lucide, `size-[18px]`, stroke 1.6, as in the shell.
| id (fixed) | name | status | category | icon |
|---|---|---|---|---|
| `salesforce` | AI agent | x402 client · buyer SDK | Buyer | `Bot` |
| `intercom` | MCP assistant | paid tools · Claude, Cursor | Buyer | `MessagesSquare` |
| `segment` | Signed quote | price + payee · ML-DSA-87 | Seller | `FileSignature` |
| `mailchimp` | Payment | qledger transfer · ML-DSA-44 | Payment | `KeyRound` |
| `snowflake` | Rollup deposit | one deposit, every seller | Funds | `Wallet` |

**Destinations**
| id (fixed) | name | status | category | icon |
|---|---|---|---|---|
| `slack` | Sealed answer | ML-KEM-1024 to buyer's key | Buyer | `LockKeyhole` |
| `linkedin` | Anchored batch | state root · ML-DSA-87 | QoreChain | `Layers` |
| `hubspot` | Seller withdrawal | Merkle proof after 1 h | Seller | `ArrowDownToLine` |
| `salesforce-dest` | Settlement receipt | verify in CLI, browser, Solidity | Anyone | `BadgeCheck` |

**Presets** (`QueryPreset[]`; `contacts` are the result rows; `dot()` helper kept, tones renamed `ok` · `risk` · `code` · `money` → `ok` · `risk` · `hash` · `qor`, with `BadgeIndianRupee` replaced by `Coins`). Values are the shape of a real call; they are illustrative until P1 replaces them with recorded values from E-09 (then keep them recorded, never invented).
| id | label | segments (bold in **) | activeSourceIds | activeDestinationIds | contacts (name · tone · dimmed) |
|---|---|---|---|---|---|
| `rate-rollup` | Rate a rollup | "Rate rollup **turnstile-1** for **0.05 QOR**" | salesforce, segment, mailchimp | slack, linkedin | 402 · signed quote ✓ · `ok` / Paid 0.05 QOR · ML-DSA-44 · `qor` / Inbox post · tx link · `hash` / Answer sealed · ML-KEM-1024 · `ok` / Batch anchored · ML-DSA-87 · `ok` / Withdrawable in 1 h · `ok` · dimmed |
| `pq-ready` | Is this wallet quantum-safe? | "How **quantum-ready** is **qor1q8dh…0gp**?" | intercom, segment, mailchimp | slack, linkedin | Paid tool call · MCP · `ok` / ML-DSA key registered · `ok` / ML-KEM key registered · `ok` / Classical-only txs found · `risk` / Report sealed to you · `ok` |
| `session` | 50 calls, one post | "Pay **50 oracle calls** in **one** settlement" | salesforce, snowflake, mailchimp | linkedin, hubspot, salesforce-dest | Session opened · credit 0.1 QOR · `ok` / Voucher #50 · 0.05 QOR total · `qor` / 1 inbox post for 50 calls · `hash` / Seller withdraws · Merkle proof · `ok` / Receipt verifies · 6 checks · `ok` |

**Partners strip** (hidden; `showPartnerStrip={false}`), still pass `PARTNERS` built from: `QoreChain RDK`, `QoreSeal`, `QoreSign`, `x402`, `MCP`, `Neon`, `Vercel`, `Railway` (text logos, `text-[15px] font-semibold`).

### 2.2 Marquee — `SourceMarquee`
- `aria-label`: "QoreChain and x402 parts Turnstile is built on"
- left label (md+): **Built on**
- `ITEMS` (who · what), 12 chips, each true and visible in `package.json` or on chain:
`@qorechain/rdk · rollup turnstile-1, qledger-v1` · `@qorechain/sdk · hybrid secp256k1 + ML-DSA-87 txs` · `@qorechain/qoreseal · ML-KEM-1024 sealed answers` · `@qorechain/qoresign · ML-DSA-87 signed quotes` · `@qorechain/mcp · paid tools` · `@qorechain/qorescan · crypto inventory (CBOM)` · `QoreX · wallet deposits` · `PQC registry · ML-DSA keys` · `KEM registry · ML-KEM keys` · `EVM 9800 · pqcVerify precompile` · `x402 v2 · PAYMENT-REQUIRED / -SIGNATURE / -RESPONSE` · `CAIP-2 · cosmos:qorechain-diana`.
Chips only for parts actually wired at submit time; drop a chip if its feature is cut (P7 order).

### 2.3 How it works — `Frame id="how"` → `HowItWorks` (+ `HubDiagram`)
- Eyebrow: **How it works**
- h2: **From one request to a settled payment.**
- intro: **What happens when an agent calls a paid API, where the payment goes, and how anyone can check it. Keep scrolling; the diagram follows.**
- `STEPS`:
| n | title | text |
|---|---|---|
| 1 | The API asks for payment | The agent calls a route with a price. The seller answers HTTP 402 with a quote signed with ML-DSA-87: price, payee, the buyer's next nonce, expiry. |
| 2 | The agent signs a payment | The agent checks the quote against the seller's key on QoreChain, then signs a transfer inside the rollup with ML-DSA-44. No gas: the facilitator posts it. |
| 3 | The facilitator checks, then posts | Signature, nonce, balance, expiry and replay are checked against the replayed rollup state. The payment lands in the turnstile-1 inbox and the seller seals the answer with ML-KEM-1024 to the buyer's registered key. |
| 4 | The batch settles on QoreChain | The operator batches up to 64 payments, signs the state root with ML-DSA-87 and anchors it. After the 1-hour challenge window sellers withdraw with a Merkle proof, and anyone can verify the receipt. |

- `HubDiagram` constants (example values, shown inside the existing `[ example ]` frame):
  - `INPUTS` (icon, k, v, s): `Bot` Request · `GET /v1/rating/turnstile-1` · "GET rating" / `FileSignature` Quote · 0.05 QOR to seller-rating · "0.05 QOR" / `KeyRound` Payment · ML-DSA-44 · nonce 7 · "nonce 7" / `Wallet` Balance · 4.95 QOR in rollup · "4.95 QOR".
  - Hub brand: `<Mark/>` + **Turnstile**; per-step status words: `["402 sent", "verifying", "posted + sealed", "settled"]`.
  - `CANDIDATES` (step 1 = facilitator checks; bar = check passed): `["ML-DSA-44", "signature valid", 100]` · `["nonce 7", "matches replayed state", 100]` · `["4.95 ≥ 0.05", "balance incl. pending", 100]`.
  - `RULES` (step 2 list): `Quote matches payment` · `Not expired · not replayed` · `Posted to inbox · seq 1,204` · `Sealed to buyer KEM key` · `aad = quote ‖ payment`.
  - `OUTPUTS` (k, s, v, tag, tone): Sealed answer · "Sealed answer" · opens only with the buyer's key · `SEALED` · stamp / Batch #42 · "Batch #42" · state root signed ML-DSA-87 · `ANCHORED` · stamp / Seller earnings · "+0.05 QOR" · withdrawable after 1 h · `SETTLED` · good / Receipt · "6 checks" · CLI, browser, Solidity · `VERIFIABLE` · good.
  - `LINES`: `request GET /v1/rating/turnstile-1 → 402 · quote signed ML-DSA-87` · `pay → ML-DSA-44 transfer · nonce 7 · 0.05 QOR` · `verify + post → inbox seq 1,204 · answer sealed ML-KEM-1024` · `batch #42 → anchored ML-DSA-87 · final in 60 min · receipt ready`.

### 2.4 Judge path — `Frame tone="muted"` → `HowTo`
- eyebrow (default "Try it yourself") · title **Check it in 60 seconds.** · intro **No wallet, no sign-up. Three clicks show you a real payment, its batch and its proof.**
| Step | title | do | see | href | cta |
|---|---|---|---|---|---|
| 1 | Pay for one call | Open the playground and press **Pay 0.05 QOR** on the rollup rating API. | the 402 quote, the signed payment and its inbox transaction on QoreChain. | `/app/playground` | Open the playground |
| 2 | Follow the payment | Click **Follow this payment** at the end. | the batch it landed in, its ML-DSA-87 anchor and the minutes left in the challenge window. | `/app/ledger` | See the ledger |
| 3 | Break a receipt | Open a settlement receipt and switch on **Tamper**. | NOT VALID, and which of the 6 checks failed. | `/app/verify` | Verify a receipt |

(The shell's `HowTo` lays out 3 columns at md; keep 3 steps. "See every proof" is the hero's secondary CTA and an Explore card.)

### 2.5 Explore — `Frame` + the inline `EXPLORE` grid from the shell page
- Eyebrow **Explore** · h2 **Everything behind that payment.**
| href | icon (lucide) | title | text |
|---|---|---|---|
| `/protocol` | `Layers` | How payments work | Two x402 schemes on QoreChain: one signed transfer per call, or a session that settles 50 calls in one post. |
| `/security` | `ShieldCheck` | Why you can trust it | Post-quantum signatures and encryption end to end, an independent watchtower, and every attack we checked for. |
| `/app/proof` | `BadgeCheck` | Every proof | Each feature next to its code line and its transaction on QoreChain. |

### 2.6 Live numbers — new section `LiveNumbers` (own; replaces `PackPreview`)
- Frame `tone="muted"`; Eyebrow **Live from QoreChain** · h2 **The network right now.** · sub-line **Read from the chain by our indexer. Every number links to its source.**
- 4 cards in the shell's card style (`rounded-md border border-hairline bg-surface p-6`), value with `NumberTicker`, label, source line `from chain · updated {age}` (DESIGN-SYSTEM §1 rule 12):
  `Paid calls` (`status.calls`) · `Batches anchored` (`status.batches` + `· {pct}% anchored`) · `Withdrawals` (`status.withdrawals`) · `QOR settled` (`status.settledQor`, 3 decimals).
- Data: server component fetches `/api/v1/status` (API.md) with `revalidate: 15`; on error show the last good value and "chain unreachable, showing {time}" (never a fake number).
- One `BorderBeam` (Magic UI) on the "Paid calls" card only, and only while the watchtower is synced (`status.watchtower.synced`).

### 2.7 Related work — new section `RelatedWork` (own; plain table in the shell's table style from `/pricing` "Compare plans")
- Eyebrow **Related work** · h2 **Who else does pay-per-call, and how we differ.**
| Project | What it does | How Turnstile differs |
|---|---|---|
| PQ-402 | x402 with post-quantum credentials; settles each call on chain | We batch: one inbox post per payment (or per 50 with sessions), not one contract call per payment |
| Tollgate | payment channels with escrow per buyer–seller pair | One deposit pays every seller; no per-pair escrow; withdrawals with receipts |
| LAZARUS | rollup with a 402 demo | x402 v2 wire format with two schemes, a facilitator API, MCP transport |
| MCPay | paid MCP tools on other chains | ML-DSA payments, ML-KEM sealed answers, QoreChain settlement |
Credit line under the table: **We learned from these projects' public pages; no code was copied.** (Rows must match `06-HANDOFF/CLAIMS.md`; re-check each claim against the project's public page before P8.)

### 2.8 FAQ — `Frame id="faq"` with the shell's two-column FAQ layout (from `/trust`) → `Faq`
- Eyebrow **Questions** · h2 **What builders and judges ask first.** · side note: **Every answer links to a test or a transaction in** `/app/proof`.
- `QA` (6, condensed from JUDGE-QA #1, #4, #5, #7, #10, #12):
  1. **Why a rollup and not one transaction per call?** — A payment on L1 costs more gas than a 0.002 QOR call is worth. In turnstile-1 a payment is one signed transfer in the inbox; up to 64 settle in one ML-DSA-87-anchored batch, and a session settles 50 calls in one post.
  2. **Can the facilitator steal or change the amount?** — No. It posts a transfer the buyer already signed with ML-DSA-44 for an exact amount and payee; changing one byte breaks the signature. The worst it can do is refuse to post, and the buyer can then use another facilitator.
  3. **What stops a buyer reusing a payment?** — The rollup's nonce rule: a transfer only executes at the account's current nonce. The facilitator replays the rollup state before posting and refuses a used nonce; a replayed withdrawal is refused on chain.
  4. **Is ML-KEM doing real work?** — Yes. Every paid answer is sealed with ML-KEM-1024 to the buyer's key from QoreChain's KEM registry, bound to the quote and the payment. A different key or a changed quote fails to open. The browser playground opens answers on our server with the demo buyer's key and says so; real buyers open them locally.
  5. **Is anything still classical?** — QoreChain transactions are hybrid (secp256k1 + ML-DSA-87), a chain rule. Payments, quotes, batch anchors and sealed answers use ML-DSA and ML-KEM only. Our crypto inventory (QoreScan CBOM) is in the repo.
  6. **What is simulated?** — We run on QoreChain testnet with test QOR, the demo buyers and sellers are ours, and the fraud drill is a deliberate bad batch. Everything else is live on chain; LIMITS.md lists every gap.

### 2.9 Final CTA — `Frame` → `FinalCta`
- h2: **Have an API an agent would pay for?**
- p: **Add one middleware line with a price. Agents pay per call; you withdraw to QoreChain.**
- primary: **Pay for a call** → `/app/playground` · secondary: **Add Turnstile to your API** → `/app/integrate`
- checklist: `No wallet to try it` · `Every payment on chain` · `Open source, Apache-2.0`
- `AnimatedGridPattern` props unchanged.

### 2.10 Footer — `LandingFooter` → `HalftoneWordmarkFooter` (21st, props only)
```
wordmark="turnstile"
label="Turnstile · Build Before Q-Day 2026, Protocol Builders"
status={<Mark/> · green dot · "turnstile-1 live · {batches} batches · watchtower synced"}   // from /api/v1/status; static fallback "turnstile-1 on QoreChain testnet"
meta="An x402 payment network on a QoreChain RDK rollup. Testnet only; test QOR has no value. Open source under Apache-2.0."
palette, fontFamily, monoFamily, height, crop: unchanged from the shell
columns=[
  { title: "Product",  links: [Playground /app/playground · How payments work /protocol · Integrate /app/integrate · Pricing /pricing] },
  { title: "Proof",    links: [Every proof /app/proof · Ledger /app/ledger · Watchtower /app/watchtower · Security /security] },
  { title: "Source",   links: [GitHub repo (github.com/Abhishek222983101/turnstile) · README · PROOF.md · LIMITS.md] },
]
```
[ASSUMED] footer `label` names no team; owner may add the team name.

### 2.11 Section order summary
Hero → Marquee → How it works → Judge path (muted) → Explore → Live numbers (muted) → Related work → FAQ (muted) → Final CTA → Footer. Alternate `tone="muted"` exactly as listed so muted and plain frames alternate.

### 2.12 Sourced facts allowed in copy
| Fact | Source |
|---|---|
| x402: ≈196M transactions, ≈$42M settled, 12 chains | Fireblocks, 3 Nov 2026 |
| 11,000+ MCP servers, under 5% charge | FluxA, Apr 2026 |
| 4 facilitator attack classes; all 15 tested facilitators violated a rule | USENIX Security '26, "When HTTP 402 Meets the Blockchain" |
| x402 doesn't bind payment to delivery | A402, arXiv 2603.01179 |
| PQ credentials proposed for x402 | IETF draft-hopley-x402-pqc-credential-binding-01, 17 Nov 2026 |
| Chain params (10,000 QOR stake, 3,600 s window, ≤64 entries) | QoreChain REST `/qorechain/rdk/v1/params`; RDK 0.9.0 |
Anything else needs a source row here first.

---

## 3. Marketing sub-pages
| Shell page | Turnstile page | Why |
|---|---|---|
| `/product` | `/protocol` "How payments work" | the product is the payment protocol |
| `/trust` | `/security` "Why you can trust it" | PQ correctness + threat model is our trust story |
| `/pricing` | `/pricing` "What it costs" | sellers ask what a call costs and who pays gas |
| `/sources` (shell app page) | `/app/proof` (APP-FLOW S-18) | the "every line cited" idea becomes "every feature has a tx" |

### 3.1 `/protocol`
1. `PageHero eyebrow="Protocol" title="Two ways to pay, one rollup."` body: **x402 v2 on QoreChain, network cosmos:qorechain-diana. Pick one signed transfer per call, or a session that settles many calls in one post.**
2. `HowTo` title **Four things to look at in a payment.** steps: `The 402 quote` (do: Open the playground and press Request · see: price, payee, nonce and the ML-DSA-87 signature check) · `The signed payment` (do: Press Pay · see: the ML-DSA-44 transfer and its inbox position) · `The sealed answer` (do: Open the answer card · see: envelope size, recipient KEM key, aad) · `The batch` (do: Follow this payment · see: the anchor and the challenge countdown). Shell lays out 3 columns; use the first 3 here and put "The batch" as the `/protocol` §5 link — or pass all 4 only if `HowTo` grid is changed to `md:grid-cols-4` (own component, allowed).
3. `MoneyPathSection` (from `IncentiveSection` pattern: `Split` + autoplay + captions) — eyebrow **Money path** · title **Where 0.05 QOR goes.** · points: `Buyer balance` −0.05 in the rollup · `Seller balance` +0.05 at the next batch · `Final` after 3,600 s · `Withdrawn` to qor1 with a Merkle proof. Diagram rows from a recorded real call (E-09/E-11), never invented.
4. `PaymentCheckSection` (from `DocCheckSection` pattern) — eyebrow **Facilitator** · title **Six checks before a payment is posted.** — rows: signature (ML-DSA-44), quote match (payer, nonce, payee, amount), nonce vs replayed state, balance incl. pending, expiry, replay; one row animates a failure ("nonce 6 already used → refused, nothing posted").
5. `WhatYouGet` → `InkOrbitFeatures` props: `brand="Turnstile"` · `tag="What you get"` · `title={"Every call *paid,*\nevery batch signed"}` · `team={["Agent · buyer-a", "Assistant · MCP", "Seller · rating", "Seller · pqready", "Seller · oracle"]}` · `reportLabel="BATCH #"` · `collaboration={{ title: "One deposit, every seller", description: "A buyer deposits once into turnstile-1 and pays any seller on the network per call." }}` · `reports={{ title: "A receipt per batch", description: "Each settled batch has a receipt anyone can verify in the CLI, the browser or Solidity." }}` · `integrations={{ title: "Standard x402", description: "PAYMENT-REQUIRED, PAYMENT-SIGNATURE and PAYMENT-RESPONSE headers, plus the x402 MCP transport for assistants.", tools: ["x402", "MCP", "QoreX", "RDK"] }}` · `insights={{ title: "Calls per post", description: "Sessions settle many calls in one inbox post. Recorded from our own traffic on {date}.", values: <recorded series from PROOF.md traffic, e.g. calls per post per batch>, forecastFrom: <values.length> }}` — the component draws a forecast after `forecastFrom`; set it to the series length so nothing is forecast. **Never invent a series;** until traffic exists (P1.5), build the page with the `insights` card showing the recorded first-run numbers only. `className="ts-ink"`.
6. `tool-call` (chatcn) in a `Frame`: eyebrow **For assistants** · h2 **An assistant pays for a tool.** — show the MCP call `rollup_risk_rating {"rollupId":"turnstile-1"}` → payment required → paid → result; data from a recorded E-19 run.
7. `RulebookChangelog` → "Why now": eyebrow **Why now** · h2 **Agent payments changed four times this year.** · intro **Agents now pay for APIs by the call, and the cryptography they pay with has a deadline.** · `CHANGES`: `3 Nov 2026 · Scale · x402 passes 196M transactions on 12 chains (Fireblocks)` · `17 Nov 2026 · Draft · IETF draft proposes post-quantum credentials for x402` · `2026 · Research · USENIX Security '26: all 15 tested x402 facilitators broke a security rule` · `7 Jun 2026 · Launch · QoreChain mainnet: a quantum-safe L1 with rollups in minutes`. The counter (`NumberTicker`) shows **196M** "x402 transactions so far". Each item's `ref` = its source.
8. `FinalCta`.

### 3.2 `/security`
1. `PageHero eyebrow="Security" title="Signed, sealed and watched."` body: **Every payment is signed with ML-DSA-44, every answer sealed with ML-KEM-1024, every batch signed with ML-DSA-87, and a separate watchtower replays all of it.**
2. `TrustBeam` (heading false): left nodes **Agent** (sub "ML-DSA-44 key") · **Seller** (sub "ML-DSA-87 quote") → **Facilitator** (sub "6 checks") · **KEM registry** (sub "buyer's ML-KEM key") → **Inbox** (sub "turnstile-1") · **Watchtower** (sub "own key, replays", `good` styling) → final node **Anchored batch** (sub "ML-DSA-87", foreground fill). Beams in the same order as the shell. `LOG` (rows id · what · ref; ids from THREAT-MODEL.md): `TH-02 · replayed payment → refused · unique paymentId + nonce` / `TH-06 · amount or payee changed → signature fails · ML-DSA-44` / `TH-07 · old signed payment posted → quote pins nonce` / `TH-13 · wrong state root → challenged · watchtower` / `TH-15 · answer to a swapped key → seal only to registry key` / `TH-23 · Q-Day signature forgery → ML-DSA everywhere`. Left heading block: eyebrow **Why trust it** · h2 **The keys decide, not the operator.** · p **Nobody in the middle can change a payment, read an answer or slip in a bad batch without it showing on chain.**
3. `HowTo tone muted` title **Don't take our word for it.** steps: `Break a receipt` (/app/verify) · `Watch the drill` (/app/watchtower: the bad batch and our challenge tx) · `Read the threat model` (GitHub THREAT_MODEL.md).
4. FAQ block (same `Faq` component, layout from shell `/trust`), h2 **What security reviewers ask first.** using JUDGE-QA #8, #9, #6, #18, #16, #11.
5. `FinalCta`.

### 3.3 `/pricing`
1. `PageHero eyebrow="Pricing" title="What a call costs."` body: **Prices are set by each seller. These are the demo sellers' prices on testnet; the facilitator pays QoreChain gas and takes its fee inside the rollup.**
2. `Pricing` `PLANS` (the monthly/yearly toggle shows the same numbers; set `m` = `y`, or hide the toggle — own component, allowed):
   - **Per call (`exact`)** · who: one-off or high-value calls · 0.05 QOR per call · cta Pay for a call → /app/playground · items: One signed transfer per call · On chain within one block · Sealed answer · Receipt after finality.
   - **Session (`batch-settlement`)** (featured) · who: agents calling the same API often · 0.001–0.002 QOR per call · cta Open a session → /app/playground?mode=session · items: One post settles 50 calls · Credit limit set by the seller · Cheating is provable on chain · Same sealed answers.
   - **Run your own** · who: sellers and facilitators · free, open source · cta Integrate → /app/integrate · items: Seller middleware for Hono and Next · Buyer SDK and CLI · MCP paid tools · Any facilitator that speaks the scheme.
3. `HowTo` title **Start with one route.** steps: install `@turnstile/seller` · add a price · withdraw after finality.
4. Compare table (shell's "Compare plans" markup): rows `Settles on QoreChain` ✓✓✓ · `Sealed answers (ML-KEM-1024)` ✓✓✓ · `One post per call` ✓ – – · `One post per many calls` – ✓ – · `Needs a session account` – ✓ – · `Self-hosted` – – ✓.
5. `FinalCta`.

---

## 4. Navigation
### 4.1 `SiteHeader` (marketing)
- Brand: `<Mark/>` + **Turnstile** (desktop and mobile sheet title).
- `LINKS`: `/#how` How it works · `/protocol` Protocol · `/security` Security · `/pricing` Pricing · `/app/proof` Proof.
- Right: `ThemeToggle` + primary **Pay for a call** → `/app/playground` (same classes as the shell's "Check a shipment").
- Mobile sheet footer line: **turnstile-1 on QoreChain testnet · every payment on chain**.

### 4.2 App shell `(app)` (not in the NiryatIQ landing; built in P6 per APP-FLOW §2)
Top bar, same height/hairline/backdrop as `SiteHeader`: `<Mark/>` Turnstile · nav **Overview · Playground · Sellers · Ledger · Watchtower · Proof** · right: **Verify a receipt** (quiet link) · **Integrate** (quiet link) · `ThemeToggle`. Mobile: the shell's `Sheet` pattern. No primary button in the app header (each screen has its own one primary action).

---

## 5. Remove (no NiryatIQ content may ship)
- Pages and folders: `app/(app)/{start,sources,ask,documents,shipments,ship}`, `components/{ask,start,pack}`, `lib/engine`, `lib/data`, `lib/hs-format`, `lib/format` (INR), `data/`, `public/demo/*.pdf`, `public/shots/*`, `public/{file,globe,next,vercel,window,world-dots}.svg` unless used.
- Components: `PackPreview`, `SiteFooter`, `IncentiveSection`/`DocCheckSection` bodies (patterns kept, content replaced).
- Strings: NiryatIQ, Niryat, exporter, shipment, tariff, HS code, ICEGATE, DGFT, CBIC, GST, RoDTEP, RoSCTL, CBAM, CETA, AEPC, EEPC, Ramesh, Priya, Tiruppur, ₹, lakh, rupee, "LogiTHON", "Team Paradigm", "port-stamp".
- Icons: `BadgeIndianRupee`, `IndianRupee`, `Ship`, `Landmark`, `IdCard`, `Package` (unless reused with Turnstile meaning).
- The stale comment at the top of `globals.css` ("night-shift navy… Saffron (--brand)") — replace with a one-line Turnstile comment; the values are unchanged.

## 6. Assets needed
| Asset | Spec | Made by |
|---|---|---|
| `Mark` (SVG, 24×24, `currentColor`) | A turnstile seen from above: a circle (r 10.25, stroke 1.5 — same as the shell) with three arms at 120° from the centre (stroke 1.8, round caps) | agent, in `Mark.tsx` [ASSUMED: owner reviews] |
| Favicon | `app/icon.svg` = `Mark` on `--bg`; `apple-icon.png` 180×180 | agent |
| OG image `public/og.png` | 1200×630: headline + hero pipeline screenshot, light theme | agent (`tools/shoot.mjs` + crop) |
| Cover image | 1920×1080 (project page), same composition | agent + owner |
| Playground screenshot for `/protocol` (`Safari` frame) | 1440×900 light | agent after P6.3 |
| Video | ≤ 3 min | owner |

## 7. New 21st.dev components (≤ 10 retrievals; owner rotates logins)
`21st search "<query>" --type c --limit 5` → pick → `21st get <id>` → save under `components/ui/` with a header comment `// 21st.dev "<name>" by <author>`; internals untouched, tokens only. Landing needs none of them (it is complete with the shell); they serve the app (DESIGN-SYSTEM §4):
| # | Query | Where |
|---|---|---|
| 1 | `vertical stepper progress` | S-11 playground steps |
| 2 | `code block tabs copy` | S-20 integrate, `/pricing` "Start with one route" |
| 3 | `terminal typing animation` | `/protocol` "an agent pays" (CLI run, recorded output) |
| 4 | `data table expandable rows` | S-14 ledger, S-12 sellers |
| 5 | `json viewer tree` | quote / receipt raw view |
| 6 | `timeline activity feed` | S-17 drill timeline, S-10 recent events |
| 7 | `file drop zone` | S-16 verify |
| 8 | `status uptime bar` | S-17 heartbeat |
| 9 | `ticket card` | S-11 payment ticket (DESIGN-SYSTEM §0 signature moment) |
| 10 | `comparison table` (spare) | §2.7 if the plain table looks thin |

## 8. Acceptance (P6.1)
| ID | Check | How |
|---|---|---|
| L-01 | No shell content left | `rg -i "niryat|exporter|shipment|tariff|ramesh|priya|icegate|dgft|₹|lakh|logithon" apps/web/src` returns nothing |
| L-02 | 21st components unchanged | `diff` each file in §1.2/§1.4 marked **copy** against the shell → identical |
| L-03 | Screenshots | `node tools/shoot.mjs docs/screens/P6.1 / /protocol /security /pricing light` and `dark`, at 393 and 1440 px; looked at, no overflow, no clipped hero nodes |
| L-04 | Performance | Lighthouse (mobile) perf ≥ 90, LCP ≤ 2 s, CLS ≤ 0.05 on `/` |
| L-05 | Accessibility | axe (Playwright) 0 serious/critical on all 4 pages; keyboard path hero CTA → judge path links works; `prefers-reduced-motion` stops marquee/beams/pulses |
| L-06 | Live numbers honest | `/` values equal `/api/v1/status` at the same time; with the API down, the section shows the fallback line, not zeros |
| L-07 | Links | every href on the 4 pages returns 200 (`node tools/check-docs.mjs` link mode or a Playwright crawl) |
| L-08 | Copy matches this spec | headline, CTAs and section titles grep-equal §2 |
| L-09 | Credits | README credits 21st.dev (RevOps Pipeline Hero by wrapcoders, Ink Orbit Features, Halftone Wordmark Footer), Magic UI, chatcn, shadcn, Allo font; `TWENTY_FIRST_REFERRAL_URL` constant unchanged |
