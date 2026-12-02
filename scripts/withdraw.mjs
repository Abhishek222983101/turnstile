// P2.2 — execute withdrawal <w> of final batch <b>: build + verify the exit file, pay it, then replay the same proof
// (the chain must refuse). Anyone may submit; default signer is the operator. Testnet only. Never prints secrets.
//   node scripts/withdraw.mjs <batchIndex> <withdrawalPosition> [--no-replay]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { RestClient, hexToBytes } from "@qorechain/rdk";
import { RollupReplayer } from "../packages/core/src/ledger-replay.ts";
import { chainReader, connectTx, txOutcome, thrownOutcome, buildExit, verifyExit, claimExit, ExitFile } from "../packages/core/src/ops/index.ts";

const [b, w] = [Number(process.argv[2]), Number(process.argv[3] ?? 0)];
if (!Number.isInteger(b)) { console.error("usage: withdraw.mjs <batchIndex> <withdrawalPosition> [--no-replay]"); process.exit(2); }
const CHAIN = "qorechain-diana", ID = process.env.ROLLUP_ID ?? "turnstile-1";
const DIR = process.env.TURNSTILE_KEYS_DIR ?? path.join(os.homedir(), ".config", "turnstile");
const { rdk, rest } = chainReader();
const rp = new RollupReplayer(rest, { chainId: CHAIN, rollupId: ID });
await rp.sync(await rest.listBatches(ID));
const ws = rp.withdrawals.get(b);
if (!ws?.[w]) { console.error(`batch ${b} has no withdrawal at position ${w}`); process.exit(1); }
const { exit } = await buildExit(rdk, { chainId: CHAIN, rollupId: ID, batchIndex: b, ws, i: w });
mkdirSync("receipts", { recursive: true });
const file = `receipts/exit-${b}-${exit.withdrawal.index}.json`;
writeFileSync(file, JSON.stringify(exit, null, 2) + "\n");
console.log(`exit file ${file}: ${exit.withdrawal.amount} uqor -> ${exit.withdrawal.recipient}`);
const mnemonic = JSON.parse(readFileSync(path.join(DIR, `${process.env.SIGNER_ROLE ?? "operator"}.json`), "utf8")).mnemonic;
const tx = await connectTx(rdk, mnemonic);
const before = BigInt(await rest.getBalance(exit.withdrawal.recipient));
const res = await claimExit(JSON.parse(readFileSync(file, "utf8")), { rdk, tx });
console.log(res.ok ? `PAID tx ${res.tx} height ${res.height}` : `NOT PAID (${res.stage}): ${res.error ?? JSON.stringify(res.verification.failedCheck)}`);
const after = BigInt(await rest.getBalance(exit.withdrawal.recipient));
console.log(`recipient balance ${before} -> ${after} uqor`);
if (!res.ok || process.argv.includes("--no-replay")) process.exit(res.ok ? 0 : 1);
// replay the same proof with an explicit gas limit so the refusal is a real on-chain tx (hash) rather than a simulation error
const e = ExitFile.parse(exit);
let again;
try {
  const r2 = await tx.executeWithdrawal({ rollupId: ID, batchIndex: b, withdrawalIndex: BigInt(e.withdrawal.index), recipient: e.withdrawal.recipient, denom: "uqor", amount: BigInt(e.withdrawal.amount), proof: e.proof.map((p) => hexToBytes(p)) }, { fee: 400000 });
  again = txOutcome(r2);
} catch (err) { again = thrownOutcome(err); }
console.log(again.ok ? "REPLAY PAID TWICE (must never happen)" : `REPLAY REFUSED: ${again.kind ?? "?"} - ${again.error} ${again.tx ? "tx " + again.tx : "(refused at simulation, no tx)"}`);
process.exit(again.ok ? 3 : 0);
