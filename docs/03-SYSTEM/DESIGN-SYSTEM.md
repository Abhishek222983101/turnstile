---
doc: design-system
purpose: The visual and interaction rules for apps/web. §0–§1 are hard rules; read them before any UI change.
status: active
last_updated: 2026-12-02
---
# Turnstile design system

Order of skills: `frontend-design` (direction) → `charles-design-laws` + UX laws (structure) → build → `charles-unslop` (audit) → `charles-ux-animation` (motion) → `charles-polish` → `npx impeccable detect http://localhost:3000/<route>` clean → `node tools/shoot.mjs` at 1920 and 390 px, light and dark.
Shell: copied from the owner's NiryatIQ landing (credited in README as "UI shell"). Its 21st.dev / Magic UI components are kept intact: **content and props only**.

## 0. Direction
| | |
|---|---|
| **Subject** | Paying for one API call with post-quantum keys and proving it settled |
| **Audience** | A judge with 3 minutes; an API seller deciding whether to add a middleware; an agent developer reading code |
| **Primary job** | "Let me pay for a call, then show me where that payment went." |
| **World** | Transit gates and tickets: a turnstile, a punched ticket stub, a ledger book, a station board of arrivals |
| **Character** | Exact, quiet, technical. A station master who shows you the timetable, not a crypto casino |
| **Signature moment** | **The ticket.** Each paid call is drawn as a ticket stub that moves through its life: *Quoted* (price, payee) → *Punched* (ML-DSA-44 signature, inbox tx) → *Sealed* (ML-KEM envelope) → *Batched* (batch #n) → *Anchored* (ML-DSA-87) → *Final*. Each stage punches a hole and adds a mono line. This is the only rich moment in the app |
| **Concept line** | "Every call paid, every batch signed, every answer sealed." |

[ASSUMED] palette and world; the owner may retune before P-UI starts.

## 1. Hard rules (20 anti-slop tricks + UX laws). Breaking one needs a DECISIONS entry.
1. No purple, no gradients (backgrounds or text), no glows or coloured shadows, no blobs, orbs or blurred shapes.
2. One cool neutral background; **one accent** (gate yellow) on under 5% of the screen: the primary button, the active step, the ticket punch.
3. Depth = a surface one step lighter + a hairline border at 6–10% ink opacity. One soft shadow allowed: the ticket.
4. No emoji. Icons: lucide, 18 px, stroke 1.5, only where they explain something. No icon tile on every card.
5. No pill badge above the headline. No stat banner of unmeasured numbers. No testimonials, user counts or star ratings.
6. Copy says what it does and for whom. Banned: seamless, unlock, supercharge, revolutionize, all-in-one, AI-powered, "!".
7. Left-aligned text; the right side holds the product (ticket, pipeline). Don't centre everything.
8. One filled primary button per screen, at most one quiet secondary. Primary height 44–48 px.
9. Sentence case. No small all-caps tracked labels. Exception: the ticket's stage stamps (real tickets are stamped).
10. Headings weight 400–500; hierarchy from size. Don't accent one word in a headline.
11. Numbered markers only for real sequences (FL-01 steps, How it works).
12. Every number sits next to what it measures, its source and its time ("312 calls · from chain · 14 s ago").
13. Nothing moves on its own. Motion only on user action, one easing curve, `prefers-reduced-motion` respected.
14. Cards make one specific claim ("Answers sealed to the buyer's registry key with ML-KEM-1024"), never "Smart security".
15. Spacing only 4, 8, 12, 16, 24, 32, 48, 64, 96 px; landing sections 80–128 px apart.
16. Radius: tags 4–6 · buttons/inputs 8–10 · cards 12–16. Nested radius = outer − padding.
17. Hit targets ≥ 44×44 touch, ≥ 40×40 mouse (pseudo-element if the visual is smaller).
18. Feedback within 400 ms (pressed state same frame; spinner only after 300 ms, held ≥ 500 ms; skeleton after 1 s).
19. Never hide technical truth, but reveal it gradually (Tesler): plain sentence first, raw JSON in a details sheet.
20. Every hash, address and batch number: mono, truncated middle (`qor14hk7…zy49p`), copy button, link.

UX law order for every screen: primary goal → shortest path → obvious next action → remove distractions → immediate feedback → prevent errors → preserve work → confirm completion. When laws conflict, choose clarity, accessibility, user control and task completion.

## 2. Tokens (CSS variables in `apps/web/src/app/globals.css`, mapped in Tailwind v4 `@theme inline`)
Token names are the NiryatIQ ones so the copied components keep working.

### Colour: light (default)
| Token | Value | Use |
|---|---|---|
| `--bg` | `#F2F3F0` | page (cool paper) |
| `--surface` | `#FAFAF8` | cards, ticket |
| `--surface-2` | `#E9EBE6` | insets, table headers |
| `--ink` | `#14181F` | primary text |
| `--ink-muted` | `#5B626C` | secondary text |
| `--hairline` | `rgb(20 24 31 / 0.08)` | borders |
| `--brand` / `--accent` | `#E8B400` | gate yellow: primary action, punch, active step |
| `--accent-ink` | `#14181F` | text on accent (dark text on yellow) |
| `--good` | `#0E7C5A` | VALID, final, paid |
| `--warn` | `#A86A00` | pending, in window |
| `--risk` | `#B42318` | NOT VALID, fraud, refused |
| `--stamp` | `#2B4C9B` | ticket stage stamps, anchor marks |

### Colour: dark
`--bg #0E1116` · `--surface #151A21` · `--surface-2 #1C222B` · `--ink #E8ECF1` · `--ink-muted #9AA4B0` · `--hairline rgb(232 236 241 / 0.08)` · `--accent #F5C518` · `--accent-ink #0E1116` · `--good #3FBF8F` · `--warn #E3A33A` · `--risk #F0675B` · `--stamp #7D9BE8`.
Contrast ≥ 4.5:1 for body text in both themes; check `--accent` only as a fill with `--accent-ink` text, never as text on `--bg`.

### Type
| Role | Font | Size / line height | Weight |
|---|---|---|---|
| Display (hero) | Instrument Serif | 56/60 (mobile 36/40) | 400 |
| H1 | Allo | 28/34 | 500 |
| H2 | Allo | 20/28 | 500 |
| Body | Allo | 16/24 | 400 |
| Small | Allo | 14/20 | 400 |
| Hashes, amounts, addresses, code | IBM Plex Mono | context size | 500 |
| Ticket stamps | IBM Plex Mono | 11, tracking 0.08em, uppercase | 600 |
Max line 72 characters. Amounts: `0.001 QOR` (6 decimals max, en-US grouping).

### Layout
12-col grid, max width 1200 px. Playground: steps 7 cols + ticket 5 cols; one column on mobile with the ticket as a sticky top strip.

### Motion
- `--ease: cubic-bezier(0.22, 1, 0.36, 1)` for all enters; exits 20–30% shorter.
- Hover/press 120–180 ms (press scale 0.97); enter 300–500 ms (opacity + 8 px y); sheet 280 ms.
- **Ticket punch:** stage line slides in 300 ms; 100 ms later the punch hole appears (scale 1.15 → 1, 200 ms). Only on user action (paying), never on page load.
- Number Flow on live counters (only changed digits roll).
- Reduced motion: no transforms, everything appears at once.

## 3. Screens (S-xx from APP-FLOW)
| ID | Layout | Primary action | Notes |
|---|---|---|---|
| S-01 | landing sections 1–10 (APP-FLOW §2) | Pay for a call | pipeline hero right side; live numbers with source line |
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
**Keep intact (21st.dev / Magic UI, copied from the shell; content and props only):** `animated-beam`, `border-beam`, `globe`, `marquee`, `number-ticker`, `dot-pattern`, `grid-pattern`, `animated-grid-pattern`, `safari`, `tool-call`, plus shell sections `LandingHero`, `pipeline-hero`, `HowItWorks`, `HowTo`, `SourceMarquee`, `TrustBeam`, `HubDiagram`, `ink-orbit-features`, `Faq`, `FinalCta`, `halftone-wordmark-footer`, `SiteHeader`, `SiteFooter`, `ThemeToggle`, `Mark`, `Frame`.
Remove all leftover shell wording (grep `Niryat`, `rupee`, `export`, `tariff`, `₹`) before deploy.

**shadcn base, restyled to our tokens:** Button, Input, Textarea, Tabs, Table, Sheet, Popover, Tooltip, Progress, Switch, Sonner, Skeleton, Accordion.

**Custom (ours):** `Ticket`, `TicketStage`, `Stepper`, `HashChip` (mono, middle-truncated, copy, link), `AmountQor`, `StatCard` (value + source + age), `BatchStatusChip`, `CheckRow` (receipt check ✓/✗), `VerdictStamp` (VALID / NOT VALID), `CountdownFinal`, `Heartbeat`, `CodeBlock`, `JurorTable`.

**New 21st.dev components to fetch** (owner rotates logins; ~10 retrievals). Run `21st search "<query>" --limit 5`, pick, `21st get <id>`; keep internals, restyle via tokens only:
| # | Query | Use |
|---|---|---|
| 1 | `ticket card` / `boarding pass` | base for the signature `Ticket` |
| 2 | `vertical stepper progress` | S-11 steps |
| 3 | `code block tabs copy` | S-20, README-like snippets |
| 4 | `terminal typing animation` | landing "how an agent pays" block |
| 5 | `data table expandable rows` | S-14 batches, S-12 sellers |
| 6 | `json viewer tree` | raw quote / receipt sheets |
| 7 | `timeline activity feed` | S-17 drill timeline, S-10 recent events |
| 8 | `file drop zone upload` | S-16 receipt drop |
| 9 | `comparison table` | landing related-work table |
| 10 | `status uptime bar` / `heartbeat` | S-17 heartbeat |
| 11 | `bento grid features` (spare) | landing features if orbit doesn't fit |
| 12 | `copy button address` (spare) | `HashChip` |

## 5. Accessibility checklist
Full keyboard path through FL-01; visible focus ring (2 px accent outline + 2 px offset; on yellow fills use ink outline); labels on every input; `aria-live="polite"` on the stepper and ticket so screen readers hear each stage; status never by colour alone (✓/✗ icons + text); targets ≥ 44 px; 200% zoom without horizontal scroll; Playwright + axe test on every app route in CI.
