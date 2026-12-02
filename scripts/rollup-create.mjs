// Creates rollup `turnstile-1` and bonds the operator as submitter. Idempotent (state in var/rollup.json).
// Based on QoreChain Workshop 4 (01-rollup/rollup.mjs, prepare step). Testnet only.
//   node scripts/rollup-create.mjs           (checks: id free? balance enough?)
//   node scripts/rollup-create.mjs --send    (broadcasts)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRdkClient, signerFromEnv, pqcKeypairFromEnv, RestClient, decodeRdkTxError } from "@qorechain/rdk";

const DIR = process.env.TURNSTILE_KEYS_DIR ?? path.join(os.homedir(), ".config", "turnstile");
const ID = process.env.ROLLUP_ID ?? "turnstile-1";
const STATE = "var/rollup.json";
const SEND = process.argv.includes("--send");
mkdirSync("var", { recursive: true });
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : { rollupId: ID, txs: {} };
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 2));
const qor = (u) => `${(Number(u) / 1e6).toLocaleString("en-US")} QOR`;

const rdk = createRdkClient({ network: "testnet" });
const rest = new RestClient(rdk.network.endpoints.rest);
const op = JSON.parse(readFileSync(path.join(DIR, "operator.json"), "utf8"));
const params = await rest.getParams();
const bal = Number((await (await fetch(`https://api-testnet.qore.host/cosmos/bank/v1beta1/balances/${op.address}/by_denom?denom=uqor`)).json()).balance?.amount ?? 0);
const exists = (await rest.listRollups()).find((r) => r.rollupId === ID);
const need = Number(params.minStakeForRollup) + Number(params.minSubmitterBond);
console.log(`operator ${op.address}: ${qor(bal)} | stake ${qor(params.minStakeForRollup)} + bond ${qor(params.minSubmitterBond)} | ${ID}: ${exists ? `exists (${exists.status})` : "free"}`);
if (exists && !state.txs.create) console.log("WARNING: id taken by someone else? set ROLLUP_ID"), process.exit(1);
if (!SEND) process.exit(0);
if (!state.txs.create && bal < need + 5e6) throw new Error(`need ≥ ${qor(need + 5e6)}`);

const env = { QORE_MNEMONIC: op.mnemonic };
const signer = await signerFromEnv(env);
const pqc = await pqcKeypairFromEnv(rdk, op.address, env);
const tx = await rdk.connectTx(signer, { gasPrice: "0.15uqor", pqcKeypair: pqc.keypair, includePqcPublicKey: pqc.includePqcPublicKey });
const check = (res, what) => {
  if (res.code !== 0) throw new Error(`${what}: ${decodeRdkTxError({ code: res.code, codespace: res.codespace ?? "", rawLog: res.rawLog }).message} | ${res.rawLog ?? ""}`);
  console.log(`✓ ${what}  ${res.transactionHash}  height ${res.height}`);
  return res.transactionHash;
};
if (!state.txs.create) { state.txs.create = check(await tx.createRollup({ rollupId: ID, profile: "nft", vmType: "native", stakeAmount: params.minStakeForRollup, executionVm: "qledger-v1", sequencing: "based" }, { fee: "auto" }), `createRollup ${ID}`); save(); }
if (!state.txs.bond) { state.txs.bond = check(await tx.bondRollupSubmitter({ rollupId: ID, amount: params.minSubmitterBond }, { fee: "auto" }), "bondRollupSubmitter"); save(); }
console.log(JSON.stringify(await rest.getRollup?.(ID) ?? (await rest.listRollups()).find((r) => r.rollupId === ID), null, 1).slice(0, 800));
