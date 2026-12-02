// Sends QOR from the operator to the EVM deployer's account (testnet only). The deployer account is created with the QoreChain workshop-2
// tooling (https://github.com/qorechain/build-before-qday, workshop-2/01-qday-vault: `pnpm window register|open`), see contracts/README.md.
//   node scripts/evm-fund.mjs <qor1 address> [qor=30]
import { readFileSync } from "node:fs"; import os from "node:os"; import path from "node:path";
import { createRdkClient, signerFromEnv, pqcKeypairFromEnv } from "@qorechain/rdk";
const [to, qor = "30"] = process.argv.slice(2);
if (!/^qor1/.test(to)) { console.error("usage: evm-fund.mjs <qor1…> [qor]"); process.exit(2); }
const rdk = createRdkClient({ network: "testnet" });
const op = JSON.parse(readFileSync(path.join(process.env.TURNSTILE_KEYS_DIR ?? path.join(os.homedir(), ".config", "turnstile"), "operator.json"), "utf8"));
const env = { QORE_MNEMONIC: op.mnemonic }, signer = await signerFromEnv(env), pqc = await pqcKeypairFromEnv(rdk, op.address, env);
const tx = await rdk.connectTx(signer, { gasPrice: "0.15uqor", pqcKeypair: pqc.keypair, includePqcPublicKey: pqc.includePqcPublicKey });
const res = await tx.broadcast([{ typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: { fromAddress: op.address, toAddress: to, amount: [{ denom: "uqor", amount: String(Math.round(Number(qor) * 1e6)) }] } }], { fee: "auto", memo: "turnstile: fund EVM deployer" });
if (res.code !== 0) throw new Error(`send failed: code ${res.code}`);
console.log(`sent ${qor} QOR to ${to}: ${res.transactionHash}`);
