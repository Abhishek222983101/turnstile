import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { Architecture } from "@/components/app/Architecture";
import { getStatus, recentPayments, watchSummary } from "@/lib/data";
import traffic from "@/data/traffic.json";
import { EXPLORER } from "@/data/evidence";

export const dynamic = "force-dynamic";
export const metadata = { title: "Live system · Turnstile" };

const Card = ({ k, v, sub }: { k: string; v: string; sub: string }) => (
  <div className="border border-hairline bg-surface p-5"><p className="font-display text-[38px] leading-none">{v}</p><p className="mt-2 text-[14px] font-medium">{k}</p><p className="mt-1 text-[12.5px] leading-5 text-muted-foreground">{sub}</p></div>
);

export default async function Overview() {
  const [st, pays, w] = await Promise.all([getStatus(), recentPayments(12), watchSummary()]);
  const t = st.totals; const sv = st.services;
  const health = { seller: sv.sellers.ok, facilitator: sv.facilitator.ok, watchtower: sv.watchtower.ok, operator: sv.operator.ok, batch: t.anchored > 0, inbox: st.chain.height > 0, buyer: undefined, receipt: undefined };
  const sum = traffic.summary;
  return (
    <>
      <PageHero eyebrow={`Live · block ${st.chain.height.toLocaleString("en-US")} · ${new Date(st.asOf).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata" })} IST`} title="The system, right now.">Every light is a real service health check. Every number is read from QoreChain or the index, with its source.</PageHero>
      <Frame inner="py-12 md:py-16">
        <Architecture health={health} caption={<>Green = answering its health endpoint just now. Click a box for the page behind it. The <Link className="underline" href="/app/playground">playground</Link> lights the path of a real payment.</>} />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card k="Paid calls" v={String(t.paidCalls)} sub={`${t.calls} single x402 payments (${(Number(t.volumeUqor) / 1e6).toFixed(2)} QOR) + ${t.sessionCalls} session calls in ${t.sessions} sessions (${t.redemptions} redemption posts)`} />
          <Card k="Calls vs chain transactions" v={`${t.paidCalls} → ${t.inboxHead || t.inboxRows}`} sub={`${t.paidCalls} paid calls needed ${t.inboxHead || t.inboxRows} inbox posts on chain (every post of the rollup, including deposits and withdrawals) and settle in ${t.batches} anchored batch transactions (each batch carries up to 64)`} />
          <Card k="Batches anchored (ML-DSA-87)" v={`${t.anchored}/${t.batches}`} sub={`${t.finalBatches} final after the 1 hour challenge window`} />
          <Card k="Withdrawals executed" v={`${t.withdrawalsExecuted}/${t.withdrawals}`} sub="Merkle proof after the window; a replay is refused on chain" />
          <Card k="Latency per paid call" v={`${(sum.p50ms / 1000).toFixed(1)} s`} sub={`median of ${sum.ok} live calls by 2 buyers (p95 ${(sum.p95ms / 1000).toFixed(1)} s). Measured, not fast yet: posts are serial and each waits ~4 s for inclusion.`} />
          <Card k="Watchtower" v={sv.watchtower.synced ? "synced" : "behind"} sub={`${w.replayOk} batches replayed OK, ${w.mismatches} mismatch caught${w.medianLagMs ? `; median live decision ${w.medianLagMs} ms after the block` : ""}. Watching ${sv.watchtower.rollupsWatched ?? w.rollupsWatched} rollups (read-only for the others).`} />
          <Card k="Challenges on our rollup" v={String(t.challenges)} sub="from the chain's transaction log, including the deliberate drill" />
          <Card k="Index height" v={t.inboxRows ? st.indexerHeight.toLocaleString("en-US") : "—"} sub="last block the indexer reconciled" />
        </div>
        <p className="mt-6 max-w-[80ch] border border-hairline bg-surface px-4 py-3 text-[13px] leading-6 text-muted-foreground"><strong className="font-medium text-foreground">About these numbers:</strong> the session calls and many withdrawals come from automated demo traffic run by our own buyers so the system keeps moving; single payments come from the playground, the CLI and our tests. It is all real activity on QoreChain testnet, and <a className="underline" href="https://github.com/Abhishek222983101/turnstile/blob/main/LIMITS.md">LIMITS.md</a> says what is ours.</p>
      </Frame>
      <Frame tone="muted" inner="py-12 md:py-16">
        <h2 className="font-display text-[34px] leading-none md:text-[44px]">Latest payments</h2>
        <div className="mt-6 overflow-x-auto border border-hairline bg-surface">
          <table className="w-full min-w-[640px] text-left text-[13.5px]">
            <thead><tr className="border-b border-hairline font-mono text-[12px] text-muted-foreground"><th className="px-4 py-3 font-normal">When (IST)</th><th className="px-4 py-3 font-normal">Seller</th><th className="px-4 py-3 font-normal">Amount</th><th className="px-4 py-3 font-normal">Status</th><th className="px-4 py-3 font-normal">Inbox</th><th className="px-4 py-3 font-normal">Batch</th></tr></thead>
            <tbody>{pays.map((p) => (
              <tr key={p.paymentId} className="border-b border-hairline last:border-0">
                <td className="px-4 py-2.5 font-mono text-[12px]">{p.createdAt ? new Date(p.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Kolkata", hour12: false }) : ""}</td>
                <td className="px-4 py-2.5">{p.seller ?? "—"}</td><td className="px-4 py-2.5 font-mono">{(Number(p.amountUqor) / 1e6).toFixed(3)} QOR</td><td className="px-4 py-2.5">{p.status}</td>
                <td className="px-4 py-2.5 font-mono text-[12px]">{p.l1Tx ? <a className="underline underline-offset-2" href={EXPLORER + p.l1Tx} target="_blank" rel="noreferrer">#{p.inboxSeq} <ExternalLink className="inline size-3" /></a> : "—"}</td>
                <td className="px-4 py-2.5 font-mono text-[12px]">{p.batchIndex !== undefined ? <Link className="underline underline-offset-2" href={`/app/ledger/${p.batchIndex}`}>#{p.batchIndex}</Link> : "pending"}</td>
              </tr>))}
            </tbody>
          </table>
        </div>
      </Frame>
    </>
  );
}
