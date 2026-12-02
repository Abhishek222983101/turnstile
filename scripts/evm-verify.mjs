// Asks the deployed TurnstileReceipts contract (QoreChain EVM) to verify the ML-DSA-87 anchor of every batch with the chain's pqcVerify
// precompile. `--record` also sends verifyAndRecord transactions (stores the verified anchors on chain). The deployer needs an open EVM window
// (see contracts/README.md); the script re-opens it with the workshop tooling when it runs out.
//   node scripts/evm-verify.mjs [--record] [--limit N]
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import os from "node:os"; import path from "node:path";
import { createRdkClient, RestClient } from "@qorechain/rdk";

const CONTRACT = process.env.RECEIPTS_CONTRACT ?? JSON.parse(readFileSync("contracts/deployment.json", "utf8")).address;
const EVM = "https://evm-testnet.qore.host", ROLLUP = "turnstile-1", CHAIN = "qorechain-diana";
const record = process.argv.includes("--record"), limit = Number(process.argv[process.argv.indexOf("--limit") + 1] || 999);
const cast = (args, o = {}) => execFileSync(process.env.HOME + "/.foundry/bin/cast", args, { encoding: "utf8", maxBuffer: 64 << 20, ...o }).trim();
const rdk = createRdkClient({ network: "testnet" }), rest = new RestClient(rdk.network.endpoints.rest);
const anchors = await rest.getAnchors(ROLLUP), batches = await rest.listBatches(ROLLUP);
const out = path.join("docs", "evidence", "evm-verify.json"); const prev = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : { rows: [] };
const rows = new Map(prev.rows.map((r) => [r.batch, r]));
const hex = (v) => (v ? "0x" + String(v).replace(/^0x/, "") : "0x");
const sig = (a) => hex(a.signature ?? a.pqcSignature);
console.log("creator key:", cast(["call", CONTRACT, "creatorKey()(bool,uint8,bool,uint256)", "--rpc-url", EVM]).replace(/\n/g, " "));
let n = 0;
for (const b of batches) {
  const a = anchors.find((x) => x.stateRoot.replace(/^0x/, "").toLowerCase() === b.stateRoot.replace(/^0x/, "").toLowerCase());
  if (!a || n >= limit) continue;
  const args = [CHAIN, ROLLUP, String(a.layerHeight), hex(a.stateRoot), hex(a.validatorSetHash), String(a.transactionCount ?? b.txCount), hex(a.compressedStateProof), sig(a)];
  let ok; try { ok = cast(["call", CONTRACT, "verify(string,string,uint64,bytes32,bytes,uint64,bytes,bytes)(bool)", ...args, "--rpc-url", EVM]) === "true"; } catch (e) { ok = `error: ${String(e.stderr ?? e.message).slice(0, 120)}`; }
  const row = rows.get(b.batchIndex) ?? { batch: b.batchIndex, stateRoot: b.stateRoot };
  row.verified = ok; rows.set(b.batchIndex, row); n++;
  console.log(`batch ${String(b.batchIndex).padStart(2)}  txCount ${String(a.transactionCount ?? b.txCount).padStart(2)}  pqcVerify via contract: ${ok}`);
  if (record && ok === true && !row.recordTx) {
    const pk = process.env.EVM_PRIVATE_KEY; if (!pk) throw new Error("set EVM_PRIVATE_KEY to --record");
    try {
      row.recordTx = cast(["send", CONTRACT, "verifyAndRecord(string,uint64,string,string,uint64,bytes32,bytes,uint64,bytes,bytes)", ROLLUP, String(b.batchIndex), ...args, "--rpc-url", EVM, "--private-key", pk, "--json"]).match(/"transactionHash":"(0x[0-9a-f]+)"/)?.[1];
      console.log(`   recorded on chain: ${row.recordTx}`);
    } catch (e) { console.log("   record failed:", String(e.stderr ?? e.message).slice(0, 160).replace(/\n/g, " ")); break; }
  }
}
writeFileSync(out, JSON.stringify({ contract: CONTRACT, at: new Date().toISOString(), rows: [...rows.values()].sort((a, b) => a.batch - b.batch) }, null, 2));
console.log(`${[...rows.values()].filter((r) => r.verified === true).length} of ${rows.size} anchors verified by the contract`);
