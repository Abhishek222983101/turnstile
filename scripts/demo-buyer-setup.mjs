// Creates the capped demo buyer used by POST /api/v1/demo/pay (D-13, D-16) and funds it from the operator.
// Testnet only. Key file ~/.config/turnstile/buyer-demo.json (0600). Idempotent. Prints addresses and tx hashes only.
//   node scripts/demo-buyer-setup.mjs [sendQor=25] [depositQor=10]
import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Bip39, Random } from "@cosmjs/crypto";
import { createRdkClient, signerFromEnv, pqcKeypairFromEnv, decodeRdkTxError, qledgerKeypairFromSeed, bytesToHex } from "@qorechain/rdk";
import { deriveSealKeys } from "@qorechain/qoreseal";

const DIR = process.env.TURNSTILE_KEYS_DIR ?? path.join(os.homedir(), ".config", "turnstile");
const file = path.join(DIR, "buyer-demo.json");
const sendQor = Number(process.argv[2] ?? 25), depositQor = Number(process.argv[3] ?? 10);
const rdk = createRdkClient({ network: "testnet" });
const conn = async (k) => {
  const env = { QORE_MNEMONIC: k.mnemonic }, signer = await signerFromEnv(env), pqc = await pqcKeypairFromEnv(rdk, k.address, env);
  return rdk.connectTx(signer, { gasPrice: "0.15uqor", pqcKeypair: pqc.keypair, includePqcPublicKey: pqc.includePqcPublicKey });
};
const ok = (res, what) => {
  if (res.code !== 0) throw new Error(`${what}: ${decodeRdkTxError({ code: res.code, codespace: res.codespace ?? "", rawLog: res.rawLog }).message}`);
  console.log(`✓ ${what.padEnd(26)} ${res.transactionHash}`); return res.transactionHash;
};
if (!existsSync(file)) {
  const mnemonic = Bip39.encode(Random.getBytes(32)).toString();
  const [a] = await (await signerFromEnv({ QORE_MNEMONIC: mnemonic })).getAccounts();
  writeFileSync(file, JSON.stringify({ network: "qorechain-diana", role: "buyer-demo", purpose: "capped demo buyer for the public playground", address: a.address, mnemonic, l2Seed: bytesToHex(Random.getBytes(32)), createdAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
}
chmodSync(file, 0o600);
const demo = JSON.parse(readFileSync(file, "utf8"));
const rest = rdk.network.endpoints.rest;
const bal = async (a) => Number((await (await fetch(`${rest}/cosmos/bank/v1beta1/balances/${a}/by_denom?denom=uqor`)).json()).balance?.amount ?? 0) / 1e6;
console.log("buyer-demo", demo.address, "balance", await bal(demo.address), "QOR");
if ((await bal(demo.address)) < sendQor / 2) {
  const op = JSON.parse(readFileSync(path.join(DIR, "operator.json"), "utf8"));
  const tx = await conn(op);
  ok(await tx.broadcast([{ typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: { fromAddress: op.address, toAddress: demo.address, amount: [{ denom: "uqor", amount: String(Math.round(sendQor * 1e6)) }] } }], { fee: "auto", memo: "turnstile: fund demo buyer" }), `fund demo buyer ${sendQor} QOR`);
}
const me = await conn(demo);
ok(await me.registerKemKey({ publicKey: deriveSealKeys({ mnemonic: demo.mnemonic }).mlkemPublicKey }, { fee: "auto" }), "registerKemKey buyer-demo");
const acct = qledgerKeypairFromSeed(demo.l2Seed).accountId;
ok(await me.depositToRollup({ rollupId: "turnstile-1", account: acct, amount: Math.round(depositQor * 1e6) }, { fee: "auto" }), `deposit ${depositQor} QOR to the rollup`);
console.log("rollup account", bytesToHex(acct));
