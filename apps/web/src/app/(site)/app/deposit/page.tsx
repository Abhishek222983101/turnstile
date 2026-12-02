import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { DepositPanel } from "@/components/app/DepositPanel";

export const metadata = { title: "Deposit with QoreX · Turnstile" };

export default function Page() {
  return (
    <>
      <PageHero eyebrow="QoreX wallet" title="Fund the rollup from your wallet.">One deposit pays every seller. With the QoreX extension you can make it yourself: a real deposit transaction, signed in your wallet.</PageHero>
      <Frame inner="py-12 md:py-16"><DepositPanel /></Frame>
    </>
  );
}
