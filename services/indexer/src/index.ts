// services/indexer: keeps Neon in step with QoreChain (docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md §8.10). Loop every 15 s; /health reports lag.
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { loadEnv, ops } from "@turnstile/core";
import { db } from "@turnstile/db";
import { cycle, backfillInbox, type CycleResult } from "./reconcile.ts";

const env = loadEnv();
const log = ops.makeLogger("indexer");
const { rest } = ops.chainReader({ rest: env.QORE_REST });
const d = db();
const startedAt = new Date().toISOString();
let last: (CycleResult & { at: string; ms: number }) | undefined; let lastError: string | undefined;

async function run() {
  const t0 = Date.now();
  try {
    const r = await cycle({ d, rest, restUrl: env.QORE_REST, rollupId: env.ROLLUP_ID, log: (e) => log.info(e) });
    const bf = await backfillInbox({ d, rest, rollupId: env.ROLLUP_ID, chainId: env.QORE_CHAIN_ID, head: r.inboxHead }).catch((e) => { log.error({ event: "backfill_error", err: ops.errText(e) }); return undefined; });
    if (bf?.inserted) log.info({ event: "inbox_backfilled", ...bf });
    last = { ...r, at: new Date().toISOString(), ms: Date.now() - t0 }; lastError = undefined;
    log.info({ event: "indexed", ...r, ms: last.ms });
  } catch (e) { lastError = ops.errText(e); log.error({ event: "index_error", err: lastError }); }
}
await run();
setInterval(run, 15_000);

const app = new Hono();
app.get("/health", (c) => c.json({ service: "indexer", ok: !lastError && !!last && Date.now() - Date.parse(last.at) < 60_000, rollupId: env.ROLLUP_ID, startedAt, last, lastError }));
serve({ fetch: app.fetch, port: env.PORT }, (i) => log.info({ event: "listening", port: i.port }));
