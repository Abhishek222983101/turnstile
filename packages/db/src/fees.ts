// Fee accounting shared by the sellers service (settles) and the web API (shows). Pure SQL over T-04, T-05, T-20.
import { sql } from "drizzle-orm";
import type { db as dbFn } from "./index.ts";

export const DEFAULT_FEE_BPS = 2500;
export interface FeeRow { slug: string; payTo: string; earnedUqor: bigint; feeBps: number; owedUqor: bigint; settledUqor: bigint; unsettledUqor: bigint; settlements: { tx: string; amountUqor: string; at: string }[] }

export async function feeSummary(d: ReturnType<typeof dbFn>, feeBps = DEFAULT_FEE_BPS): Promise<FeeRow[]> {
  const rows = (await d.execute(sql`
    select s.slug, encode(s.pay_to,'hex') as pay_to,
      coalesce((select sum(p.amount_uqor) from payments p where p.pay_to = s.pay_to and p.status in ('posted','batched','final')),0)
      + coalesce((select sum(x.redeemed_uqor) from sessions x where x.pay_to = s.pay_to),0) as earned,
      coalesce((select sum(f.amount_uqor) from fee_settlements f where f.seller_id = s.id),0) as settled
    from sellers s order by s.slug`)).rows as { slug: string; pay_to: string; earned: string; settled: string }[];
  const out: FeeRow[] = [];
  for (const r of rows) {
    const earned = BigInt(r.earned), settled = BigInt(r.settled), owed = (earned * BigInt(feeBps)) / 10000n;
    const list = (await d.execute(sql`select f.l1_tx, f.amount_uqor, f.created_at from fee_settlements f join sellers s on s.id = f.seller_id where s.slug = ${r.slug} order by f.created_at desc limit 5`)).rows as { l1_tx: string; amount_uqor: string; created_at: string | Date }[];
    out.push({ slug: r.slug, payTo: r.pay_to, earnedUqor: earned, feeBps, owedUqor: owed, settledUqor: settled, unsettledUqor: owed > settled ? owed - settled : 0n,
      settlements: list.map((x) => ({ tx: x.l1_tx, amountUqor: String(x.amount_uqor), at: new Date(x.created_at).toISOString() })) });
  }
  return out;
}
