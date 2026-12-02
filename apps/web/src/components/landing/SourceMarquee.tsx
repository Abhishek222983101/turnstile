import { Marquee } from "@/components/ui/marquee";

const ITEMS = [
  ["@qorechain/rdk", "rollup turnstile-1 · qledger-v1"],
  ["@qorechain/sdk", "hybrid secp256k1 + ML-DSA-87 txs"],
  ["@qorechain/qoreseal", "ML-KEM-1024 sealed answers"],
  ["@qorechain/qoresign", "ML-DSA-87 signed quotes"],
  ["x402 v2", "PAYMENT-REQUIRED · PAYMENT-SIGNATURE"],
  ["@x402/core", "scheme exact · cosmos:qorechain-diana"],
  ["QoreChain", "PQC + KEM key registry"],
  ["QoreChain", "ML-DSA-87 anchored batches"],
  ["Watchtower", "independent replay, own key"],
  ["Neon", "Postgres index of the chain"],
  ["Railway", "facilitator, operator, watchtower"],
  ["Vercel", "this site"],
];

export function SourceMarquee() {
  return (
    <section aria-label="QoreChain and x402 parts Turnstile is built on" className="border-t border-hairline">
      <div className="mx-auto flex w-full max-w-[1200px] items-center gap-6 border-x border-hairline py-5 pl-5 md:pl-10">
        <p className="hidden shrink-0 text-[13px] text-muted-foreground md:block">Built on</p>
        <div className="relative min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
          <Marquee pauseOnHover className="[--duration:48s] [--gap:0.75rem] p-0">
            {ITEMS.map(([who, what]) => (
              <span key={what} className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface px-3 py-1.5 text-[13px] whitespace-nowrap">
                <span className="font-medium">{who}</span>
                <span className="text-muted-foreground">{what}</span>
              </span>
            ))}
          </Marquee>
        </div>
      </div>
    </section>
  );
}
