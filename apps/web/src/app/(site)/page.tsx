import Link from "next/link";
import { ArrowRight, BadgeCheck, Layers, ShieldCheck } from "lucide-react";
import { LandingHero } from "@/components/landing/LandingHero";
import { Eyebrow, Frame } from "@/components/landing/Frame";
import { SourceMarquee } from "@/components/landing/SourceMarquee";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { HowTo } from "@/components/landing/HowTo";
import { LiveNumbers } from "@/components/landing/LiveNumbers";
import { Faq } from "@/components/landing/Faq";
import { FinalCta } from "@/components/landing/FinalCta";

export const dynamic = "force-dynamic";

const EXPLORE = [
  { href: "/app/overview", icon: Layers, title: "The live system", text: "Every service lit by its real health, the payments, batches and withdrawals as they happen." },
  { href: "/security", icon: ShieldCheck, title: "Why you can trust it", text: "Post-quantum signatures and encryption end to end, an independent watchtower, and the attacks we checked for." },
  { href: "/app/proof", icon: BadgeCheck, title: "Every proof", text: "Each feature next to its code and its transaction on QoreChain, checked against the chain just now." },
];
const RELATED = [
  ["PQ-402", "x402 with post-quantum credentials; settles each call on chain", "We batch: one inbox post per payment (or per session), not one contract call per payment."],
  ["Tollgate", "payment channels with escrow per buyer-seller pair", "One deposit pays every seller; no per-pair escrow; withdrawals with receipts."],
  ["LAZARUS", "a rollup with a 402 demo", "x402 v2 wire format, a facilitator API, signed quotes and sealed answers."],
  ["MCPay", "paid MCP tools on other chains", "ML-DSA payments, ML-KEM sealed answers, QoreChain settlement."],
];

export default function Home() {
  return (
    <>
      <LandingHero />
      <SourceMarquee />
      <Frame id="how" inner="py-16 md:py-24"><HowItWorks /></Frame>
      <Frame tone="muted" inner="py-16 md:py-24">
        <HowTo
          title="Check it in 60 seconds."
          intro="No wallet, no sign-up. Three clicks show you a real payment, its batch and its proof."
          steps={[
            { title: "Pay for one call", do: "Open the playground and press Pay 0.05 QOR on the rollup rating API.", see: "the 402 quote, the signed payment and its inbox transaction on QoreChain, with the diagram lighting up step by step.", href: "/app/playground", cta: "Open the playground" },
            { title: "Follow the payment", do: "Click Follow this payment at the end.", see: "the batch it landed in, its ML-DSA-87 anchor and the minutes left in the challenge window.", href: "/app/ledger", cta: "See the ledger" },
            { title: "Break a receipt", do: "Open a settlement receipt and switch on Tamper.", see: "NOT VALID, and which of the 6 checks failed.", href: "/app/ledger#verify", cta: "Verify a receipt" },
          ]}
        />
      </Frame>
      <Frame inner="py-16 md:py-24">
        <Eyebrow>Explore</Eyebrow>
        <h2 className="font-display max-w-[20ch] text-[42px] leading-[0.98] md:text-[60px]">Everything behind that payment.</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {EXPLORE.map(({ href, icon: Icon, title, text }) => (
            <Link key={href} href={href} className="group flex flex-col rounded-md border border-hairline bg-surface p-6 transition-colors hover:border-hairline-strong">
              <span className="flex size-10 items-center justify-center rounded-[5px] border border-hairline bg-background"><Icon className="size-[18px]" strokeWidth={1.6} /></span>
              <p className="mt-5 text-[18px] font-medium">{title}</p>
              <p className="mt-1.5 flex-1 text-[14px] leading-6 text-muted-foreground">{text}</p>
              <span className="mt-6 inline-flex items-center gap-1.5 text-[14px]">Open <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={1.75} /></span>
            </Link>
          ))}
        </div>
      </Frame>
      <Frame tone="muted" inner="py-16 md:py-24">
        <Eyebrow>Live from QoreChain</Eyebrow>
        <h2 className="font-display text-[42px] leading-[0.98] md:text-[60px]">The network right now.</h2>
        <p className="mt-4 max-w-[52ch] text-[16px] leading-7 text-muted-foreground">Read from the chain and our index. Every number links to its source on the live page.</p>
        <LiveNumbers />
      </Frame>
      <Frame inner="py-16 md:py-24">
        <Eyebrow>Related work</Eyebrow>
        <h2 className="font-display max-w-[22ch] text-[40px] leading-[0.98] md:text-[56px]">Who else does pay-per-call, and how we differ.</h2>
        <div className="mt-10 overflow-x-auto border border-hairline bg-surface">
          <table className="w-full min-w-[640px] text-left text-[14px]">
            <thead><tr className="border-b border-hairline font-mono text-[12px] text-muted-foreground"><th className="px-4 py-3 font-normal">Project</th><th className="px-4 py-3 font-normal">What it does</th><th className="px-4 py-3 font-normal">How Turnstile differs</th></tr></thead>
            <tbody>{RELATED.map(([a, b, c]) => <tr key={a} className="border-b border-hairline last:border-0"><td className="px-4 py-3 font-medium">{a}</td><td className="px-4 py-3 text-muted-foreground">{b}</td><td className="px-4 py-3">{c}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="mt-3 text-[13px] text-muted-foreground">We learned from these projects' public pages; no code was copied.</p>
      </Frame>
      <Frame id="faq" tone="muted" inner="py-16 md:py-24">
        <div className="grid gap-10 md:grid-cols-[minmax(0,320px)_1fr]">
          <div><Eyebrow>Questions</Eyebrow><h2 className="font-display text-[40px] leading-[0.98] md:text-[52px]">What builders and judges ask first.</h2><p className="mt-4 text-[14px] leading-6 text-muted-foreground">Every answer links to a test or a transaction on the <Link className="underline underline-offset-2" href="/app/proof">proof page</Link>.</p></div>
          <Faq />
        </div>
      </Frame>
      <Frame inner="py-16 md:py-20"><FinalCta /></Frame>
    </>
  );
}
