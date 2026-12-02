import { ExternalLink } from "lucide-react";
import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { EVIDENCE, EXPLORER, REPO, RECEIPTS_CONTRACT } from "@/data/evidence";
import { txStatus } from "@/lib/data";

export const revalidate = 300;
export const metadata = { title: "Every proof · Turnstile" };

export default async function Page() {
  const checks = await Promise.all(EVIDENCE.map(async (e) => (e.tx ? { id: e.id, ...(await txStatus(e.tx)) } : { id: e.id, found: undefined })));
  const found = checks.filter((c) => c.found).length, withTx = EVIDENCE.filter((e) => e.tx).length;
  return (
    <>
      <PageHero eyebrow={`${found} of ${withTx} transactions confirmed on chain just now`} title="Every feature, with its proof.">Each row is something Turnstile claims, the code that does it and the transaction that shows it happened on QoreChain testnet. Two rows are failed transactions on purpose (a refused replay and a late challenge): they are the proof.</PageHero>
      <Frame inner="py-12 md:py-16">
        <div className="overflow-x-auto border border-hairline bg-surface">
          <table className="w-full min-w-[900px] text-left text-[13.5px]">
            <thead><tr className="border-b border-hairline font-mono text-[12px] text-muted-foreground">{["ID", "Feature", "What happened", "Code", "Transaction", "On chain now"].map((h) => <th key={h} className="px-4 py-3 font-normal">{h}</th>)}</tr></thead>
            <tbody>{EVIDENCE.map((e) => {
              const c = checks.find((x) => x.id === e.id) as { found?: boolean; height?: number; code?: number } | undefined;
              return (
                <tr key={e.id} className="border-b border-hairline align-top last:border-0">
                  <td className="px-4 py-3 font-mono text-[12px]">{e.id}</td><td className="px-4 py-3 font-medium">{e.feature}</td>
                  <td className="px-4 py-3">{e.what}{e.note && <span className="block text-[12px] text-muted-foreground">{e.note}</span>}<span className="block font-mono text-[11px] text-muted-foreground">{e.at}</span></td>
                  <td className="px-4 py-3 font-mono text-[12px]">{e.code !== "—" ? <a className="underline underline-offset-2" href={`${REPO}/blob/main/${e.code}`} target="_blank" rel="noreferrer">{e.code.split("/").slice(-2).join("/")}</a> : "—"}</td>
                  <td className="px-4 py-3 font-mono text-[12px]">{e.tx ? <a className="underline underline-offset-2" href={EXPLORER + e.tx} target="_blank" rel="noreferrer">{e.tx.slice(0, 12)}… <ExternalLink className="inline size-3" /></a> : "—"}</td>
                  <td className="px-4 py-3 text-[12.5px]">{c?.found === undefined ? "—" : c.found ? <span className="text-[var(--good)]">found · block {c.height}{c.code ? ` · code ${c.code}` : ""}</span> : <span className="text-[var(--risk)]">not found</span>}</td>
                </tr>);
            })}</tbody>
          </table>
        </div>
        <div className="mt-10 border border-hairline bg-surface p-5"><h2 className="font-display text-[28px] leading-none">Solidity verifier</h2><p className="mt-3 max-w-[72ch] text-[14px] leading-6 text-muted-foreground">The contract <code className="font-mono text-[12px] text-foreground">{RECEIPTS_CONTRACT}</code> on QoreChain's EVM checks each batch's ML-DSA-87 anchor with the chain's <code className="font-mono text-[12px]">pqcVerify</code> precompile and can record it. Try it on the <a className="underline" href="/app/ledger#verify">ledger page</a> (button: Verify in Solidity, then Tamper). Source: <a className="underline" href={`${REPO}/blob/main/contracts/src/TurnstileReceipts.sol`}>TurnstileReceipts.sol</a> · all verified and recorded anchors: <a className="underline" href={`${REPO}/blob/main/PROOF.md`}>PROOF.md</a>.</p></div>
        <p className="mt-6 max-w-[70ch] text-[13.5px] leading-6 text-muted-foreground">Also machine-readable at <a className="underline" href="/api/v1/proof">/api/v1/proof</a>. The same list is checked by <code className="font-mono">scripts/proof-gen.mjs</code>, which fails if any transaction is missing. Not yet proven (see <a className="underline" href={`${REPO}/blob/main/docs/04-DELIVERY/CURRENT-STATE.md`}>CURRENT-STATE</a>): sessions, MCP tools, the Solidity verifier.</p>
      </Frame>
    </>
  );
}
