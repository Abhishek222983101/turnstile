// Prints the uqor balance of every Turnstile account (REST, read-only).
//   node scripts/fund-check.mjs
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const DIR = process.env.TURNSTILE_KEYS_DIR ?? path.join(os.homedir(), ".config", "turnstile");
const REST = process.env.QORE_REST ?? "https://api-testnet.qore.host";
const rows = JSON.parse(readFileSync(path.join(DIR, "addresses.json"), "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let total = 0;
for (const r of rows) {
  const res = await fetch(`${REST}/cosmos/bank/v1beta1/balances/${r.address}/by_denom?denom=uqor`);
  const amt = Number((await res.json()).balance?.amount ?? 0) / 1e6;
  total += amt;
  console.log(`${r.role.padEnd(15)} ${r.address}  ${amt.toLocaleString("en-US", { maximumFractionDigits: 6 })} QOR`);
  await sleep(1100);
}
console.log(`total ${total.toLocaleString("en-US")} QOR`);
