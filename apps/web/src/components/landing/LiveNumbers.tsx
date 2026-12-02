import { NumberTicker } from "@/components/ui/number-ticker";
import { BorderBeam } from "@/components/ui/border-beam";
import { getStatus } from "@/lib/data";

/* Live from the chain and Neon. On failure we say so; we never show a made-up number. */
export async function LiveNumbers() {
  let st: Awaited<ReturnType<typeof getStatus>> | undefined;
  try { st = await getStatus(); } catch { st = undefined; }
  if (!st) return <p className="mt-8 border border-hairline bg-surface p-5 text-[14px] text-muted-foreground">The chain index is unreachable right now, so no numbers are shown. Try /api/v1/status.</p>;
  const t = st.totals;
  const cards = [
    { label: "Paid calls", value: t.paidCalls, sub: `${t.calls} single payments + ${t.sessionCalls} session calls`, beam: st.services.watchtower.synced },
    { label: "Batches anchored", value: t.anchored, sub: `of ${t.batches} · ${t.finalBatches} final` },
    { label: "Withdrawals executed", value: t.withdrawalsExecuted, sub: `${t.withdrawals} requested` },
    { label: "QOR settled", value: Number(t.volumeUqor) / 1e6, sub: "paid by agents, 6 decimals", decimals: 2 },
  ];
  return (
    <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((c) => (
        <div key={c.label} className="relative overflow-hidden rounded-md border border-hairline bg-surface p-6">
          {c.beam && <BorderBeam size={120} duration={9} />}
          <p className="font-display text-[44px] leading-none"><NumberTicker value={c.value} decimalPlaces={c.decimals ?? 0} /></p>
          <p className="mt-3 text-[14px] font-medium">{c.label}</p>
          <p className="mt-1 text-[12.5px] text-muted-foreground">{c.sub}</p>
          <p className="mt-3 font-mono text-[11px] text-muted-foreground">from chain + index · block {st.chain.height.toLocaleString("en-US")}</p>
        </div>
      ))}
    </div>
  );
}
