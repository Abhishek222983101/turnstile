import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { ExitUnlock } from "@/components/app/ExitUnlock";

export const metadata = { title: "Unlock an exit file · Turnstile" };
export default function Page() {
  return (
    <>
      <PageHero eyebrow="Exit files" title="Your withdrawal, locked to you.">Every withdrawal can be saved as a file encrypted with ML-KEM-1024 to your registered key. It holds a Merkle proof and the signed settlement receipt, so you can claim without any Turnstile server. Download one from a batch page, then unlock it here.</PageHero>
      <Frame inner="py-12 md:py-16"><ExitUnlock /></Frame>
    </>
  );
}
