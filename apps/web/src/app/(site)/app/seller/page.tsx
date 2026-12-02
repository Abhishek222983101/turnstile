import { cookies } from "next/headers";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { PageHero } from "@/components/landing/PageHero";
import { Frame } from "@/components/landing/Frame";
import { SiwqPanel } from "@/components/app/SiwqPanel";
import { readSession, COOKIE } from "@/lib/siwq";
import { db, sql } from "@turnstile/db";
import { EXPLORER } from "@/data/evidence";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in · Turnstile" };
type R = Record<string, unknown>;
const q = async (s: ReturnType<typeof sql>) => (await db().execute(s)).rows as R[];
const qor = (v: unknown) => (Number(v ?? 0) / 1e6).toFixed(3);

export default async function Page() {
  const session = readSession((await cookies()).get(COOKIE)?.value);
  if (!session) return (
    <>
      <PageHero eyebrow="Sign In With QoreChain" title="Prove you control the account.">Sellers and buyers sign in with a message signed by their QoreChain keys: secp256k1 and ML-DSA-87, checked against the key registered on chain. No password, no email.</PageHero>
      <Frame inner="py-12 md:py-16"><SiwqPanel /></Frame>
    </>
  );
  const a = session.address;
  const [seller] = await q(sql`select id, slug, name, encode(pay_to,'hex') pay_to from sellers where address=${a}`);
  const links = await q(sql`select encode(account_id,'hex') account from buyer_links where address=${a}`);
  const accounts = links.map((l) => String(l.account));
  let singles: R[] = [], sessions: R[] = [], earnedSingle = 0, earnedSession = 0;
  if (seller) {
    singles = await q(sql`select amount_uqor, status, created_at, (select l1_tx from inbox_posts where id=post_id) tx from payments where pay_to=decode(${String(seller.pay_to)},'hex') order by created_at desc limit 8`);
    sessions = await q(sql`select id, calls, redeemed_uqor, status, created_at from sessions where seller_id=${String(seller.id)} order by created_at desc limit 8`);
    earnedSingle = Number((await q(sql`select coalesce(sum(amount_uqor),0) s from payments where pay_to=decode(${String(seller.pay_to)},'hex') and status not in ('voided','failed','skipped')`))[0]!.s);
    earnedSession = Number((await q(sql`select coalesce(sum(redeemed_uqor),0) s from sessions where seller_id=${String(seller.id)}`))[0]!.s);
  } else if (accounts.length) {
    singles = await q(sql`select amount_uqor, status, created_at, (select l1_tx from inbox_posts where id=post_id) tx from payments where encode(payer,'hex') = any(${accounts}) order by created_at desc limit 8`);
  }
  const wds = await q(sql`select amount_uqor, status, exec_tx, batch_index from withdrawals where recipient=${a} order by w_index desc limit 8`);
  return (
    <>
      <PageHero eyebrow={`Signed in · ML-DSA-87 verified on chain`} title={seller ? String(seller.name) : "Your account."}>{a}. <a className="underline" href="/api/v1/siwq/logout">Sign out</a></PageHero>
      <Frame inner="py-12 md:py-16">
        {seller ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="border border-hairline bg-surface p-5"><p className="font-display text-[36px] leading-none">{qor(earnedSingle + earnedSession)}</p><p className="mt-2 text-[14px]">QOR earned</p><p className="mt-1 text-[12.5px] text-muted-foreground">{qor(earnedSingle)} single payments + {qor(earnedSession)} sessions</p></div>
            <div className="border border-hairline bg-surface p-5"><p className="font-display text-[36px] leading-none">{sessions.length}</p><p className="mt-2 text-[14px]">recent sessions</p></div>
            <div className="border border-hairline bg-surface p-5"><p className="font-display text-[36px] leading-none">{wds.length}</p><p className="mt-2 text-[14px]">withdrawals to this address</p></div>
          </div>
        ) : <p className="border border-hairline bg-surface p-5 text-[14px] text-muted-foreground">{accounts.length ? `This address is linked to ${accounts.length} rollup account(s).` : "This address is not a Turnstile seller and has no linked buyer account yet."}</p>}
        {singles.length > 0 && <><h2 className="mt-10 font-display text-[28px] leading-none">{seller ? "Recent single payments" : "Your recent payments"}</h2><ul className="mt-4 grid gap-2 text-[13.5px]">{singles.map((p, i) => <li key={i} className="border border-hairline bg-surface px-3 py-2"><span className="font-mono">{qor(p.amount_uqor)} QOR</span> · {String(p.status)} {p.tx ? <a className="underline underline-offset-2" href={EXPLORER + String(p.tx)} target="_blank" rel="noreferrer">tx <ExternalLink className="inline size-3" /></a> : null}</li>)}</ul></>}
        {sessions.length > 0 && <><h2 className="mt-10 font-display text-[28px] leading-none">Recent sessions</h2><ul className="mt-4 grid gap-2 text-[13.5px]">{sessions.map((s) => <li key={String(s.id)} className="border border-hairline bg-surface px-3 py-2">{String(s.calls)} calls · {qor(s.redeemed_uqor)} QOR redeemed · {String(s.status)}</li>)}</ul></>}
        {wds.length > 0 && <><h2 className="mt-10 font-display text-[28px] leading-none">Withdrawals</h2><ul className="mt-4 grid gap-2 text-[13.5px]">{wds.map((w, i) => <li key={i} className="border border-hairline bg-surface px-3 py-2"><span className="font-mono">{qor(w.amount_uqor)} QOR</span> · batch #{String(w.batch_index)} · {String(w.status)} {w.exec_tx ? <a className="underline underline-offset-2" href={EXPLORER + String(w.exec_tx)} target="_blank" rel="noreferrer">paid <ExternalLink className="inline size-3" /></a> : null}</li>)}</ul></>}
        <p className="mt-10 text-[13px] text-muted-foreground"><Link className="underline" href="/app/sellers">Sellers</Link> · <Link className="underline" href="/app/ledger">Ledger</Link></p>
      </Frame>
    </>
  );
}
