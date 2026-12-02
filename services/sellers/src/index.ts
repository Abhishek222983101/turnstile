// services/sellers: rating, pqready, oracle behind the seller middleware. Real chain data, sealed answers.
import { serve } from "@hono/node-server";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { loadEnv, loadRoleKey, l2Account, makeLogger, ev, messageSigner, sealKeys, restClient, CHAIN_ID } from "@turnstile/core";
import { Seller, SessionManager, FeeSettler } from "@turnstile/seller";
import { chainVerifier } from "@turnstile/x402-qorechain";
import { connectRoleTx } from "@turnstile/core";
import { NeonSessionStore } from "./session-store.ts";
import { Buyer } from "@turnstile/buyer";
import { db, rollupsWatched, sellers as sellersTbl, feeSettlements, feeSummary, DEFAULT_FEE_BPS, eq, and } from "@turnstile/db";
import { createSellersApp, type SellerSetup } from "./app.ts";
import { SellersStore, type SellerDef } from "./store.ts";

const env = loadEnv(["FACILITATOR_URL"] as const);
const log = makeLogger("sellers");
const dbUrl = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!dbUrl) throw new Error("missing env: DATABASE_URL");
const startedAt = new Date().toISOString();
const version = createRequire(import.meta.url)("../package.json").version as string;
const rest = restClient(env.QORE_REST);
const price = (name: string, dflt: string) => process.env[`SELLER_${name}_PRICE_UQOR`] ?? process.env.SELLER_PRICE_UQOR ?? dflt;
const baseUrl = process.env.PUBLIC_BASE_URL ?? (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : `http://localhost:${env.PORT}`);

const store = new SellersStore(dbUrl, CHAIN_ID);
const usageMax = Number(process.env.USAGE_RECORDS_MAX ?? "3");
const defs: SellerDef[] = [], setups = {} as Record<SellerSetup["slug"], SellerSetup>;
const META = {
  rating: { role: "seller-rating", name: "Turnstile Rollup Risk Rating", env: "RATING", path: "/v1/rating/:rollupId", desc: "Risk rating of a QoreChain rollup", dflt: "50000" },
  pqready: { role: "seller-pqready", name: "Turnstile PQ Readiness", env: "PQREADY", path: "/v1/pqready/:address", desc: "PQ readiness of a qor1 account", dflt: "50000" },
  oracle: { role: "seller-oracle", name: "Turnstile Chain Oracle", env: "ORACLE", path: "/v1/oracle/:query", desc: "QoreChain facts as data", dflt: "50000" },
} as const;
const accounts: Record<string, ReturnType<typeof l2Account>> = {};
const posters: Record<string, (b: Uint8Array) => Promise<{ tx: string }>> = {};
for (const slug of Object.keys(META) as (keyof typeof META)[]) {
  const m = META[slug], key = loadRoleKey(m.role), acct = l2Account(key);
  accounts[slug] = acct;
  const identity = messageSigner(key), keys = sealKeys(key);
  const priceUqor = price(m.env, m.dflt);
  const token = process.env[`SELLER_${m.env}_FACILITATOR_TOKEN`];
  if (!token) throw new Error(`missing env: SELLER_${m.env}_FACILITATOR_TOKEN`);
  // P4.1 sessions: priced per call at 1/25 of the exact price; the seller redeems with its OWN L1 key (one post per epoch)
  const sessionPrice = BigInt(process.env[`SELLER_${m.env}_SESSION_PRICE_UQOR`] ?? process.env.SELLER_SESSION_PRICE_UQOR ?? String(BigInt(priceUqor) / 25n));
  const sellerTx = await connectRoleTx(key);
  let postChain: Promise<void> = Promise.resolve();
  const sessions = new SessionManager({ slug, chainId: CHAIN_ID, rollupId: env.ROLLUP_ID, rest: env.QORE_REST, payTo: acct.accountIdHex, identity, priceUqor: sessionPrice,
    maxCreditUqor: BigInt(process.env.SESSION_MAX_CREDIT_UQOR ?? "200000"), redeemEveryUqor: BigInt(process.env.SESSION_REDEEM_EVERY_UQOR ?? "100000"), ttlS: Number(process.env.SESSION_TTL_S ?? "3600"),
    store: new NeonSessionStore(dbUrl, slug, env.ROLLUP_ID), log, poster: key.address, verifyMessage: chainVerifier(env.QORE_REST),
    accountInfo: async (id) => { const j = (await (await fetch(`${env.FACILITATOR_URL}/account/${id}`)).json()) as { balance: string; nonce: string }; return { balance: BigInt(j.balance), nonce: BigInt(j.nonce) }; },
    capCheck: async (payer, payTo, amt) => { const r = await fetch(`${env.FACILITATOR_URL}/cap/check?agent=${payer}&seller=${payTo}&amount=${amt}`, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`cap check ${r.status}`); return (await r.json()) as { ok: boolean; reason: string }; },
    redeem: (bytes) => { // one L1 post at a time per seller key: concurrent posts would collide on the account sequence
      const post = async () => { const res = await sellerTx.postRollupData({ rollupId: env.ROLLUP_ID, data: bytes }, { fee: "auto" }); if (res.code !== 0) throw new Error(`redemption post failed (code ${res.code}): ${res.rawLog ?? ""}`.slice(0, 200)); return { tx: res.transactionHash }; };
      const run = postChain.then(post, post); postChain = run.then(() => undefined, () => undefined); return run;
    } });
  posters[slug] = sessions.cfg.redeem;
  const seller = new Seller({ slug, chainId: CHAIN_ID, rollupId: env.ROLLUP_ID, rest: env.QORE_REST, identity, payTo: acct.accountIdHex, facilitatorUrl: env.FACILITATOR_URL,
    facilitatorToken: token, quotes: store, log, usageRecords: usageMax > 0 ? { max: usageMax, sellerMlkemPublicKey: keys.mlkemPublicKey } : undefined, sessions, sessionOpenUrl: `${baseUrl}/v1/session/${slug}` });
  setups[slug] = { slug, seller, priceUqor, address: key.address, payTo: acct.accountIdHex };
  defs.push({ slug, name: m.name, address: key.address, payTo: acct.accountIdHex, identity, kemFingerprint: createHash("sha256").update(keys.mlkemPublicKey).digest(),
    routes: [{ key: slug, method: "GET", path: m.path, priceUqor, description: m.desc }] });
}
await store.seed(defs, baseUrl);
ev(log, "boot.seeded", { sellers: defs.map((d) => d.slug), baseUrl });

const d = db(dbUrl);
// Facilitator fee split: every FEE_EVERY_S seconds each seller pays the facilitator its unsettled fee (once it reaches FEE_MIN_UQOR) as one rollup transfer.
const feeSettlers = (Object.keys(META) as (keyof typeof META)[]).map((slug) => new FeeSettler({ slug, chainId: CHAIN_ID, rollupId: env.ROLLUP_ID, facilitatorUrl: env.FACILITATOR_URL,
  account: accounts[slug]!, post: posters[slug]!, minUqor: BigInt(process.env.FEE_MIN_UQOR ?? "200000"), log,
  summary: async () => { const r = (await feeSummary(d, Number(process.env.FEE_BPS ?? DEFAULT_FEE_BPS))).find((x) => x.slug === slug)!; return { earned: r.earnedUqor, owed: r.owedUqor, settled: r.settledUqor }; },
  record: async (r) => { const [row] = await d.select({ id: sellersTbl.id }).from(sellersTbl).where(eq(sellersTbl.slug, slug)).limit(1);
    await d.insert(feeSettlements).values({ sellerId: row!.id, amountUqor: r.amount.toString(), feeBps: r.bps, earnedUqor: r.earned.toString(), nonce: r.nonce.toString(), l1Tx: r.tx, toAccount: Buffer.from(r.to, "hex") }); } }));
if (process.env.FEES !== "off") setInterval(() => { void (async () => { for (const f of feeSettlers) await f.tick(); })(); }, Number(process.env.FEE_EVERY_S ?? "180") * 1000).unref();
const watched = async (id: string) => {
  const [r] = await d.select({ ours: rollupsWatched.ours, active: rollupsWatched.active }).from(rollupsWatched).where(and(eq(rollupsWatched.rollupId, id), eq(rollupsWatched.active, true))).limit(1);
  return r ? true : null; // present in T-18 = replayed by a watchtower; absent = unknown (not "false": we do not claim to see everything)
};
// Agent supply chain: the rating API is itself a BUYER. It pays the oracle API from seller-rating's own rollup account (an ordinary x402 payment,
// inside the rollup) for the chain facts it rates with, cached 15 minutes so it spends little; a spending cap stops it, and the rating falls back to reading the chain.
let supplier: Buyer | undefined; const supplyCache = new Map<string, { at: number; v: { data: unknown; tx: string; paymentId: string; amount: string } }>();
const buyFromOracle = async (query: string) => {
  const hit = supplyCache.get(query); if (hit && Date.now() - hit.at < 15 * 60_000) return hit.v;
  supplier ??= new Buyer({ role: "seller-rating", policy: { perCallMaxUqor: 200_000n, dailyMaxUqor: 1_000_000n, allowSellers: [setups.oracle.address] } });
  const r = await supplier.fetch(`${baseUrl}/v1/oracle/${query}`);
  const v = { data: r.data, tx: r.paid?.l1Tx ?? "", paymentId: r.paid?.paymentId ?? "", amount: r.paid?.amountUqor ?? "0" };
  supplyCache.set(query, { at: Date.now(), v }); ev(log, "supply.bought", { query, tx: v.tx, amountUqor: v.amount }); return v;
};
const app = createSellersApp({ baseUrl, setups, rest, restUrl: env.QORE_REST, log, version, startedAt, minBondUqor: 1_000_000_000n, watched, buyFromOracle: process.env.SUPPLY_CHAIN === "off" ? undefined : buyFromOracle });
serve({ fetch: app.fetch, port: env.PORT, serverOptions: { maxHeaderSize: 65536 } }, (i) => ev(log, "listening", { port: i.port, version }));
