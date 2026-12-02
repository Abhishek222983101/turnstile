---
doc: design-system
purpose: The visual and interaction rules for apps/web. §0–§1 are hard rules; read them before any UI change.
status: active
last_updated: 2026-12-02
reads_with: [03-SYSTEM/LANDING-SPEC.md]
---
# Turnstile design system

Order of skills: `frontend-design` (direction) → `charles-design-laws` + UX laws (structure) → build → `charles-unslop` (audit) → `charles-ux-animation` (motion) → `charles-polish` → `npx impeccable detect http://localhost:3000/<route>` clean → `node tools/shoot.mjs` at 1920 and 390 px, light and dark.
Shell: copied from the owner's NiryatIQ landing (github.com/Abhishek222983101/niryatiq; credited in README as "UI shell"). Its 21st.dev / Magic UI components are kept intact: **content and props only**. The landing and marketing pages are specified line by line in `LANDING-SPEC.md`; this file covers tokens, rules and the app screens.

## 0. Direction
| | |
|---|---|
| **Subject** | Paying for one API call with post-quantum keys and proving it settled |
| **Audience** | A judge with 3 minutes; an API seller deciding whether to add a middleware; an agent developer reading code |
| **Primary job** | "Let me pay for a call, then show me where that payment went." |
| **World** | The shell's world, unchanged: engineered paper. Hairline rails, corner ticks and faint grids on every section (`Frame`), Instrument Serif display headings, mono for anything that is data. Turnstile adds one object to it: the **ticket** (a paid call) |
| **Character** | Exact, quiet, technical. A station master who shows you the timetable, not a crypto casino |
| **Signature moment** | **The ticket** (app only, S-11). Each paid call is drawn as a ticket stub in the shell's paper style that moves through its life: *Quoted* (price, payee) → *Punched* (ML-DSA-44 signature, inbox tx) → *Sealed* (ML-KEM envelope) → *Batched* (batch #n) → *Anchored* (ML-DSA-87) → *Final*. Each stage adds a mono line and a stamp in the shell's stamp style (`border-[1.5px] font-mono text-[10.5px] tracking-[0.05em]`, the same as the shell's REQUIRED/CLAIM tags). This is the only rich moment in the app |
| **Concept line** | "Every call paid, every batch signed, every answer sealed." |

Palette: **the shell's palette, unchanged** [OBSERVED in the shell's `globals.css`]: ink-on-paper neutrals with ink as the primary (`--brand` = ink), `--signal` blue for progress and active steps, `--good` / `--warn` / `--risk` / `--stamp` for status. The earlier "gate yellow" idea is dropped: it would fight the copied 21st components. [ASSUMED, owner to confirm] no extra brand accent; if the owner wants one, it replaces `--signal` only.

## 1. Hard rules (20 anti-slop tricks + UX laws). Breaking one needs a DECISIONS entry.
1. No purple, no gradients (backgrounds or text), no glows or coloured shadows, no blobs, orbs or blurred shapes.
2. One neutral background (`--bg`); the primary action is ink-filled (`--brand`); **one accent**, `--signal` blue, on under 5% of the screen: active step, progress rail, the ticket's current stage. Status colours only for status.
3. Depth = a surface one step lighter + a hairline border (`--hairline` 7%, `--hairline-strong` 13% ink, as in the shell). One soft shadow allowed: the ticket (the shell's paper-sheet shadow `0_18px_40px_-24px_rgb(0_0_0/0.4)`).
4. No emoji. Icons: lucide, 18 px, stroke 1.5, only where they explain something. No icon tile on every card.
5. No pill badge above the headline. No stat banner of unmeasured numbers. No testimonials, user counts or star ratings.
6. Copy says what it does and for whom. Banned: seamless, unlock, supercharge, revolutionize, all-in-one, AI-powered, "!".
7. Left-aligned text; the right side holds the product (ticket, pipeline). Don't centre everything.
8. One filled primary button per screen, at most one quiet secondary. Primary height 44–48 px.
9. Sentence case. No small all-caps tracked labels. Exception: stamps (ticket stages, VALID / NOT VALID, batch status), drawn in the shell's stamp style.
10. Display headings in Instrument Serif 400 (`font-display`, the shell's sizes: h1 46/76 px, h2 40–64 px, leading 0.96–0.98); UI headings Allo 500. Hierarchy from size. Don't accent one word in a headline (the ink-orbit title's `*…*` italic is the component's own style and stays).
11. Numbered markers only for real sequences (FL-01 steps, How it works).
12. Every number sits next to what it measures, its source and its time ("312 calls · from chain · 14 s ago").
13. Nothing moves on its own. Motion only on user action, one easing curve, `prefers-reduced-motion` respected.
14. Cards make one specific claim ("Answers sealed to the buyer's registry key with ML-KEM-1024"), never "Smart security".
15. Spacing only 4, 8, 12, 16, 24, 32, 48, 64, 96 px; landing sections 80–128 px apart.
16. Radius from the shell: buttons 3 px (`rounded-[3px]`), icon tiles 5 px, cards/sections 6–8 px (`rounded-md`/`rounded-lg`), `--radius` 0.625 rem for shadcn parts. Keep the shell's squarer feel; don't round further.
17. Hit targets ≥ 44×44 touch, ≥ 40×40 mouse (pseudo-element if the visual is smaller).
18. Feedback within 400 ms (pressed state same frame; spinner only after 300 ms, held ≥ 500 ms; skeleton after 1 s).
19. Never hide technical truth, but reveal it gradually (Tesler): plain sentence first, raw JSON in a details sheet.
20. Every hash, address and batch number: mono, truncated middle (`qor14hk7…zy49p`), copy button, link.

UX law order for every screen: primary goal → shortest path → obvious next action → remove distractions → immediate feedback → prevent errors → preserve work → confirm completion. When laws conflict, choose clarity, accessibility, user control and task completion.

## 2. Tokens (copied unchanged from the shell's `globals.css`; Tailwind v4 `@theme inline` mapping unchanged) [OBSERVED]
Token names and values are the shell's, so the copied components keep working. Do not add colours; add a token only through DECISIONS.

### Colour: light (default theme; `ThemeProvider defaultTheme="light"`, no system switch)
| Token | Value | Use in Turnstile |
|---|---|---|
| `--bg` | `#fafafa` | page |
| `--surface` | `#ffffff` | cards, ticket |
| `--surface-2` | `#f4f4f5` | muted frames (`tone="muted"` = `bg-surface-2/40`), insets |
| `--ink` | `#09090b` | text |
| `--ink-muted` | `#5f6068` | secondary text |
| `--hairline` / `--hairline-strong` | `rgb(9 9 11 / 0.07)` / `0.13` | borders, rails |
| `--brand` / `--brand-hover` / `--brand-ink` | `#09090b` / `#27272a` / `#ffffff` | primary button (ink fill) |
| `--brand-soft` | `rgb(9 9 11 / 0.05)` | pressed/selected rows |
| `--signal` | `#1d3cff` | the one accent: progress rail, active step, current ticket stage |
| `--good` / `--good-soft` | `#0f7b4b` / 9% | paid, final, VALID, watchtower synced |
| `--warn` / `--warn-soft` | `#92560a` / 10% | pending, in challenge window |
| `--risk` / `--risk-soft` | `#c2261b` / 7% | NOT VALID, fraud, refused |
| `--stamp` | `#1f47b8` | stamps: SEALED, ANCHORED, batch numbers |
| `--ease` | `cubic-bezier(0.22, 1, 0.36, 1)` | every transition |

### Colour: dark (`.dark`)
`--bg #0b0b0c` · `--surface #121214` · `--surface-2 #1a1a1d` · `--ink #ededef` · `--ink-muted #a1a1aa` · `--hairline rgb(237 237 239 / 0.08)` · `--hairline-strong 0.14` · `--brand #ededef` (ink-on-dark primary) · `--brand-ink #0b0b0c` · `--good #3fd08f` · `--warn #f0b44a` · `--risk #f4766a` · `--stamp #9bb2f4` · `--signal #7d93ff`.
`.paper` scope (always-light sheet) exists in the shell: use it for the ticket and the receipt view so they read as documents in dark mode too.

### Type (fonts loaded in `app/layout.tsx` exactly as in the shell)
| Role | Font (CSS var) | Size / line height | Weight |
|---|---|---|---|
| Display h1 (PageHero, hero) | Instrument Serif (`--font-display-face`, class `font-display`) | 46 → 76 px, leading 0.96 | 400 |
| Display h2 (sections) | Instrument Serif | 40 → 64 px, leading 0.98 | 400 |
| UI headings, body | Allo variable (`--font-allo`, local `AlloVariable.woff2`, SIL OFL 1.1) | body 15–17 / 24–28 px; card titles 18 px | 400 / 500 |
| Small | Allo | 13–14 / 20 px | 400 |
| Hashes, amounts, addresses, code, eyebrows | IBM Plex Mono (`--font-plex-mono`) | 11–13 px (eyebrow 12) | 400–600 |
Max line ~56 ch for intros (`max-w-[52ch]` in the shell). Amounts: `0.05 QOR` (≤ 6 decimals, en-US grouping).

### Layout
The shell's frame: max width 1200 px with `border-x border-hairline` rails, section padding `py-16 md:py-24` (hero/CTA `py-20 md:py-28`), `px-5 md:px-10`, corner ticks. App pages reuse `Frame` without the corner ticks inside dense tables. Playground: steps 7 cols + ticket 5 cols; one column on mobile with the ticket as a sticky top strip.

### Motion
- `--ease` for all enters; exits 20–30% shorter. Hover/press 120–180 ms (press scale 0.97–0.98, as the shell's buttons); enter 300–500 ms (opacity + 8 px y); sheet 280 ms.
- Ambient motion only where the shell already has it (marquee, hero pulses, beams, grid pattern); all stop under `prefers-reduced-motion`.
- **Ticket punch:** stage line slides in 300 ms; 100 ms later the stamp appears (scale 1.15 → 1, 200 ms). Only on user action (paying), never on page load.
- Number Flow / `NumberTicker` on live counters (only changed digits roll).

## 3. Screens (S-xx from APP-FLOW)
| ID | Layout | Primary action | Notes |
|---|---|---|---|
| S-01 | landing, 10 sections in LANDING-SPEC §2 (+ `/protocol`, `/security`, `/pricing` in §3) | Pay for a call | NiryatIQ shell; live numbers with source line |
| S-10 | 4 stat cards (calls, batches + % anchored, withdrawals, QOR settled) + recent batches table + watchtower heartbeat | Pay for a call | numbers from `/status` with "updated Xs ago" |
| S-11 | stepper (Request → Pay → Receive → Open → Follow) + ticket | changes per step (one at a time) | session-mode toggle, "Use my wallet" quiet link |
| S-12 | table: seller, route, price, calls, earned, withdrawn | — | row → S-13 |
| S-13 | earnings card + withdrawable card + calls table + receipts list | Withdraw | countdown when not final |
| S-14 | table: batch #, txs, anchor ✓, posted at, final in / final | — | status chips good/warn/risk |
| S-15 | header (roots, anchor sig, submitter) + tx list + receipt + challenge status | Verify receipt | raw JSON in a sheet |
| S-16 | drop zone / paste + 6 check rows + tamper toggle | Verify | result as a large VALID / NOT VALID stamp |
| S-17 | heartbeat strip + detections table + drill timeline | — | lag in blocks, last replay time |
| S-18 | juror table: PR → feature → file:line → tx → status | — | export as Markdown |
| S-19 | session header + calls list + voucher total + redemption | Close and redeem | calls-per-post ratio |
| S-20 | tabs: Seller / Buyer / MCP; code blocks with copy | Copy | |

## 4. Components
**Keep intact (third-party, copied byte for byte; props only):** 21st.dev `pipeline-hero` (RevOps Pipeline Hero), `ink-orbit-features`, `halftone-wordmark-footer`; Magic UI `marquee`, `animated-beam`, `animated-grid-pattern`, `grid-pattern`, `number-ticker`, `border-beam`, `dot-pattern`, `globe`, `safari`; chatcn `tool-call`. Full origin table: LANDING-SPEC §1.
**Shell sections (owner's own; layout kept, constants and copy replaced per LANDING-SPEC):** `LandingHero`, `Frame`/`Eyebrow`, `SourceMarquee`, `HowItWorks`, `HubDiagram`, `Diagram`, `HowTo`, `PageHero`, `FinalCta`, `Faq`, `TrustBeam`, `WhatYouGet`, `ProductDiagrams` (patterns), `RulebookChangelog`, `Pricing`, `LandingFooter`, `SiteHeader`, `ThemeToggle`, `Mark` (new drawing). Dropped: `PackPreview`, `SiteFooter` (unused in the shell).
Leftover shell wording check: LANDING-SPEC §5 and acceptance L-01.

**shadcn base, restyled to our tokens:** Button, Input, Textarea, Tabs, Table, Sheet, Popover, Tooltip, Progress, Switch, Sonner, Skeleton, Accordion.

**Custom (ours):** `Ticket`, `TicketStage`, `Stepper`, `HashChip` (mono, middle-truncated, copy, link), `AmountQor`, `StatCard` (value + source + age), `BatchStatusChip`, `CheckRow` (receipt check ✓/✗), `VerdictStamp` (VALID / NOT VALID), `CountdownFinal`, `Heartbeat`, `CodeBlock`, `JurorTable`.

**New 21st.dev components to fetch:** the list, queries and placement are in LANDING-SPEC §7 (≤ 10 retrievals; the landing needs none, they serve the app screens).

## 5. Accessibility checklist
Full keyboard path through FL-01; visible focus ring (2 px `--ring` = ink outline + 2 px offset; on ink-filled buttons use `--bg` outline); labels on every input; `aria-live="polite"` on the stepper and ticket so screen readers hear each stage; status never by colour alone (✓/✗ icons + text); targets ≥ 44 px; 200% zoom without horizontal scroll; Playwright + axe test on every app route in CI.
