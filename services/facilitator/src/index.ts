// services/facilitator — x402 facilitator for cosmos:qorechain-diana (docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md §8.7).
import { serve } from "@hono/node-server";
import { createRequire } from "node:module";
import { l2Account, loadEnv, loadRoleKey, makeLogger, ev, errText, EffectiveLedger, restInbox, connectRoleTx, restClient, CHAIN_ID, messageSigner, sealKeys, sha256Hex, type RoleKey } from "@turnstile/core";
import { ExactFacilitator, chainVerifier, hasRegistryKemKey } from "@turnstile/x402-qorechain";
import { db, sellers, feeSummary, DEFAULT_FEE_BPS } from "@turnstile/db";
import { createApp, type SellerAuth } from "./app.ts";
import { NeonStore } from "./store.ts";
import { RdkPoster } from "./poster.ts";
import { CapGuard } from "./cap.ts";
import { sql } from "@turnstile/db";

const env = loadEnv(["FACILITATOR_TOKEN_SECRET"] as const);
const log = makeLogger("facilitator");
const dbUrl = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!dbUrl) throw new Error("missing env: DATABASE_URL");
const startedAt = new Date().toISOString();
const version = createRequire(import.meta.url)("../package.json").version as string;

const key: RoleKey = loadRoleKey("facilitator");
const rest = restClient(env.QORE_REST);
const replayEnv = { chainId: CHAIN_ID, rollupId: env.ROLLUP_ID };
const ledger = new EffectiveLedger(restInbox(rest, replayEnv), replayEnv);
const store = new NeonStore(dbUrl, env.ROLLUP_ID);
const tx = await connectRoleTx(key);
const poster = new RdkPoster(tx, key.address, env.ROLLUP_ID, rest);

// boot: replay the whole inbox, then tail it (other posters: deposits, buyers' own posts)
const t0 = Date.now();
await ledger.sync();
ev(log, "boot.replayed", { entries: ledger.seq, ms: Date.now() - t0, signer: key.address });
setInterval(() => { ledger.sync().then((n) => { if (n) ev(log, "tail.applied", { entries: n, seq: ledger.seq }); }).catch((e) => ev(log, "tail.error", { error: errText(e) })); }, 3000).unref();

const fac = new ExactFacilitator({
  chainId: CHAIN_ID, rollupId: env.ROLLUP_ID, ledger, poster, store, log,
  verifyMessage: chainVerifier(env.QORE_REST), hasKemKey: hasRegistryKemKey(env.QORE_REST),
});

let sellerCache: { at: number; rows: SellerAuth[] } = { at: 0, rows: [] };
const d = db(dbUrl);
const sellerList = async () => {
  if (Date.now() - sellerCache.at > 30_000) {
    sellerCache = { at: Date.now(), rows: (await d.select({ slug: sellers.slug, payTo: sellers.payTo }).from(sellers).where(undefined)).map((r) => ({ slug: r.slug, payTo: Buffer.from(r.payTo).toString("hex") })) };
  }
  return sellerCache.rows;
};

const capContract = process.env.CAP_CONTRACT ?? (process.env.CAP_OFF ? undefined : "0x16c2cb5600d37195C88fde5327771652b1d02dFd");
const capGuard = capContract ? new CapGuard(capContract as `0x${string}`, process.env.QORE_EVM ?? "https://evm-testnet.qore.host", async (agent) => {
  const r = (await d.execute(sql`select (coalesce((select sum(amount_uqor) from payments where payer = decode(${agent},'hex') and status in ('verified','queued','posted','batched','final') and created_at > now() - interval '24 hours'),0)
    + coalesce((select sum(redeemed_uqor + cumulative_uqor) from sessions where payer = decode(${agent},'hex') and updated_at > now() - interval '24 hours'),0))::text as spent`)).rows as { spent: string }[];
  return BigInt(r[0]?.spent ?? "0");
}) : undefined;
const feeBps = Number(process.env.FEE_BPS ?? DEFAULT_FEE_BPS);
const feePayee = key.l2Seed ? l2Account(key).accountIdHex : undefined;
const app = createApp({
  cap: capGuard ? { contract: capGuard.contract, check: (a, s2, n) => capGuard.check(a, s2, n), policy: (a) => capGuard.policy(a) } : undefined,
  fees: feePayee ? { bps: feeBps, payee: feePayee, summary: async () => (await feeSummary(d, feeBps)).map((r) => ({ ...r, earnedUqor: String(r.earnedUqor), owedUqor: String(r.owedUqor), settledUqor: String(r.settledUqor), unsettledUqor: String(r.unsettledUqor) })) } : undefined,
  fac, log, rollupId: env.ROLLUP_ID, sellers: sellerList, tokenSecret: env.FACILITATOR_TOKEN_SECRET,
  balanceUqor: () => poster.balanceUqor(), minBalanceUqor: BigInt(process.env.FACILITATOR_MIN_BALANCE_UQOR ?? "10000000"),
  lastPostHeight: () => poster.lastHeight,
  account: async (id) => {
    const a = ledger.account(Buffer.from(id, "hex"));
    return { balance: a.balance.toString(), nonce: fac.effectiveNonce(id).toString(), ledgerNonce: a.nonce.toString(), seq: ledger.seq, linked: !!(await store.getLink(id)) };
  },
  postUsage: async ({ envelope, paymentId, seller }) => {
    const res = await fac.serialPost(envelope);
    await store.recordOtherPost(res, sha256Hex(envelope), envelope.length);
    ev(log, "usage.posted", { tx: res.txHash, paymentId, seller: seller.slug, bytes: envelope.length, seq: res.seq, ms: res.ms });
    return { tx: res.txHash, seq: res.seq, bytes: envelope.length };
  },
  version, startedAt,
});
void messageSigner; void sealKeys;
serve({ fetch: app.fetch, port: env.PORT, serverOptions: { maxHeaderSize: 65536 } }, (i) => ev(log, "listening", { port: i.port, version }));
