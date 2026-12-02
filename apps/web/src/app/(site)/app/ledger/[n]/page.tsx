import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { getBatch } from "@/lib/data";
import { EXPLORER } from "@/data/evidence";

export const dynamic = "force-dynamic";

export default async function BatchPage({ params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  const b = Number.isInteger(Number(n)) ? await getBatch(Number(n)) : undefined;
  if (!b) notFound();
  const ex = (h?: string) => h && <a className="underline underline-offset-2" href={EXPLORER + h} target="_blank" rel="noreferrer">{h.slice(0, 14)}… <ExternalLink className="inline size-3" /></a>;
  return (
    <>
      <PageHero eyebrow={`Batch #${b.index}`} title={b.status === "final" ? "Final and withdrawable." : `Batch ${b.status}.`}>{b.entries} inbox posts, anchored with ML-DSA-87 {b.anchored ? "(anchor on chain)" : "(no anchor: this is not an anchored batch)"}. <Link className="underline" href="/app/ledger">Back to the ledger</Link></PageHero>
      <Frame inner="py-12 md:py-16">
        <dl className="grid gap-x-8 gap-y-3 font-mono text-[12.5px] sm:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground">state root</dt><dd className="break-all">{b.stateRoot}</dd>
          <dt className="text-muted-foreground">withdrawals root</dt><dd className="break-all">{b.withdrawalsRoot || "none"}</dd>
          <dt className="text-muted-foreground">inbox range</dt><dd>{b.inboxFrom} → {b.inboxTo}</dd>
          <dt className="text-muted-foreground">submitted in</dt><dd>{ex(b.l1Tx)} at block {b.l1Height}</dd>
          <dt className="text-muted-foreground">challenge window ends</dt><dd>{b.windowEndsAt}</dd>
        </dl>
        <h2 className="mt-12 font-display text-[30px] leading-none">Inbox posts ({b.posts.length})</h2>
        <div className="mt-4 overflow-x-auto border border-hairline bg-surface"><table className="w-full min-w-[560px] text-left text-[13px]"><thead><tr className="border-b border-hairline font-mono text-[12px] text-muted-foreground"><th className="px-3 py-2 font-normal">Seq</th><th className="px-3 py-2 font-normal">Kind</th><th className="px-3 py-2 font-normal">Bytes</th><th className="px-3 py-2 font-normal">Applied</th><th className="px-3 py-2 font-normal">L1 tx</th></tr></thead>
          <tbody>{b.posts.map((p, i) => <tr key={i} className="border-b border-hairline last:border-0"><td className="px-3 py-2 font-mono">{p.inboxSeq}</td><td className="px-3 py-2">{p.kind}</td><td className="px-3 py-2">{p.bytes}</td><td className="px-3 py-2">{p.applied === undefined ? "—" : p.applied ? "yes" : "no-op"}</td><td className="px-3 py-2 font-mono text-[12px]">{ex(p.l1Tx)}</td></tr>)}</tbody></table></div>
        {b.withdrawals.length > 0 && <><h2 className="mt-12 font-display text-[30px] leading-none">Withdrawals ({b.withdrawals.length})</h2>
          <ul className="mt-4 grid gap-2 text-[13.5px]">{b.withdrawals.map((w) => <li key={w.index} className="border border-hairline bg-surface px-3 py-2"><span className="font-mono">{(Number(w.amountUqor) / 1e6).toFixed(3)} QOR</span> to <span className="font-mono text-[12px]">{w.recipient}</span> · {w.status} {ex(w.execTx)} <span className="ml-1 text-[12px]"><a className="underline" href={`/api/v1/exits/${b.index}/${w.index}`}>sealed exit file</a> (encrypted to the recipient; <Link className="underline" href="/app/exit">unlock</Link>) · <a className="underline" href={`/api/v1/exits/${b.index}/${w.index}?plain=1`}>plain</a></span></li>)}</ul></>}
        {b.watch.length > 0 && <><h2 className="mt-12 font-display text-[30px] leading-none">What the watchtower saw</h2>
          <ul className="mt-4 grid gap-2 font-mono text-[12.5px]">{b.watch.map((e) => <li key={e.id} className="border border-hairline bg-surface px-3 py-2">{e.kind}{e.lagMs !== undefined ? ` · decided ${e.lagMs} ms after the block` : ""}</li>)}</ul></>}
      </Frame>
    </>
  );
}
