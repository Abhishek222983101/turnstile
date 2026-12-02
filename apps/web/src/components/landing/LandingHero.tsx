"use client";

import { ArrowDownToLine, BadgeCheck, Bot, Coins, FileSignature, Hash, KeyRound, Layers, LockKeyhole, MessagesSquare, TriangleAlert, Wallet } from "lucide-react";
import RevopsPipelineHero, { type PartnerLogo, type PipelineNode, type QueryPreset } from "./pipeline-hero";

const ic = "size-[18px] text-foreground";
const sw = 1.6;

/* Node ids are fixed by the hero's path layout; names and icons are ours. */
const SOURCES: PipelineNode[] = [
  { id: "salesforce", name: "AI agent", role: "source", status: "x402 client · buyer SDK", category: "Buyer", icon: <Bot className={ic} strokeWidth={sw} /> },
  { id: "intercom", name: "MCP assistant", role: "source", status: "paid tools · Claude, Cursor", category: "Buyer", icon: <MessagesSquare className={ic} strokeWidth={sw} /> },
  { id: "segment", name: "Signed quote", role: "source", status: "price + payee · ML-DSA-87", category: "Seller", icon: <FileSignature className={ic} strokeWidth={sw} /> },
  { id: "mailchimp", name: "Payment", role: "source", status: "qledger transfer · ML-DSA-44", category: "Payment", icon: <KeyRound className={ic} strokeWidth={sw} /> },
  { id: "snowflake", name: "Rollup deposit", role: "source", status: "one deposit, every seller", category: "Funds", icon: <Wallet className={ic} strokeWidth={sw} /> },
];

const DESTS: PipelineNode[] = [
  { id: "slack", name: "Sealed answer", role: "destination", status: "ML-KEM-1024 to the buyer's key", category: "Buyer", icon: <LockKeyhole className={ic} strokeWidth={sw} /> },
  { id: "linkedin", name: "Anchored batch", role: "destination", status: "state root · ML-DSA-87", category: "QoreChain", icon: <Layers className={ic} strokeWidth={sw} /> },
  { id: "hubspot", name: "Seller withdrawal", role: "destination", status: "Merkle proof after 1 h", category: "Seller", icon: <ArrowDownToLine className={ic} strokeWidth={sw} /> },
  { id: "salesforce-dest", name: "Settlement receipt", role: "destination", status: "verify: CLI, browser, Solidity", category: "Anyone", icon: <BadgeCheck className={ic} strokeWidth={sw} /> },
];

const dot = (tone: "ok" | "risk" | "hash" | "qor") => {
  const map = {
    ok: <span className="size-2 rounded-full bg-[var(--good)]" />,
    risk: <TriangleAlert className="size-3.5 text-[var(--risk)]" strokeWidth={2} />,
    hash: <Hash className="size-3.5 text-foreground" strokeWidth={2} />,
    qor: <Coins className="size-3.5 text-[var(--good)]" strokeWidth={2} />,
  };
  return <span className="flex size-4 items-center justify-center">{map[tone]}</span>;
};
const row = (id: string, name: string, tone: "ok" | "risk" | "hash" | "qor", dimmed?: boolean) => ({ id, name, company: "", lastSeen: "", avatar: dot(tone), ...(dimmed ? { dimmed: true } : {}) });

/* Values are the shape of a real call; the first one is the recorded call E-09 (inbox seq 20, tx 69D7211E…). */
const PRESETS: QueryPreset[] = [
  {
    id: "rate-rollup",
    label: "Rate a rollup",
    segments: [{ text: "Rate rollup " }, { text: "turnstile-1", bold: true }, { text: " for " }, { text: "0.05 QOR", bold: true }],
    activeSourceIds: ["salesforce", "segment", "mailchimp"],
    activeDestinationIds: ["slack", "linkedin"],
    contacts: [
      row("a1", "402 · quote signed", "ok"), row("a2", "Paid 0.05 QOR · ML-DSA-44", "qor"), row("a3", "Inbox post #20 · 69D7211E…", "hash"),
      row("a4", "Answer sealed · ML-KEM-1024", "ok"), row("a5", "Batch anchored · ML-DSA-87", "ok"), row("a6", "Withdrawable in 1 h", "ok", true),
    ],
  },
  {
    id: "pq-ready",
    label: "Is this wallet quantum-safe?",
    segments: [{ text: "How " }, { text: "quantum-ready", bold: true }, { text: " is " }, { text: "qor14hk7…zy49p", bold: true }, { text: "?" }],
    activeSourceIds: ["intercom", "segment", "mailchimp"],
    activeDestinationIds: ["slack", "linkedin"],
    contacts: [
      row("b1", "Paid tool call · MCP", "ok"), row("b2", "ML-DSA key registered", "ok"), row("b3", "ML-KEM key registered", "ok"),
      row("b4", "Classical-only txs: 0 of 20", "ok"), row("b5", "Report sealed to you", "ok"),
    ],
  },
  {
    id: "session",
    label: "50 calls, one post",
    segments: [{ text: "Pay " }, { text: "50 oracle calls", bold: true }, { text: " in " }, { text: "one", bold: true }, { text: " settlement" }],
    activeSourceIds: ["salesforce", "snowflake", "mailchimp"],
    activeDestinationIds: ["linkedin", "hubspot", "salesforce-dest"],
    contacts: [
      row("c1", "Session opened · credit limit set", "ok"), row("c2", "Voucher #50 · cumulative", "qor"), row("c3", "1 inbox post for 50 calls", "hash"),
      row("c4", "Seller withdraws · Merkle proof", "ok"), row("c5", "Receipt verifies · 6 checks", "ok"),
    ],
  },
];

const PARTNERS: PartnerLogo[] = ["QoreChain RDK", "QoreSeal", "QoreSign", "x402", "MCP", "Neon", "Vercel", "Railway"].map((n) => ({
  id: n, name: n, logo: <span className="text-[15px] font-semibold tracking-[-0.01em]">{n}</span>,
}));

export function LandingHero() {
  return (
    <RevopsPipelineHero
      showNavbar={false}
      eyebrow={<span>x402 v2 · QoreChain testnet · rollup turnstile-1</span>}
      headline="Pay-per-call APIs for AI agents, settled by a post-quantum rollup."
      subtitle="A seller puts a price on any route. An agent pays per call with an ML-DSA-44 signature from one deposit, gets an answer only it can open, and every payment settles on QoreChain in batches signed with ML-DSA-87."
      ctaLabel="Pay for a call"
      ctaHref="/app/playground"
      secondaryCtaLabel="See the proof"
      secondaryCtaHref="/app/proof"
      connectLabel="Pay"
      syncLabel="Settle"
      sources={SOURCES}
      destinations={DESTS}
      presets={PRESETS}
      defaultPresetId="rate-rollup"
      showPartnerStrip={false}
      backedByLabel="Built with"
      partners={PARTNERS}
      animatePulses
    />
  );
}
