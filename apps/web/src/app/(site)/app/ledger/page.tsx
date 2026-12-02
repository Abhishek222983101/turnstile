import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { VerifyPanel } from "@/components/app/VerifyPanel";
import { listBatches, listReceipts } from "@/lib/data";
import { EXPLORER } from "@/data/evidence";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ledger and receipts · Turnstile" };

const left = (iso?: string) => { if (!iso) return "—"; const m = Math.round((Date.parse(iso) - Date.now()) / 60000); return m > 0 ? `${m} min left` : "closed"; };

export default async function Ledger({ searchParams }: { searchParams: Promise<{ seq?: string }> }) {
  const { seq } = await searchParams;
  const [{ items }, receipts] = await Promise.all([listBatches(30), listReceipts()]);
  const mine = seq ? items.find((b) => Number(seq) > b.inboxFrom && Number(seq) <= b.inboxTo)?.index : undefined;
  return (
    <>
      <PageHero eyebrow="Judge path · steps 2 and 3" title="Follow the payment. Break a receipt.">Payments land in the rollup inbox, then in an anchored batch, then become withdrawable after the 1 hour challenge window. Every receipt can be checked, and made to fail.</PageHero>
      <Frame inner="py-12 md:py-16">
        {seq && <p className="mb-4 border border-signal bg-[var(--brand-soft)] px-3 py-2 text-[14px]">Your payment (inbox post #{seq}) is in {mine !== undefined ? <Link className="underline" href={`/app/ledger/${mine}`}>batch #{mine}</Link> : "the next batch (the operator batches every few minutes)"}.</p>}
        <div className="overflow-x-auto border border-hairline bg-surface">
          <table className="w-full min-w-[720px] text-left text-[13.5px]">
            <thead><tr className="border-b border-hairline font-mono text-[12px] text-muted-foreground">{["Batch", "Posts", "Inbox range", "Anchor", "Status", "Challenge window", "L1 tx"].map((h) => <th key={h} className="px-4 py-3 font-normal">{h}</th>)}</tr></thead>
            <tbody>{items.map((b) => (
              <tr key={b.index} className={`border-b border-hairline last:border-0 ${b.index === mine ? "bg-[var(--brand-soft)]" : ""}`}>
                <td className="px-4 py-2.5 font-medium"><Link className="underline underline-offset-2" href={`/app/ledger/${b.index}`}>#{b.index}</Link></td>
                <td className="px-4 py-2.5">{b.entries}</td><td className="px-4 py-2.5 font-mono text-[12px]">{b.inboxFrom} → {b.inboxTo}</td>
                <td className="px-4 py-2.5">{b.anchored ? "ML-DSA-87 ✓" : "—"}</td><td className="px-4 py-2.5">{b.status}</td>
                <td className="px-4 py-2.5">{b.status === "final" ? "closed" : left(b.windowEndsAt)}</td>
                <td className="px-4 py-2.5 font-mono text-[12px]">{b.l1Tx && <a className="underline underline-offset-2" href={EXPLORER + b.l1Tx} target="_blank" rel="noreferrer">{b.l1Tx.slice(0, 10)}… <ExternalLink className="inline size-3" /></a>}</td>
              </tr>))}
            </tbody>
          </table>
        </div>
      </Frame>
      <Frame id="verify" tone="muted" inner="py-12 md:py-16">
        <h2 className="font-display text-[34px] leading-none md:text-[48px]">Verify a settlement receipt.</h2>
        <p className="mb-8 mt-3 max-w-[60ch] text-[15px] leading-7 text-muted-foreground">Six checks against live chain state. Press Verify, then switch Tamper on and press it again: one changed character fails the check.</p>
        <VerifyPanel receipts={receipts} />
      </Frame>
    </>
  );
}
