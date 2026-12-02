// Sends each role its share from the operator account (testnet). Idempotent: tops up only
// what is missing, so re-running sends nothing once balances meet the targets.
//   node scripts/fund-distribute.mjs          (dry run: prints the plan)
//   node scripts/fund-distribute.mjs --send   (broadcasts)
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRdkClient, signerFromEnv, pqcKeypairFromEnv, decodeRdkTxError } from "@qorechain/rdk";

const DIR = process.env.TURNSTILE_KEYS_DIR ?? path.join(os.homedir(), ".config", "turnstile");
const REST = process.env.QORE_REST ?? "https://api-testnet.qore.host";
const SEND = process.argv.includes("--send");
// Targets in QOR (FUNDS.md allocation: watchtower 50, facilitator 60, sellers 10 each, buyers 15 each)
const TARGETS = { watchtower: 50, facilitator: 60, "seller-rating": 10, "seller-pqready": 10, "seller-oracle": 10, "buyer-a": 15, "buyer-b": 15 };

const rows = JSON.parse(readFileSync(path.join(DIR, "addresses.json"), "utf8"));
const bal = async (a) => Number((await (await fetch(`${REST}/cosmos/bank/v1beta1/balances/${a}/by_denom?denom=uqor`)).json()).balance?.amount ?? 0);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const op = JSON.parse(readFileSync(path.join(DIR, "operator.json"), "utf8"));
const opBal = await bal(op.address);
console.log(`operator ${op.address} has ${(opBal / 1e6).toLocaleString("en-US")} QOR`);

const plan = [];
for (const r of rows) {
  if (!(r.role in TARGETS)) continue;
  await sleep(1100);
  const have = await bal(r.address);
  const need = TARGETS[r.role] * 1e6 - have;
  if (need > 0) plan.push({ role: r.role, address: r.address, amount: need });
}
const sum = plan.reduce((s, p) => s + p.amount, 0);
for (const p of plan) console.log(`  → ${p.role.padEnd(15)} ${p.address} ${(p.amount / 1e6).toFixed(6)} QOR`);
console.log(`total to send ${(sum / 1e6).toFixed(6)} QOR`);
if (!plan.length || !SEND) process.exit(0);
if (opBal < sum + 1e6) throw new Error("operator balance too low for the plan plus fees");

const rdk = createRdkClient({ network: "testnet" });
const env = { QORE_MNEMONIC: op.mnemonic };
const signer = await signerFromEnv(env);
const pqc = await pqcKeypairFromEnv(rdk, op.address, env);
const tx = await rdk.connectTx(signer, { gasPrice: "0.15uqor", pqcKeypair: pqc.keypair, includePqcPublicKey: pqc.includePqcPublicKey });
const msgs = plan.map((p) => ({
  typeUrl: "/cosmos.bank.v1beta1.MsgSend",
  value: { fromAddress: op.address, toAddress: p.address, amount: [{ denom: "uqor", amount: String(p.amount) }] },
}));
const res = await tx.broadcast(msgs, { fee: "auto", memo: "turnstile: fund roles" }); // untyped RdkTxClient.broadcast: signs hybrid (ML-DSA-87 + secp256k1), required once a PQC key is registered
if (res.code !== 0) throw new Error(decodeRdkTxError({ code: res.code, codespace: res.codespace ?? "", rawLog: res.rawLog }).message);
console.log(`sent in one tx: ${res.transactionHash} (height ${res.height})`);
