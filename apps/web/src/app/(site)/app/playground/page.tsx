import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { Playground } from "@/components/app/Playground";

export const metadata = { title: "Playground · Turnstile" };

export default function Page() {
  return (
    <>
      <PageHero eyebrow="Judge path · step 1 of 3" title="Pay for one real call.">Pick an API and press Pay. A capped demo buyer makes a real x402 payment on QoreChain testnet, and the system diagram lights up as each step happens.</PageHero>
      <Frame inner="py-12 md:py-16"><Playground /></Frame>
    </>
  );
}
