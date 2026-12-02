// Verify and claim a withdrawal from a self-contained exit file (receipts/exit-*.json) using only the file and the chain: no Turnstile server is involved.
//   npx tsx scripts/claim.mjs <exit.json> [--verify-only] [--role operator] [--owner <role>]
//   A sealed exit file (turnstile/exit-sealed) is opened first with the recipient's ML-KEM key (--owner, default --role).
//       (the claim is paid by any funded account; funds go to the file's recipient)
import { readFileSync } from "node:fs";
import { createRdkClient } from "@qorechain/rdk";
import { deriveSealKeys } from "@qorechain/qoreseal";
import { ops, loadRoleKey, connectRoleTx } from "../packages/core/src/index.ts";
const file = process.argv[2]; if (!file) { console.error("usage: claim.mjs <exit.json> [--verify-only] [--role operator]"); process.exit(2); }
const role = process.argv.includes("--role") ? process.argv[process.argv.indexOf("--role") + 1] : "operator";
const owner = process.argv.includes("--owner") ? process.argv[process.argv.indexOf("--owner") + 1] : role;
const rdk = createRdkClient({ network: "testnet" });
let doc = JSON.parse(readFileSync(file, "utf8"));
if (doc.kind === "turnstile/exit-sealed") {
  try { doc = ops.openExit(doc, deriveSealKeys({ mnemonic: loadRoleKey(owner).mnemonic })); console.log(`sealed exit file opened with the key of role ${owner}`); }
  catch { console.error(`cannot open: this file is sealed to ${doc.recipient}'s ML-KEM key, and role ${owner} does not hold it`); process.exit(1); }
}
const text = JSON.stringify(doc);
const v = await ops.verifyExit(JSON.parse(text), { rdk });
console.log(`exit file ${file}: ${v.valid ? "VALID" : "NOT VALID"}`); for (const [k, ok] of Object.entries(v.checks)) console.log(`  ${ok ? "✓" : "✗"} ${k}`);
if (process.argv.includes("--verify-only") || !v.valid) process.exit(v.valid ? 0 : 1);
const res = await ops.claimExit(JSON.parse(text), { rdk, tx: await connectRoleTx(loadRoleKey(role)) });
console.log("claim:", JSON.stringify(res, (_k, x) => (typeof x === "bigint" ? x.toString() : x)).slice(0, 400));
