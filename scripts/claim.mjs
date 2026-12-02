// Verify and claim a withdrawal from a self-contained exit file (receipts/exit-*.json) using only the file and the chain: no Turnstile server is involved.
//   npx tsx scripts/claim.mjs <exit.json> [--verify-only] [--role operator]     (the claim is paid by any funded account; funds go to the file's recipient)
import { readFileSync } from "node:fs";
import { createRdkClient } from "@qorechain/rdk";
import { ops, loadRoleKey, connectRoleTx } from "../packages/core/src/index.ts";
const file = process.argv[2]; if (!file) { console.error("usage: claim.mjs <exit.json> [--verify-only] [--role operator]"); process.exit(2); }
const role = process.argv.includes("--role") ? process.argv[process.argv.indexOf("--role") + 1] : "operator";
const rdk = createRdkClient({ network: "testnet" }), text = readFileSync(file, "utf8");
const v = await ops.verifyExit(JSON.parse(text), { rdk });
console.log(`exit file ${file}: ${v.valid ? "VALID" : "NOT VALID"}`); for (const [k, ok] of Object.entries(v.checks)) console.log(`  ${ok ? "✓" : "✗"} ${k}`);
if (process.argv.includes("--verify-only") || !v.valid) process.exit(v.valid ? 0 : 1);
const res = await ops.claimExit(JSON.parse(text), { rdk, tx: await connectRoleTx(loadRoleKey(role)) });
console.log("claim:", JSON.stringify(res, (_k, x) => (typeof x === "bigint" ? x.toString() : x)).slice(0, 400));
