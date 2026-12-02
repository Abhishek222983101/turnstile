import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { CapPanel } from "@/components/app/CapPanel";
import { listSellers } from "@/lib/data";
import { DEMO_BUYER_ACCOUNT, EXPLORER, CAP_CONTRACT, CAP_TXS } from "@/data/evidence";

export const dynamic = "force-dynamic";
export const metadata = { title: "Agent spend caps · Turnstile" };

export default async function Page() {
  const sellers = (await listSellers()).map((s) => ({ slug: s.slug, payTo: s.payTo }));
  return (
    <>
      <PageHero eyebrow="Agent spend caps" title="The chain holds the limit, not the agent.">An owner sets a per-call cap, a 24 h cap, an expiry and a seller list for an agent, in a Solidity contract on QoreChain. Only an owner whose ML-DSA-87 key is registered on chain can set it. The facilitator asks the contract before it settles any payment.</PageHero>
      <Frame inner="py-12 md:py-16">
        <CapPanel agent={DEMO_BUYER_ACCOUNT} contract={CAP_CONTRACT} sellers={sellers} />
        <h2 className="mt-14 font-display text-[30px] leading-none">Proof it bites</h2>
        <ol className="mt-4 grid gap-2 text-[13.5px]">
          {CAP_TXS.map((t) => <li key={t.tx} className="border border-hairline bg-surface px-3 py-2">{t.what} <a className="underline" href={EXPLORER + t.tx} target="_blank" rel="noreferrer">{t.tx.slice(0, 14)}…</a></li>)}
        </ol>
        <p className="mt-6 max-w-2xl text-[13.5px] text-muted-foreground">Exact payments are checked against the payer account that signed them. For sessions the check uses the payer account the buyer declares when it opens the session, and the credit is capped at 0.2 QOR, so a session can overspend a policy by at most that. Contract: <span className="break-all font-mono">{CAP_CONTRACT}</span>.</p>
      </Frame>
    </>
  );
}
