// POST /api/v1/demo/pay: the capped demo buyer runs the full x402 flow against the real sellers and facilitator, and streams each step.
// The answer is opened HERE with the demo buyer's key (D-16); real buyers open locally. Nothing is mocked.
import "server-only";
import { Buyer, type Step } from "@turnstile/buyer";
import { loadRoleKey } from "@turnstile/core";
import { SERVICES } from "@/lib/data";

export const DEMO_RESOURCES = {
  rating: (input: string) => `/v1/rating/${encodeURIComponent(input || "turnstile-1")}`,
  pqready: (input: string) => `/v1/pqready/${encodeURIComponent(input || "qor14hk7glhlegyyhl3lszwyp82jyuvl8a7aszy49p")}`,
  oracle: (input: string) => `/v1/oracle/${input || "params"}`,
} as const;
export type DemoResource = keyof typeof DEMO_RESOURCES;
export const demoPrice = 50_000n; // uqor, matches the seller price (API-17..19)

export async function* runDemo(resource: DemoResource, input: string): AsyncGenerator<Record<string, unknown>> {
  const queue: Record<string, unknown>[] = [];
  let wake: (() => void) | undefined;
  const push = (e: Record<string, unknown>) => { queue.push(e); wake?.(); };
  const buyer = new Buyer({ key: loadRoleKey("buyer-demo"), policy: { perCallMaxUqor: 100_000n, dailyMaxUqor: 5_000_000n }, onStep: (s: Step) => push(s) });
  const url = SERVICES.sellers + DEMO_RESOURCES[resource](input);
  let done = false;
  const job = buyer.fetch(url).then((r) => push({ step: "done", paymentId: r.paid?.paymentId, quoteId: r.paid?.quoteId, l1Tx: r.paid?.l1Tx, inboxSeq: r.paid?.inboxSeq, totalMs: r.ms.total, answer: r.data, payer: r.paid?.payer, seller: r.paid?.seller, amountUqor: r.paid?.amountUqor }))
    .catch((e) => push({ step: "error", message: String((e as Error).message).slice(0, 300) })).finally(() => { done = true; wake?.(); });
  while (!done || queue.length) {
    if (!queue.length) await new Promise<void>((r) => { wake = r; });
    while (queue.length) yield queue.shift()!;
  }
  await job;
}
