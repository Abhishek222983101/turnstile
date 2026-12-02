// P7.4 IBC exit: a small amount that left the rollup (a withdrawal paid to the buyer's L1 account) is sent over the testnet's ICS-20 channel to
// Osmosis testnet (osmo-test-5): QoreChain channel-1 <-> Osmosis channel-11870. The receiver is an osmo1 address we generated. Delivery is checked on Osmosis's own API.
//   npx tsx scripts/ibc-exit.mjs [role=buyer-a] [amountUqor=10000]
import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs"; import os from "node:os"; import path from "node:path";
import { Bip39, Random } from "@cosmjs/crypto";
import { DirectSecp256k1HdWallet } from "@cosmjs/proto-signing";
import { connectRoleTx, loadRoleKey } from "../packages/core/src/index.ts";
const [role = "buyer-a", amount = "10000"] = process.argv.slice(2);
const OSMO = "https://lcd.osmotest5.osmosis.zone", CHANNEL = "channel-1";
const f = path.join(os.homedir(), ".config", "turnstile", "osmo-receiver.json");
if (!existsSync(f)) { const mnemonic = Bip39.encode(Random.getBytes(32)).toString(); const w = await DirectSecp256k1HdWallet.fromMnemonic(mnemonic, { prefix: "osmo" }); const [a] = await w.getAccounts(); writeFileSync(f, JSON.stringify({ role: "osmo-receiver", chain: "osmo-test-5", address: a.address, mnemonic }, null, 2), { mode: 0o600 }); }
chmodSync(f, 0o600);
const receiver = JSON.parse(readFileSync(f, "utf8")).address;
const key = loadRoleKey(role), tx = await connectRoleTx(key);
const before = await (await fetch(`${OSMO}/cosmos/bank/v1beta1/balances/${receiver}`)).json();
console.log(`sender ${key.address} -> ${receiver} (${amount} uqor over ${CHANNEL})`);
const timeoutNs = BigInt(Date.now() + 15 * 60_000) * 1_000_000n;
const res = await tx.broadcast([{ typeUrl: "/ibc.applications.transfer.v1.MsgTransfer", value: { sourcePort: "transfer", sourceChannel: CHANNEL, token: { denom: "uqor", amount }, sender: key.address, receiver, timeoutHeight: { revisionNumber: 0n, revisionHeight: 0n }, timeoutTimestamp: timeoutNs, memo: "turnstile: exit from rollup turnstile-1" } }], { fee: "auto", memo: "turnstile ibc exit" });
if (res.code !== 0) { console.error("IBC transfer refused:", res.code, String(res.rawLog).slice(0, 300)); process.exit(1); }
console.log(`transfer sent on QoreChain: ${res.transactionHash} (block ${res.height})`);
let got; for (let i = 0; i < 40 && !got; i++) { await new Promise((r) => setTimeout(r, 6000)); const b = await (await fetch(`${OSMO}/cosmos/bank/v1beta1/balances/${receiver}`)).json(); if ((b.balances ?? []).length > (before.balances ?? []).length) got = b.balances; }
console.log(got ? `ARRIVED on Osmosis testnet: ${JSON.stringify(got)}` : "not delivered within 4 minutes (no relayer picked it up yet; the packet times out in 15 minutes)");
