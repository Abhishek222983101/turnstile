// Deposits QOR from the operator into the buyers' rollup accounts so the automated traffic can keep running (testnet).
//   node scripts/topup-buyers.mjs [qorEach=15]
import { readFileSync } from "node:fs"; import os from "node:os"; import path from "node:path";
import { createRdkClient, signerFromEnv, pqcKeypairFromEnv, qledgerKeypairFromSeed } from "@qorechain/rdk";
const each = Math.round(Number(process.argv[2] ?? 15) * 1e6), dir = path.join(os.homedir(), ".config", "turnstile");
const rdk = createRdkClient({ network: "testnet" }); const key = (r) => JSON.parse(readFileSync(path.join(dir, `${r}.json`), "utf8"));
const op = key("operator"), env = { QORE_MNEMONIC: op.mnemonic }, signer = await signerFromEnv(env), pqc = await pqcKeypairFromEnv(rdk, op.address, env);
const tx = await rdk.connectTx(signer, { gasPrice: "0.15uqor", pqcKeypair: pqc.keypair, includePqcPublicKey: pqc.includePqcPublicKey });
for (const r of ["buyer-a", "buyer-b"]) { const res = await tx.depositToRollup({ rollupId: "turnstile-1", account: qledgerKeypairFromSeed(key(r).l2Seed).accountId, amount: each }, { fee: "auto" }); console.log(r, res.code === 0 ? "deposited " + each / 1e6 + " QOR " + res.transactionHash : "FAILED " + res.code); }
