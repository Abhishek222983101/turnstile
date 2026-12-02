// Creates Turnstile's testnet accounts. Testnet only: test QOR has no value.
// Each role gets a 24-word mnemonic (secp256k1 + ML-DSA-87 for QoreChain, ML-KEM-1024 seal keys
// derived from it) and, for rollup users, a 32-byte seed for its ML-DSA-44 qledger account.
// Files: ~/.config/turnstile/<role>.json, mode 0600, folder 0700. Existing files are never overwritten.
// Prints only role, qor1 address and rollup account id. Secrets are never printed or logged.
//   node scripts/keys-new.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Bip39, Random } from "@cosmjs/crypto";
import { signerFromEnv, qledgerKeypairFromSeed, bytesToHex } from "@qorechain/rdk";

const DIR = process.env.TURNSTILE_KEYS_DIR ?? path.join(os.homedir(), ".config", "turnstile");

// role, purpose, needs a rollup (qledger) account
const ROLES = [
  ["operator", "rollup creator, sequencer, batch submitter (ML-DSA-87 anchors)", false],
  ["watchtower", "independent watchtower: replays batches, sends fraud challenges", false],
  ["facilitator", "x402 facilitator: posts buyers' signed payments to the inbox, pays L1 gas", false],
  ["seller-rating", "seller: rollup risk rating API", true],
  ["seller-pqready", "seller: post-quantum readiness report API", true],
  ["seller-oracle", "seller: chain data API (supplier of the rating API)", true],
  ["buyer-a", "buyer agent A", true],
  ["buyer-b", "buyer agent B (MCP client)", true],
];

mkdirSync(DIR, { recursive: true, mode: 0o700 });
chmodSync(DIR, 0o700);

const rows = [];
for (const [role, purpose, l2] of ROLES) {
  const file = path.join(DIR, `${role}.json`);
  if (!existsSync(file)) {
    const mnemonic = Bip39.encode(Random.getBytes(32)).toString();
    const signer = await signerFromEnv({ QORE_MNEMONIC: mnemonic });
    const [acct] = await signer.getAccounts();
    const rec = { network: "qorechain-diana", role, purpose, address: acct.address, mnemonic, createdAt: new Date().toISOString() };
    if (l2) rec.l2Seed = bytesToHex(Random.getBytes(32));
    writeFileSync(file, JSON.stringify(rec, null, 2), { mode: 0o600 });
  }
  chmodSync(file, 0o600);
  const rec = JSON.parse(readFileSync(file, "utf8"));
  const l2Id = rec.l2Seed ? bytesToHex(qledgerKeypairFromSeed(rec.l2Seed).accountId) : "";
  rows.push({ role, address: rec.address, l2: l2Id });
}

for (const r of rows) console.log(`${r.role.padEnd(15)} ${r.address}${r.l2 ? `   rollup account ${r.l2.slice(0, 16)}…` : ""}`);
writeFileSync(path.join(DIR, "addresses.json"), JSON.stringify(rows, null, 2), { mode: 0o600 });
console.log(`\nkeys in ${DIR} (0600). Public list: ${path.join(DIR, "addresses.json")}`);
