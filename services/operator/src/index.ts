// services/operator — batcher + withdrawal executor + receipt builder (docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md §8.8).
// No public HTTP except /health. Boot = reconcile with the chain; every loop re-reads the chain, so restarts are safe.
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { loadEnv } from "@turnstile/core";
import { RollupReplayer } from "@turnstile/core/replay";
import * as ops from "@turnstile/core/ops";
import { Batcher } from "./batcher.ts";
import { Withdrawer } from "./withdrawals.ts";
import { Receipts } from "./receipts.ts";
import { makeStore } from "./store.ts";
import { makeDrill } from "./drill.ts";

const env = loadEnv(["OPERATOR_MNEMONIC"]);
const log = ops.makeLogger("operator");
const intervalS = Number(process.env.BATCH_INTERVAL_S ?? 180);
const startedAt = new Date().toISOString();

const { rdk, rest } = ops.chainReader({ rest: env.QORE_REST });
const tx = await ops.connectTx(rdk, env.OPERATOR_MNEMONIC);
const store = makeStore(log);
await store.ensureRollup(env.ROLLUP_ID, tx.address);
const replayer = new RollupReplayer(rest, { chainId: env.QORE_CHAIN_ID, rollupId: env.ROLLUP_ID });
const drill = makeDrill({ log, store, watchtowerUrl: process.env.WATCHTOWER_URL });
const batcher = new Batcher({ rest, tx, replayer, store, log, chainId: env.QORE_CHAIN_ID, rollupId: env.ROLLUP_ID, intervalS, drill });
batcher.setRdk(rdk);
const withdrawer = new Withdrawer({ tx, replayer, store, log, chainId: env.QORE_CHAIN_ID, rollupId: env.ROLLUP_ID, probeReplay: process.env.WITHDRAW_REPLAY_PROBE !== "0" });
const receipts = new Receipts({ rdk, replayer, store, log, chainId: env.QORE_CHAIN_ID, rollupId: env.ROLLUP_ID, dir: process.env.RECEIPTS_DIR ?? "receipts", txOf: (b) => batcher.txByBatch.get(b) });
let balanceUqor: string | undefined;
let lastLoop: Record<string, number> = {};

log.info({ event: "boot", operator: tx.address, rollup: env.ROLLUP_ID, intervalS, hybrid: tx.isHybrid, drillMode: process.env.DRILL || undefined, db: store.enabled });

const guard = (name: string, fn: () => Promise<unknown>) => async () => {
  try { await fn(); lastLoop[name] = Date.now(); } catch (e) { log.error({ event: `${name}_error`, err: ops.errText(e) }); }
};
const batchLoop = guard("batcher", async () => { await batcher.cycle(); balanceUqor = await rest.getBalance(tx.address); });
const finalityLoop = guard("withdrawals", async () => {
  const batches = await rest.listBatches(env.ROLLUP_ID);
  // replayer is advanced by the batcher cycle; only batches it has replayed can be paid
  await withdrawer.run(batches);
  await receipts.run(batches);
});
await batchLoop();                         // boot reconcile + first cycle
setInterval(batchLoop, 10_000);            // batch only when entries wait and the interval passed; cheap otherwise
setTimeout(() => { void finalityLoop(); setInterval(finalityLoop, 60_000); }, 5_000);

const app = new Hono();
app.get("/health", (c) => {
  const h = batcher.health(balanceUqor);
  return c.json({ service: "operator", ok: !h.degraded, rollupId: env.ROLLUP_ID, network: env.QORE_CHAIN_ID, operator: tx.address, startedAt, intervalS,
    ...h, withdrawalsExecuted: withdrawer.count, receiptsBuilt: receipts.built, loops: Object.fromEntries(Object.entries(lastLoop).map(([k, v]) => [k, Math.round((Date.now() - v) / 1000)])), drillMode: process.env.DRILL || null }, h.degraded ? 503 : 200);
});
serve({ fetch: app.fetch, port: env.PORT }, (i) => log.info({ event: "listening", port: i.port }));
