// Seeds turnstile-1 and submits batch 0 (starts the 1 h challenge clock for the first withdrawal).
// Deposits 5 QOR to each buyer's rollup account; buyer-a pays seller-rating 0.05 QOR (first paid call);
// buyer-a withdraws 0.5 QOR to its qor1 address. Idempotent via var/rollup.json. Testnet only.
//   node scripts/rollup-first-batch.mjs
import { readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRdkClient, signerFromEnv, pqcKeypairFromEnv, RestClient, decodeRdkTxError, qledgerKeypairFromSeed,
  signQledgerTx, encodeQledgerTx, planQledgerBatch, QledgerLedger, bytesToHex } from "@qorechain/rdk";

const DIR = process.env.TURNSTILE_KEYS_DIR ?? path.join(os.homedir(), ".config", "turnstile");
const CHAIN = "qorechain-diana";
const STATE = "var/rollup.json";
const state = JSON.parse(readFileSync(STATE, "utf8"));
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 2));
const id = state.rollupId;
const key = (r) => JSON.parse(readFileSync(path.join(DIR, `${r}.json`), "utf8"));
const l2 = (r) => qledgerKeypairFromSeed(key(r).l2Seed);
const A = l2("buyer-a"), B = l2("buyer-b"), SR = l2("seller-rating");
const rdk = createRdkClient({ network: "testnet" });
const rest = new RestClient(rdk.network.endpoints.rest);
const op = key("operator");
const env = { QORE_MNEMONIC: op.mnemonic };
const signer = await signerFromEnv(env);
const pqc = await pqcKeypairFromEnv(rdk, op.address, env);
const tx = await rdk.connectTx(signer, { gasPrice: "0.15uqor", pqcKeypair: pqc.keypair, includePqcPublicKey: pqc.includePqcPublicKey });
state.txs ??= {};
const step = async (name, fn) => {
  if (state.txs[name]) return;
  const res = await fn();
  if (res.code !== 0) throw new Error(`${name}: ${decodeRdkTxError({ code: res.code, codespace: res.codespace ?? "", rawLog: res.rawLog }).message} | ${res.rawLog ?? ""}`);
  state.txs[name] = res.transactionHash; save();
  console.log(`✓ ${name.padEnd(22)} ${res.transactionHash}  h${res.height}`);
};
const height = async () => Number((await (await fetch(`${rdk.network.endpoints.rest}/cosmos/base/tendermint/v1beta1/blocks/latest`)).json()).block.header.height);

await step("deposit-buyer-a", () => tx.depositToRollup({ rollupId: id, account: A.accountId, amount: 5_000_000 }, { fee: "auto" }));
await step("deposit-buyer-b", () => tx.depositToRollup({ rollupId: id, account: B.accountId, amount: 5_000_000 }, { fee: "auto" }));
const buyerA = key("buyer-a");
await step("l2-pay-seller-rating", () => tx.postRollupData({ rollupId: id, data: encodeQledgerTx(signQledgerTx({ chainId: CHAIN, rollupId: id, ...A, nonce: 0, to: SR.accountId, amount: 50_000 })) }, { fee: "auto" }));
await step("l2-withdraw-buyer-a", () => tx.postRollupData({ rollupId: id, data: encodeQledgerTx(signQledgerTx({ chainId: CHAIN, rollupId: id, ...A, nonce: 1, recipient: buyerA.address, amount: 500_000 })) }, { fee: "auto" }));
state.lastPostHeight ??= await height(); save();

if (!state.txs.batch0) {
  while ((await height()) < state.lastPostHeight + 21) await new Promise((r) => setTimeout(r, 3000));
  const plan = await planQledgerBatch(rest, { chainId: CHAIN, rollupId: id, submitter: tx.address, ledger: new QledgerLedger() });
  console.log(`batch 0 plan: ${plan.entries.length} entries, ${plan.result.withdrawals.length} withdrawals`);
  await step("batch0", () => tx.submitBatch(plan.input, { fee: "auto" }));
  state.batch0 = { submittedAt: new Date().toISOString(), entries: plan.entries.length,
    withdrawals: plan.result.withdrawals.map((w) => ({ index: String(w.index), recipient: w.recipient, amount: String(w.amount) })) };
  save();
}
console.log(`batch 0 submitted ${state.batch0.submittedAt}; first withdrawal possible after the 3,600 s window`);
