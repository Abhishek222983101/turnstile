// Replays turnstile-1 from its first inbox entry and compares every batch's roots with the chain.
//   node scripts/replay-check.mjs
import { createRdkClient, RestClient } from "@qorechain/rdk";
import { RollupReplayer } from "../packages/core/src/ledger-replay.ts";
const id = process.env.ROLLUP_ID ?? "turnstile-1";
const rdk = createRdkClient({ network: "testnet" });
const rest = new RestClient(rdk.network.endpoints.rest);
const rp = new RollupReplayer(rest, { chainId: "qorechain-diana", rollupId: id });
const out = await rp.sync(await rest.listBatches(id));
for (const r of out) console.log(`batch ${r.batchIndex}: ${r.entries.length} entries  ${r.ok ? "MATCH" : "MISMATCH " + r.mismatch}  state ${r.computed.stateRoot.slice(0, 16)}…`);
process.exit(out.every((r) => r.ok) ? 0 : 1);
