import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { Playground } from "@/components/app/Playground";
import { SessionDemo } from "@/components/app/SessionDemo";

export const metadata = { title: "Playground · Turnstile" };

export default function Page() {
  return (
    <>
      <PageHero eyebrow="Judge path · step 1 of 3" title="Pay for one real call.">Pick an API and press Pay. A capped demo buyer makes a real x402 payment on QoreChain testnet, and the system diagram lights up as each step happens.</PageHero>
      <Frame inner="py-12 md:py-16"><Playground /></Frame>
      <Frame tone="muted" inner="py-12 md:py-16">
        <h2 className="font-display text-[34px] leading-none md:text-[48px]">Or pay for many calls at once.</h2>
        <p className="mb-8 mt-3 max-w-[62ch] text-[15px] leading-7 text-muted-foreground">A session is how an agent makes dozens of cheap calls without paying chain costs for each one. Watch twelve payments settle in two transactions.</p>
        <SessionDemo />
      </Frame>
    </>
  );
}
