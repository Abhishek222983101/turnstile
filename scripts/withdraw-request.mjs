// P2.2 — post a signed L2 withdraw tx (kind 2) for a role's own rollup account: its balance leaves the rollup to the role's
// qor1 address once the batch holding it is final. The L1 post is paid by the role itself (or POSTER_ROLE).
// Only seller-rating, seller-pqready, buyer-a, buyer-b are allowed, and only for what the account really holds.
//   node scripts/withdraw-request.mjs <role> <amountQOR>
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { qledgerKeypairFromSeed, signQledgerTx, encodeQledgerTx, executeQledger, fetchQledgerEntries } from "@qorechain/rdk";
import { RollupReplayer } from "../packages/core/src/ledger-replay.ts";
import { chainReader, connectTx, txOutcome, thrownOutcome } from "../packages/core/src/ops/index.ts";

const ALLOWED = ["seller-rating", "seller-pqready", "buyer-a", "buyer-b"];
const [role, amountQor] = [process.argv[2], process.argv[3]];
if (!ALLOWED.includes(role) || !(Number(amountQor) > 0)) { console.error(`usage: withdraw-request.mjs <${ALLOWED.join("|")}> <amountQOR>`); process.exit(2); }
const CHAIN = "qorechain-diana", ID = process.env.ROLLUP_ID ?? "turnstile-1";
const DIR = process.env.TURNSTILE_KEYS_DIR ?? path.join(os.homedir(), ".config", "turnstile");
const key = (r) => JSON.parse(readFileSync(path.join(DIR, `${r}.json`), "utf8"));
const amount = BigInt(Math.round(Number(amountQor) * 1e6));
const { rdk, rest } = chainReader();
const env = { chainId: CHAIN, rollupId: ID };
// effective state = every batch, then every inbox entry no batch has consumed yet (that is what the next batch commits to)
const rp = new RollupReplayer(rest, env);
await rp.sync(await rest.listBatches(ID));
const inbox = await rest.getInbox(ID);
const ledger = rp.ledger.clone();
if (Number(inbox.headSequence) > Number(inbox.consumedSequence)) {
  const tail = await fetchQledgerEntries(rest, { ...env, from: BigInt(inbox.consumedSequence), to: BigInt(inbox.headSequence), accFrom: inbox.consumedAcc });
  executeQledger(env, ledger, tail);
}
const k = key(role);
const l2 = qledgerKeypairFromSeed(k.l2Seed);
const acct = ledger.get(l2.accountId);
console.log(`${role}: effective L2 balance ${acct.balance} uqor, next nonce ${acct.nonce}`);
if (acct.balance < amount) { console.error(`refused locally: wants ${amount}, holds ${acct.balance}`); process.exit(1); }
const data = encodeQledgerTx(signQledgerTx({ chainId: CHAIN, rollupId: ID, ...l2, nonce: Number(acct.nonce), recipient: k.address, amount }));
const poster = await connectTx(rdk, key(process.env.POSTER_ROLE ?? role).mnemonic);
let out;
try { out = txOutcome(await poster.postRollupData({ rollupId: ID, data }, { fee: "auto" })); } catch (e) { out = thrownOutcome(e); }
console.log(out.ok ? `posted withdraw ${amount} uqor -> ${k.address}  tx ${out.tx} height ${out.height}` : `FAILED ${out.error}`);
process.exit(out.ok ? 0 : 1);
