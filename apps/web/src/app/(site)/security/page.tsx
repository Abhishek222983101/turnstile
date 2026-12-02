import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { REPO } from "@/data/evidence";

export const metadata = { title: "Security · Turnstile" };

const CRYPTO = [
  ["Payment", "qledger transfer", "ML-DSA-44", "buyer's rollup key", "packages/x402-qorechain/src/exact/client.ts"],
  ["Price quote", "signed quote in the 402", "ML-DSA-87 (+ secp256k1)", "seller's chain key, checked on chain", "packages/x402-qorechain/src/quote.ts"],
  ["Batch anchor", "state root of each batch", "ML-DSA-87", "operator's chain key", "services/operator/src/batcher.ts"],
  ["Answer", "the paid response", "ML-KEM-1024 sealed", "buyer's key from the chain's KEM registry", "packages/x402-qorechain/src/seal.ts"],
  ["L1 transactions", "every chain tx we send", "secp256k1 + ML-DSA-87 hybrid", "a QoreChain rule once a PQC key is registered", "packages/core/src/ops"],
];
const THREATS = [
  ["Free shopping: serve before the payment is real", "the facilitator replays rollup state and confirms the payment executed before the seller answers", "exact.verify.test.ts"],
  ["Replay a payment or a withdrawal", "nonce rule in the rollup; a replayed withdrawal proof is refused on chain (E-12)", "exact.verify.test.ts, withdrawals.ts"],
  ["Change the amount or payee", "the signed quote pins payer, nonce, payee and amount; one changed byte breaks the signature", "quote.test.ts"],
  ["Operator posts a wrong batch", "the watchtower replays every batch; the drill showed detection in 1.8 s and the chain rejected the batch (E-14, E-15)", "challenge.test.ts"],
  ["Redirect the encryption key", "keys come only from the chain's KEM registry, never from a header", "seal.test.ts"],
  ["Abuse the public demo", "per-IP and daily caps stored in Neon; capped demo buyer", "ratelimit.ts"],
];

export default function Page() {
  return (
    <>
      <PageHero eyebrow="Security" title="Post-quantum where it matters.">What is signed or encrypted with what, the attacks we designed against, and where each is tested. Nothing here is a claim without a file or a transaction.</PageHero>
      <Frame inner="py-12 md:py-16">
        <h2 className="font-display text-[30px] leading-none md:text-[40px]">Crypto inventory</h2>
        <div className="mt-5 overflow-x-auto border border-hairline bg-surface"><table className="w-full min-w-[760px] text-left text-[13.5px]"><thead><tr className="border-b border-hairline font-mono text-[12px] text-muted-foreground">{["What", "Object", "Algorithm", "Key", "Code"].map((h) => <th key={h} className="px-4 py-3 font-normal">{h}</th>)}</tr></thead>
          <tbody>{CRYPTO.map((r) => <tr key={r[0]} className="border-b border-hairline last:border-0"><td className="px-4 py-2.5 font-medium">{r[0]}</td><td className="px-4 py-2.5">{r[1]}</td><td className="px-4 py-2.5 font-mono text-[12px]">{r[2]}</td><td className="px-4 py-2.5 text-muted-foreground">{r[3]}</td><td className="px-4 py-2.5 font-mono text-[12px]"><a className="underline underline-offset-2" href={`${REPO}/blob/main/${r[4]}`}>{r[4].split("/").slice(-1)[0]}</a></td></tr>)}</tbody></table></div>
        <h2 className="mt-14 font-display text-[30px] leading-none md:text-[40px]">Threats and tests</h2>
        <div className="mt-5 overflow-x-auto border border-hairline bg-surface"><table className="w-full min-w-[760px] text-left text-[13.5px]"><thead><tr className="border-b border-hairline font-mono text-[12px] text-muted-foreground">{["Attack", "What stops it", "Test or proof"].map((h) => <th key={h} className="px-4 py-3 font-normal">{h}</th>)}</tr></thead>
          <tbody>{THREATS.map((r) => <tr key={r[0]} className="border-b border-hairline align-top last:border-0"><td className="px-4 py-2.5 font-medium">{r[0]}</td><td className="px-4 py-2.5">{r[1]}</td><td className="px-4 py-2.5 font-mono text-[12px]">{r[2]}</td></tr>)}</tbody></table></div>
        <h2 className="mt-14 font-display text-[30px] leading-none md:text-[40px]">What we do not claim</h2>
        <ul className="mt-5 grid max-w-[74ch] gap-2 text-[14.5px] leading-7 text-muted-foreground">
          <li>Our own watchtower did not win the drill challenge: an independent watcher was one block faster.</li>
          <li>A paid call takes about 11 to 15 seconds today; posts are serial and each waits for inclusion.</li>
          <li>The demo runs on QoreChain testnet with test QOR; the sellers and buyers are ours.</li>
          <li>The full threat model ({/* link */}<a className="underline" href={`${REPO}/blob/main/docs/03-SYSTEM/THREAT-MODEL.md`}>26 threats</a>) lists residual risks, including a buyer who claims another account's encryption link first.</li>
        </ul>
      </Frame>
    </>
  );
}
