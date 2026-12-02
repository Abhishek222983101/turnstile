// Dry run of the watchtower's fraud path on REAL chain data, nothing is sent: replays the rollup, then for the last batch pretends one bit of its
// state root was flipped and times each step our watchtower would take (read entries, replay, build fraud proof, decide with checkQledgerFraud).
//   node scripts/watch-bench.mjs [rollup=turnstile-1]
import { createRdkClient, RestClient } from "@qorechain/rdk";
import { RollupReplayer } from "../packages/core/src/ledger-replay.ts";
import { buildFraudCase } from "../services/watchtower/src/challenge.ts";

const ROLLUP = process.argv[2] ?? "turnstile-1", CHAIN = "qorechain-diana";
const rdk = createRdkClient({ network: "testnet" }), rest = new RestClient(rdk.network.endpoints.rest);
const env = { chainId: CHAIN, rollupId: ROLLUP };
const batches = (await rest.listBatches(ROLLUP)).filter((b) => !/reject/i.test(b.status)).sort((a, b) => a.batchIndex - b.batchIndex);
const last = batches.at(-1), rp = new RollupReplayer(rest, env);
await rp.prefetch(Number(last.inboxStart));            // one read of the history (the replayer then judges every earlier batch from memory)
for (const b of batches.slice(0, -1)) await rp.advance(b);
const inbox = await rest.getInbox(ROLLUP);
let t = performance.now(); const lap = () => { const n = performance.now(); const d = Math.round(n - t); t = n; return d; };
await rp.prefetch(Number(last.inboxEnd)); const prefetchMs = lap();            // done in the background, one block earlier in production
const fraudBatch = { ...last, stateRoot: last.stateRoot.slice(0, -1) + (last.stateRoot.endsWith("0") ? "1" : "0") };
lap(); const r = await rp.advance(fraudBatch); const replayMs = lap();            // on the critical path: from memory
const fc = buildFraudCase(env, fraudBatch, r); const proofMs = lap();
console.log(JSON.stringify({ rollup: ROLLUP, batch: last.batchIndex, entries: r.entries.length, mismatch: r.mismatch, fraudDecidedByChainFunction: fc.fraud, proofBytes: fc.proof.length,
  prefetchMs_offCriticalPath: prefetchMs, replayFromMemoryMs: replayMs, buildAndDecideProofMs: proofMs, criticalPathMs: replayMs + proofMs, inboxHead: inbox.headSequence }, null, 1));
