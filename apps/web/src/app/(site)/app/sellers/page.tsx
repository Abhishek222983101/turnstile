import Link from "next/link";
import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { listSellers, getFees, SERVICES } from "@/lib/data";
import { EXPLORER } from "@/data/evidence";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sellers · Turnstile" };

export default async function Page() {
  const [sellers, fees] = await Promise.all([listSellers(), getFees().catch(() => undefined)]);
  const base = SERVICES.sellers;
  return (
    <>
      <PageHero eyebrow="Sellers" title="Three live paid APIs.">Each one answers HTTP 402 first. They sell real QoreChain data, and the rating API buys its inputs from the oracle API inside the rollup.</PageHero>
      <Frame inner="py-12 md:py-16">
        <div className="grid gap-4 md:grid-cols-3">
          {sellers.map((s) => (
            <div key={s.slug} className="flex flex-col border border-hairline bg-surface p-5">
              <p className="text-[17px] font-medium">{s.name}</p>
              <p className="mt-1 break-all font-mono text-[11.5px] text-muted-foreground">{s.address}</p>
              {s.resources.map((r) => <p key={r.path} className="mt-3 text-[13.5px]"><span className="font-mono text-[12.5px]">{r.method} {r.path}</span><br /><span className="text-muted-foreground">{r.description}</span><br /><span className="font-mono text-[12.5px]">{(Number(r.priceUqor) / 1e6).toFixed(3)} QOR per call</span></p>)}
              <p className="mt-3 break-all font-mono text-[11px] text-muted-foreground">pays to rollup account {s.payTo.slice(0, 20)}…</p>
            </div>))}
        </div>
        {fees && <>
          <h2 className="mt-14 font-display text-[30px] leading-none">Facilitator fee split</h2>
          <p className="mt-3 max-w-2xl text-[14px] text-muted-foreground">The facilitator posts every payment and pays the gas. Each seller pays it {fees.bps / 100}% of what it earns, as one ordinary rollup transfer posted with the seller's own key, once at least 0.2 QOR is due. Every transfer below is a chain transaction.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-3">{fees.sellers.map((f) => (
            <div key={f.slug} className="border border-hairline bg-surface p-4 text-[13.5px]">
              <p className="font-medium">{f.slug}</p>
              <p className="mt-2 font-mono text-[12.5px]">earned {(Number(f.earnedUqor) / 1e6).toFixed(3)} QOR<br />fee due {(Number(f.owedUqor) / 1e6).toFixed(3)} QOR<br />fee paid {(Number(f.settledUqor) / 1e6).toFixed(3)} QOR</p>
              {f.settlements.map((x) => <p key={x.tx} className="mt-2 text-[12px]"><a className="underline" href={EXPLORER + x.tx} target="_blank" rel="noreferrer">{x.tx.slice(0, 14)}…</a> · {(Number(x.amountUqor) / 1e6).toFixed(3)} QOR</p>)}
            </div>))}</div>
          <p className="mt-3 text-[12.5px] text-muted-foreground">Fee payee (facilitator rollup account): <span className="break-all font-mono">{fees.payee ?? "n/a"}</span>. Live data: <a className="underline" href="/api/v1/fees">/api/v1/fees</a></p>
        </>}
        <h2 className="mt-14 font-display text-[30px] leading-none">Call one yourself</h2>
        <pre className="mt-4 overflow-x-auto border border-hairline bg-surface p-4 font-mono text-[12.5px] leading-6">{`# 1. see the 402 and the signed quote (free)
curl -i ${base}/v1/rating/turnstile-1

# 2. pay with the buyer CLI (from the repo: packages/buyer)
pnpm --filter @turnstile/buyer turnstile pay ${base}/v1/rating/turnstile-1 --role buyer-a

# machine-readable catalogue
curl ${base}/v1/catalogue`}</pre>
        <p className="mt-4 text-[14px] text-muted-foreground">No terminal? <Link className="underline" href="/app/playground">Use the playground</Link>. To sell your own API, see <Link className="underline" href="/app/integrate">Integrate</Link>.</p>
      </Frame>
    </>
  );
}
