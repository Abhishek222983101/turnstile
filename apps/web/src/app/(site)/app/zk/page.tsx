import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { ZkPanel } from "@/components/app/ZkPanel";
import { storedProof } from "@/lib/zk";
import { EXPLORER, FEE_AUDIT_CONTRACT, FEE_VERIFIER_CONTRACT, ZK_TXS } from "@/data/evidence";

export const metadata = { title: "Zero-knowledge fee audit · Turnstile" };

export default function Page() {
  const p = storedProof();
  return (
    <>
      <PageHero eyebrow="Zero-knowledge fee audit" title="Prove the fee without showing the earnings.">A seller pays the facilitator a share of what it earns. With a Groth16 proof it shows the share is exactly right, and a Solidity contract on QoreChain checks the proof with the chain's BN254 pairing precompile. Revenue stays private.</PageHero>
      <Frame inner="py-12 md:py-16">
        <ZkPanel commitment={p.publicSignals.commitment} bps={p.publicSignals.feeBps} fee={p.publicSignals.fee} payments={p.payments} />
        <h2 className="mt-14 font-display text-[30px] leading-none">On chain</h2>
        <ol className="mt-4 grid gap-2 text-[13.5px]">{ZK_TXS.map((t) => <li key={t.tx} className="border border-hairline bg-surface px-3 py-2">{t.what} <a className="underline" href={EXPLORER + t.tx} target="_blank" rel="noreferrer">{t.tx.slice(0, 14)}…</a></li>)}</ol>
        <p className="mt-4 break-all font-mono text-[12px] text-muted-foreground">FeeAudit {FEE_AUDIT_CONTRACT}<br />Groth16 verifier {FEE_VERIFIER_CONTRACT}</p>
        <h2 className="mt-14 font-display text-[30px] leading-none">How it works</h2>
        <ul className="mt-4 grid max-w-3xl gap-2 text-[14px] leading-6">
          <li>Circuit: <span className="font-mono text-[12.5px]">packages/zk/circuits/fee_audit.circom</span>, 3,753 constraints. It proves <span className="font-mono text-[12.5px]">fee = floor(total × feeBps / 10000)</span> where <span className="font-mono text-[12.5px]">total</span> is the sum of up to 16 payment amounts (each below 2^64) that the seller committed to with Poseidon.</li>
          <li>Public: fee, feeBps, commitment. Private: the amounts and a salt. The seller can open the commitment later to an auditor.</li>
          <li>Proof made from {p.payments} real payments one of our sellers received, in {p.proveMs} ms. A wrong fee cannot be proven, and changing a public value makes the contract reject the proof (tests in <span className="font-mono text-[12.5px]">packages/zk/test</span>).</li>
          <li>Honest limit: the Groth16 setup was run once, locally, with one contributor, for this testnet. A production deployment needs a public multi-party ceremony.</li>
        </ul>
      </Frame>
    </>
  );
}
