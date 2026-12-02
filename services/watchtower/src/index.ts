// services/watchtower — independent replay + challenger (docs/03-SYSTEM/SYSTEM-ARCHITECTURE.md §8.9). Own key (WATCHTOWER_MNEMONIC),
// own process, never imports the operator's code or key. Pre-syncs turnstile-1 from its first inbox entry, then decides every new
// batch the moment its block arrives (WebSocket NewBlock, 1 s polling fallback).
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { loadEnv } from "@turnstile/core";
import * as ops from "@turnstile/core/ops";
import { HeadFeed } from "./sync.ts";
import { RollupWatch } from "./replay.ts";
import { OtherRollups } from "./others.ts";
import { makeWatchStore } from "./store.ts";

const env = loadEnv();
const log = ops.makeLogger("watchtower");
const startedAt = new Date().toISOString();
const { rdk, rest } = ops.chainReader({ rest: env.QORE_REST });
const store = makeWatchStore(log);
const mnemonic = process.env.WATCHTOWER_MNEMONIC;
const tx = mnemonic ? await ops.connectTx(rdk, mnemonic) : undefined;
const window = (await rest.getRollup(env.ROLLUP_ID)).challengeWindowSec ?? 3600;
await store.ensureRollup(env.ROLLUP_ID, (await rest.getRollup(env.ROLLUP_ID)).creator, "qledger-v1", true);

const feed = new HeadFeed(env.QORE_RPC, (b) => { void onBlock(b); }, (e) => log.info({ ...e }));
const deps = { rest, restUrl: env.QORE_REST, store, log, feed, chainId: env.QORE_CHAIN_ID, tx, windowSecs: window };
const ours = new RollupWatch(deps, env.ROLLUP_ID, true, !!tx);
const others = new OtherRollups(deps, env.ROLLUP_ID, { challengeOthers: process.env.WATCH_OTHER_CHALLENGE === "true", maxEntries: Number(process.env.WATCH_OTHER_MAX_ENTRIES ?? 3000) });
let processedHeight = 0;
let blocks = 0;

async function onBlock(b: { height: number; timeMs: number; seenMs: number; via: string }) {
  blocks++;
  void ours.warm();
  await ours.check();
  processedHeight = b.height;
  if (blocks % 20 === 0) void store.setCursor(`watchtower:${env.ROLLUP_ID}`, b.height);
}

log.info({ event: "boot", watchtower: tx?.address ?? null, rollup: env.ROLLUP_ID, windowSecs: window, canChallenge: !!tx, db: store.enabled });
await ours.warm();                  // one read of the whole inbox, so the pre-sync below judges every batch from memory
await ours.check();                 // pre-sync before declaring healthy
feed.start();
// other rollups: discover every minute, sweep every 20 s (read only)
if (process.env.WATCH_OTHER_ROLLUPS !== "false") {
  const loop = async () => { try { await others.discover(); await others.sweep(); } catch (e) { log.error({ event: "others_error", err: ops.errText(e) }); } };
  setTimeout(function tick() { void loop().finally(() => setTimeout(tick, 20_000)); }, 3_000);
}

const app = new Hono();
app.get("/health", (c) => {
  const headLag = feed.height ? Math.max(0, feed.height - processedHeight) : null;
  const synced = ours.synced && feed.via !== "down" && headLag !== null && headLag <= 2;
  return c.json({ service: "watchtower", ok: synced, synced, headLag, head: feed.height, feed: feed.via, rollupsWatched: 1 + others.watches.size, lastCheckAt: ours.lastCheckAt ? new Date(ours.lastCheckAt).toISOString() : null,
    network: env.QORE_CHAIN_ID, startedAt, watchtower: tx?.address ?? null, canChallenge: !!tx,
    ours: { rollup: env.ROLLUP_ID, nextBatch: ours.replayer.next, batchesChecked: ours.checked, mismatches: ours.mismatches, lastError: ours.lastError ?? null },
    others: others.summary() }, synced ? 200 : 503);
});
serve({ fetch: app.fetch, port: env.PORT }, (i) => log.info({ event: "listening", port: i.port }));
