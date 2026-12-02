// Demo abuse control (D-13): per-IP hourly cap and a daily spend budget, both in Neon (T-14), so they hold across serverless instances.
import "server-only";
import { createHash } from "node:crypto";
import { db, sql } from "@turnstile/db";

const PER_IP_PER_HOUR = Number(process.env.DEMO_PER_IP_PER_HOUR ?? 10);
const DAILY_CAP_UQOR = BigInt(process.env.DEMO_DAILY_CAP_UQOR ?? "5000000"); // 5 QOR a day (100 calls)
const salt = () => process.env.DEMO_SALT ?? "turnstile-demo";
export const hashIp = (ip: string) => createHash("sha256").update(salt() + ip).digest("hex").slice(0, 24);

export async function takeDemo(ip: string, priceUqor: bigint): Promise<{ ok: true; remaining: number } | { ok: false; code: "rate_limited" | "demo_budget_exhausted"; retryAfterS: number }> {
  const d = db();
  const hour = await d.execute(sql`insert into rate_limits (bucket, window_start, count, spent_uqor) values (${"demo:ip:" + hashIp(ip)}, date_trunc('hour', now()), 1, 0)
    on conflict (bucket, window_start) do update set count = rate_limits.count + 1 returning count`);
  const count = Number((hour.rows[0] as { count: number }).count);
  if (count > PER_IP_PER_HOUR) return { ok: false, code: "rate_limited", retryAfterS: 3600 - (Math.floor(Date.now() / 1000) % 3600) };
  const day = await d.execute(sql`insert into rate_limits (bucket, window_start, count, spent_uqor) values ('demo:day', date_trunc('day', now()), 1, ${priceUqor.toString()})
    on conflict (bucket, window_start) do update set count = rate_limits.count + 1, spent_uqor = rate_limits.spent_uqor + ${priceUqor.toString()} returning spent_uqor`);
  if (BigInt(String((day.rows[0] as { spent_uqor: string }).spent_uqor)) > DAILY_CAP_UQOR) return { ok: false, code: "demo_budget_exhausted", retryAfterS: 86400 - (Math.floor(Date.now() / 1000) % 86400) };
  return { ok: true, remaining: PER_IP_PER_HOUR - count };
}
