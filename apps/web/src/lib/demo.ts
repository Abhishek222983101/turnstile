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
export const demoPrice = 120_000n; // uqor, matches the seller price (see lib/price.ts)

export async function* runDemo(resource: DemoResource, input: string): AsyncGenerator<Record<string, unknown>> {
  const queue: Record<string, unknown>[] = [];
  let wake: (() => void) | undefined;
  const push = (e: Record<string, unknown>) => { queue.push(e); wake?.(); };
  const buyer = new Buyer({ key: loadRoleKey("buyer-demo"), policy: { perCallMaxUqor: 200_000n, dailyMaxUqor: 5_000_000n }, onStep: (s: Step) => push(s) });
  const url = SERVICES.sellers + DEMO_RESOURCES[resource](input);
  let done = false;
  const job = buyer.fetch(url).then((r) => r.paid ? r : Promise.reject(new Error(`the seller answered HTTP ${r.status} before any payment (${JSON.stringify(r.data).slice(0, 120)}); nothing was charged, try again`))).then((r) => push({ step: "done", paymentId: r.paid?.paymentId, quoteId: r.paid?.quoteId, l1Tx: r.paid?.l1Tx, inboxSeq: r.paid?.inboxSeq, totalMs: r.ms.total, answer: r.data, payer: r.paid?.payer, seller: r.paid?.seller, amountUqor: r.paid?.amountUqor }))
    .catch((e) => push({ step: "error", message: String((e as Error).message).slice(0, 300) })).finally(() => { done = true; wake?.(); });
  while (!done || queue.length) {
    if (!queue.length) await new Promise<void>((r) => { wake = r; });
    while (queue.length) yield queue.shift()!;
  }
  await job;
}

/* Session demo (P4.1): the demo buyer opens a session, makes N paid calls with vouchers (no per-call chain round trip), and the seller
   redeems them in ONE post. Streams every step; ends with the two on-chain transactions that carried all N payments. */
import { BuyerSession } from "@turnstile/buyer";
import { db, sql } from "@turnstile/db";

export const SESSION_CALLS = 12;
export async function* runDemoSession(calls = SESSION_CALLS): AsyncGenerator<Record<string, unknown>> {
  const queue: Record<string, unknown>[] = []; let wake: (() => void) | undefined; let done = false;
  const push = (e: Record<string, unknown>) => { queue.push(e); wake?.(); };
  const buyer = new Buyer({ key: loadRoleKey("buyer-demo"), policy: { perCallMaxUqor: 100_000n, dailyMaxUqor: 5_000_000n } });
  const job = (async () => {
    const t0 = Date.now();
    const s = await BuyerSession.open(buyer, SERVICES.sellers, "oracle", { creditUqor: BigInt(calls) * 2000n, onStep: (k, d) => push({ step: k, ...d }) });
    push({ step: "open_done", ms: Date.now() - t0 });
    let fundTx = s.fundTx;
    for (let i = 1; i <= calls; i++) { const r = await s.fetch("/v1/oracle/params"); push({ step: "call", i, ms: r.ms.total, cumulativeUqor: r.session.cumulative, epoch: r.session.epoch, voucher: r.paid!.paymentId }); }
    // the seller redeems in the background once the credit is used; wait for the transaction to appear
    let redeemTx: string | undefined;
    for (let k = 0; k < 20 && !redeemTx; k++) {
      const q = await db().execute(sql`select i.l1_tx from redemptions r join inbox_posts i on i.id=r.post_id where r.session_id=${s.terms.sessionId} order by r.epoch limit 1`);
      redeemTx = (q.rows[0] as { l1_tx?: string } | undefined)?.l1_tx; if (!redeemTx) await new Promise((r) => setTimeout(r, 1500));
    }
    push({ step: "settled", fundTx, redeemTx, calls, chainTransactions: redeemTx ? 2 : 1, totalMs: Date.now() - t0, paidUqor: String(BigInt(calls) * 2000n), sessionId: s.terms.sessionId });
  })().catch((e) => push({ step: "error", message: String((e as Error).message).slice(0, 300) })).finally(() => { done = true; wake?.(); });
  while (!done || queue.length) {
    if (!queue.length) await new Promise<void>((r) => { wake = r; });
    while (queue.length) yield queue.shift()!;
  }
  await job;
}
