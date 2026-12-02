"use client";

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const QA = [
  { q: "Why a rollup and not one transaction per call?", a: "A payment on L1 costs more gas than a 0.002 QOR call is worth. In turnstile-1 a payment is one signed transfer in the inbox; up to 64 settle in one ML-DSA-87-anchored batch, and a session settles many calls in one post." },
  { q: "Can the facilitator steal or change the amount?", a: "No. It posts a transfer the buyer already signed with ML-DSA-44 for an exact amount and payee; changing one byte breaks the signature. The worst it can do is refuse to post, and the buyer can then use another facilitator." },
  { q: "What stops a buyer reusing a payment?", a: "The rollup's nonce rule: a transfer only executes at the account's current nonce. The facilitator replays the rollup state before posting and refuses a used nonce; a replayed withdrawal is refused on chain (see the proof page)." },
  { q: "Is ML-KEM doing real work?", a: "Yes. Every paid answer is sealed with ML-KEM-1024 to the buyer's key from QoreChain's KEM registry, bound to the quote and the payment. A different key or a changed quote fails to open. The browser playground opens answers on our server with the demo buyer's key and says so; real buyers open them locally." },
  { q: "Is anything still classical?", a: "QoreChain transactions are hybrid (secp256k1 + ML-DSA-87), a chain rule. Payments, quotes, batch anchors and sealed answers use ML-DSA and ML-KEM only." },
  { q: "What is simulated?", a: "We run on QoreChain testnet with test QOR, the demo buyers and sellers are ours, and the fraud drill was a deliberate bad batch (an outside watcher challenged it before our own watchtower did; both are on the watchtower page). Everything else is live on chain." },
];

export function Faq() {
  return (
    <Accordion className="w-full">
      {QA.map((x) => (
        <AccordionItem key={x.q} value={x.q} className="border-hairline">
          <AccordionTrigger className="py-5 text-left text-[17px] font-medium hover:no-underline">{x.q}</AccordionTrigger>
          <AccordionContent className="pb-5 text-[15px] leading-7 text-muted-ink">{x.a}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
