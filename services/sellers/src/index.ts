// services/sellers: rating, pqready, oracle behind the seller middleware. Real chain data, sealed answers.
import { serve } from "@hono/node-server";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { loadEnv, loadRoleKey, l2Account, makeLogger, ev, messageSigner, sealKeys, restClient, CHAIN_ID } from "@turnstile/core";
import { Seller } from "@turnstile/seller";
import { db, rollupsWatched, eq, and } from "@turnstile/db";
import { createSellersApp, type SellerSetup } from "./app.ts";
import { SellersStore, type SellerDef } from "./store.ts";

const env = loadEnv(["FACILITATOR_URL"] as const);
const log = makeLogger("sellers");
const dbUrl = process.env.DATABASE_URL ?? process.env.DATABASE_URL_UNPOOLED;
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
for (const slug of Object.keys(META) as (keyof typeof META)[]) {
  const m = META[slug], key = loadRoleKey(m.role), acct = l2Account(key);
  accounts[slug] = acct;
  const identity = messageSigner(key), keys = sealKeys(key);
  const priceUqor = price(m.env, m.dflt);
  const token = process.env[`SELLER_${m.env}_FACILITATOR_TOKEN`];
  if (!token) throw new Error(`missing env: SELLER_${m.env}_FACILITATOR_TOKEN`);
  const seller = new Seller({ slug, chainId: CHAIN_ID, rollupId: env.ROLLUP_ID, rest: env.QORE_REST, identity, payTo: acct.accountIdHex, facilitatorUrl: env.FACILITATOR_URL,
    facilitatorToken: token, quotes: store, log, usageRecords: usageMax > 0 ? { max: usageMax, sellerMlkemPublicKey: keys.mlkemPublicKey } : undefined });
  setups[slug] = { slug, seller, priceUqor, address: key.address, payTo: acct.accountIdHex };
  defs.push({ slug, name: m.name, address: key.address, payTo: acct.accountIdHex, identity, kemFingerprint: createHash("sha256").update(keys.mlkemPublicKey).digest(),
    routes: [{ key: slug, method: "GET", path: m.path, priceUqor, description: m.desc }] });
}
await store.seed(defs, baseUrl);
ev(log, "boot.seeded", { sellers: defs.map((d) => d.slug), baseUrl });

const d = db(dbUrl);
const watched = async (id: string) => {
  const [r] = await d.select({ ours: rollupsWatched.ours, active: rollupsWatched.active }).from(rollupsWatched).where(and(eq(rollupsWatched.rollupId, id), eq(rollupsWatched.active, true))).limit(1);
  return r ? true : null; // present in T-18 = replayed by a watchtower; absent = unknown (not "false": we do not claim to see everything)
};
const app = createSellersApp({ setups, rest, restUrl: env.QORE_REST, log, version, startedAt, minBondUqor: 1_000_000_000n, watched });
serve({ fetch: app.fetch, port: env.PORT, serverOptions: { maxHeaderSize: 65536 } }, (i) => ev(log, "listening", { port: i.port, version }));
