// P1.1: register ML-KEM-1024 keys (QoreSeal-derived from each role's mnemonic) in the chain registry,
// give every seller a rollup account (1 QOR deposit), and run the inbox spikes (latency, non-tx post).
// Idempotent through var/p1-1.json. Testnet only. Never prints secrets.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRdkClient, signerFromEnv, pqcKeypairFromEnv, RestClient, decodeRdkTxError, qledgerKeypairFromSeed,
  signQledgerTx, encodeQledgerTx, kemKeyFingerprint, bytesToHex } from "@qorechain/rdk";
import { deriveSealKeys, seal, envelopeSize } from "@qorechain/qoreseal";

const DIR = process.env.TURNSTILE_KEYS_DIR ?? path.join(os.homedir(), ".config", "turnstile");
const CHAIN = "qorechain-diana", ID = "turnstile-1", STATE = "var/p1-1.json";
const st = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : { txs: {}, spikes: {} };
const save = () => writeFileSync(STATE, JSON.stringify(st, null, 2));
const key = (r) => JSON.parse(readFileSync(path.join(DIR, `${r}.json`), "utf8"));
const rdk = createRdkClient({ network: "testnet" });
const rest = new RestClient(rdk.network.endpoints.rest);
const conn = async (role) => {
  const k = key(role), env = { QORE_MNEMONIC: k.mnemonic };
  const signer = await signerFromEnv(env); const pqc = await pqcKeypairFromEnv(rdk, k.address, env);
  return rdk.connectTx(signer, { gasPrice: "0.15uqor", pqcKeypair: pqc.keypair, includePqcPublicKey: pqc.includePqcPublicKey });
};
const ok = (res, what) => {
  if (res.code !== 0) throw new Error(`${what}: ${decodeRdkTxError({ code: res.code, codespace: res.codespace ?? "", rawLog: res.rawLog }).message}`);
  console.log(`✓ ${what.padEnd(28)} ${res.transactionHash}`); return res.transactionHash;
};
const ROLES = ["operator", "watchtower", "facilitator", "seller-rating", "seller-pqready", "seller-oracle", "buyer-a", "buyer-b"];

// 1. KEM registry
for (const r of ROLES) {
  if (st.txs[`kem-${r}`]) continue;
  const tx = await conn(r);
  const { mlkemPublicKey } = deriveSealKeys({ mnemonic: key(r).mnemonic });
  st.txs[`kem-${r}`] = ok(await tx.registerKemKey({ publicKey: mlkemPublicKey }, { fee: "auto" }), `registerKemKey ${r}`); save();
}
// 2. seller rollup accounts (operator deposits 1 QOR each)
const op = await conn("operator");
for (const r of ["seller-rating", "seller-pqready", "seller-oracle"]) {
  if (st.txs[`dep-${r}`]) continue;
  const acct = qledgerKeypairFromSeed(key(r).l2Seed).accountId;
  st.txs[`dep-${r}`] = ok(await op.depositToRollup({ rollupId: ID, account: acct, amount: 1_000_000 }, { fee: "auto" }), `deposit 1 QOR ${r}`); save();
}
// 3. spike A: sealed 1 KiB usage record to 2 recipients — size, and is a non-tx post accepted?
const fac = await conn("facilitator");
if (!st.spikes.sealed) {
  const recips = ["buyer-b", "seller-rating"].map((r) => ({ mlkemPublicKey: deriveSealKeys({ mnemonic: key(r).mnemonic }).mlkemPublicKey }));
  const env = await seal({ mode: "mlkem", recipients: recips, plaintext: new Uint8Array(1024).fill(7), aad: new TextEncoder().encode("turnstile/usage/v1"), chainId: CHAIN, purpose: "turnstile/usage/v1" });
  const bytes = env instanceof Uint8Array ? env : env.bytes ?? env;
  st.spikes.sealed = { envelopeBytes: bytes.length, limit: 6144 };
  const t0 = Date.now(); const res = await fac.postRollupData({ rollupId: ID, data: bytes }, { fee: "auto" });
  st.spikes.sealed.accepted = res.code === 0; st.spikes.sealed.code = res.code; st.spikes.sealed.ms = Date.now() - t0;
  if (res.code === 0) st.txs["sealed-usage-record-spike"] = res.transactionHash;
  console.log("sealed spike", st.spikes.sealed); save();
}
// 4. spike B: 10 valid transfers buyer-b -> seller-rating, measure post->included latency
if (!st.spikes.latencyMs) {
  const B = qledgerKeypairFromSeed(key("buyer-b").l2Seed), S = qledgerKeypairFromSeed(key("seller-rating").l2Seed);
  const ms = [];
  for (let n = 0; n < 10; n++) {
    const data = encodeQledgerTx(signQledgerTx({ chainId: CHAIN, rollupId: ID, ...B, nonce: n, to: S.accountId, amount: 1000 }));
    const t0 = Date.now(); const res = await fac.postRollupData({ rollupId: ID, data }, { fee: "auto" }); ms.push(Date.now() - t0);
    if (res.code !== 0) throw new Error("latency spike post failed " + res.rawLog);
    if (n === 0) st.txs["spike-first-transfer"] = res.transactionHash;
  }
  ms.sort((a, b) => a - b); st.spikes.latencyMs = { samples: ms, p50: ms[4], max: ms[9] }; console.log("latency", st.spikes.latencyMs); save();
}
const bal = Number(await rest.getBalance(key("facilitator").address)) / 1e6;
st.spikes.facilitatorBalanceQor = bal; save(); console.log("facilitator balance", bal, "QOR");
