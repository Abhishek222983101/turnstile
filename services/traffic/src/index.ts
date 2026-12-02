// services/traffic: AUTOMATED DEMO TRAFFIC from our own buyers, so the live numbers (calls, batches, withdrawals) are exercised continuously.
// It is real activity on QoreChain testnet and it is labelled as ours everywhere it is shown (README, /app/overview, LIMITS.md).
// Each cycle: one session of 50 voucher calls to one seller (redeemed in one post) and one small withdrawal from a rotating non-operator account.
// Guards: stops at TRAFFIC_UNTIL, pauses when a buyer's balance is low, never runs two cycles at once.
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { signQledgerTx, encodeQledgerTx } from "@qorechain/rdk";
import { Buyer, BuyerSession } from "@turnstile/buyer";
import { connectRoleTx, l2Account, loadEnv, loadRoleKey, makeLogger, ev } from "@turnstile/core";

const env = loadEnv();
const log = makeLogger("traffic");
const SELLERS = process.env.SELLERS_URL ?? "https://sellers-production-9b830a21.up.railway.app";
const FAC = process.env.FACILITATOR_URL ?? "https://facilitator-production-7f4aa7c5.up.railway.app";
const REST = env.QORE_REST, CHAIN = env.QORE_CHAIN_ID, ROLLUP = env.ROLLUP_ID;
const UNTIL = Date.parse(process.env.TRAFFIC_UNTIL ?? "2026-12-03T00:00:00Z");
const EVERY_S = Number(process.env.TRAFFIC_EVERY_S ?? 240);
const CALLS = Number(process.env.TRAFFIC_CALLS ?? 50);
const PATHS = { oracle: "/v1/oracle/params", rating: "/v1/rating/turnstile-1", pqready: "/v1/pqready/qor14hk7glhlegyyhl3lszwyp82jyuvl8a7aszy49p" } as const;
const SLUGS = ["oracle", "rating", "pqready"] as const;
const WITHDRAWERS = ["seller-rating", "seller-pqready", "seller-oracle", "buyer-a", "buyer-b"] as const;

const stats = { startedAt: new Date().toISOString(), cycles: 0, sessions: 0, calls: 0, withdrawals: [] as { role: string; tx: string; at: string }[], skipped: 0, errors: 0, lastAt: "", lastError: "", running: false, until: new Date(UNTIL).toISOString() };
const acct = async (id: string) => (await (await fetch(`${FAC}/account/${id}`)).json()) as { balance: string; nonce: string };
const l1 = async (addr: string) => Number((await (await fetch(`${REST}/cosmos/bank/v1beta1/balances/${addr}/by_denom?denom=uqor`)).json() as { balance?: { amount: string } }).balance?.amount ?? 0);

async function withdraw(role: (typeof WITHDRAWERS)[number], poster: ReturnType<typeof loadRoleKey>) {
  const k = loadRoleKey(role), a = l2Account(k), info = await acct(a.accountIdHex);
  const amount = 10_000n; // 0.01 QOR
  if (BigInt(info.balance) < amount * 2n) { ev(log, "withdraw.skipped", { role, why: "balance below 0.02 QOR" }); return; }
  const t = signQledgerTx({ chainId: CHAIN, rollupId: ROLLUP, secretKey: a.secretKey, publicKey: a.publicKey, nonce: BigInt(info.nonce), amount, recipient: k.address });
  const res = await (await connectRoleTx(poster)).postRollupData({ rollupId: ROLLUP, data: encodeQledgerTx(t) }, { fee: "auto" }); // any funded account may post; the L2 signature is the authority
  if (res.code !== 0) throw new Error(`withdraw post failed (code ${res.code})`);
  stats.withdrawals.push({ role, tx: res.transactionHash, at: new Date().toISOString() });
  ev(log, "withdraw.posted", { role, tx: res.transactionHash, amountUqor: amount.toString() });
}

async function cycle(n: number) {
  const role = n % 2 === 0 ? "buyer-a" : "buyer-b", slug = SLUGS[n % SLUGS.length]!;
  const key = loadRoleKey(role), a = l2Account(key);
  const [info, l1bal] = await Promise.all([acct(a.accountIdHex), l1(key.address)]);
  if (BigInt(info.balance) < BigInt(CALLS) * 2000n + 20_000n || l1bal < 2_000_000) { stats.skipped++; ev(log, "cycle.skipped", { role, rollupBalance: info.balance, l1Balance: l1bal }); return; }
  const buyer = new Buyer({ key, policy: { perCallMaxUqor: 100_000n, dailyMaxUqor: 2_000_000n } });
  const t0 = Date.now();
  const s = await BuyerSession.open(buyer, SELLERS, slug, { creditUqor: BigInt(CALLS) * 2000n });
  for (let i = 0; i < CALLS; i++) { await s.fetch(PATHS[slug]); stats.calls++; }
  await s.close();
  stats.sessions++;
  ev(log, "cycle.done", { n, role, slug, calls: CALLS, ms: Date.now() - t0, session: s.terms.sessionId });
  await withdraw(WITHDRAWERS[n % WITHDRAWERS.length]!, key); // the buyer's L1 key posts (never a seller's: sellers post redemptions from their own keys)
}

async function loop() {
  for (let n = 0; Date.now() < UNTIL; n++) {
    stats.running = true;
    try { await cycle(n); stats.cycles++; stats.lastAt = new Date().toISOString(); stats.lastError = ""; }
    catch (e) { stats.errors++; stats.lastError = String((e as Error).message).slice(0, 200); ev(log, "cycle.error", { n, err: stats.lastError }); }
    stats.running = false;
    await new Promise((r) => setTimeout(r, EVERY_S * 1000));
  }
  ev(log, "stopped", { reason: "TRAFFIC_UNTIL reached", ...stats, withdrawals: stats.withdrawals.length });
}
if (process.argv.includes("--once")) {
  // one cycle, then exit (handy for a scheduler or a manual run)
  const n = Number(process.env.TRAFFIC_N ?? Math.floor(Date.now() / 360_000));
  if (Date.now() >= UNTIL) { ev(log, "stopped", { reason: "TRAFFIC_UNTIL reached" }); process.exit(0); }
  try { await cycle(n); ev(log, "once.done", { n, calls: stats.calls, withdrawals: stats.withdrawals.length, skipped: stats.skipped }); process.exit(0); }
  catch (e) { ev(log, "once.error", { n, err: String((e as Error).message).slice(0, 300) }); process.exit(1); }
}
void loop();

const app = new Hono();
app.get("/health", (c) => c.json({ service: "traffic", ok: stats.errors < 5 || !!stats.lastAt, note: "automated demo traffic from our own buyers", ...stats, withdrawals: stats.withdrawals.length, recentWithdrawals: stats.withdrawals.slice(-5) }));
serve({ fetch: app.fetch, port: env.PORT }, (i) => log.info({ event: "listening", port: i.port, everyS: EVERY_S, calls: CALLS, until: stats.until }));
