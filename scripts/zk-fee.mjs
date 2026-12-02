// Zero-knowledge fee audit on REAL data: takes the last 16 payments a seller earned (from our database), proves in zero knowledge that the fee
// is exactly feeBps of their total, and writes docs/evidence/zk-fee-proof.json (proof + public signals + Solidity calldata). Amounts are NOT written.
//   node scripts/zk-fee.mjs [slug=rating] [bps=2500]
import { writeFileSync } from "node:fs";
import { proveFee, verifyFee, closeZk } from "../packages/zk/src/index.mjs";
import { db, sql } from "../packages/db/src/index.ts";
const slug = process.argv[2] ?? "rating", bps = Number(process.argv[3] ?? 2500);
const rows = (await db().execute(sql`select p.amount_uqor::text a from payments p join sellers s on s.pay_to = p.pay_to where s.slug = ${slug} and p.status in ('posted','batched','final') order by p.created_at desc limit 16`)).rows;
const amounts = rows.map((r) => BigInt(r.a));
const t0 = Date.now(), r = await proveFee({ amounts, bps }), proveMs = Date.now() - t0;
const ok = await verifyFee(r.proof, r.publicSignals);
writeFileSync("docs/evidence/zk-fee-proof.json", JSON.stringify({ seller: slug, payments: amounts.length, circuit: "packages/zk/circuits/fee_audit.circom (3,753 constraints, Groth16 BN254)", publicSignals: { commitment: r.publicSignals[0], feeBps: r.publicSignals[1], fee: r.publicSignals[2] }, proveMs, verifiedOffChain: ok, calldata: r.calldata, at: new Date().toISOString() }, null, 2));
console.log({ seller: slug, payments: amounts.length, feeBps: bps, feeUqor: r.fee, proveMs, verifiedOffChain: ok, commitment: r.publicSignals[0] });
await closeZk(); process.exit(0);
