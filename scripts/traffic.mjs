// Real paid calls against a seller base URL: rotates the three APIs, two buyers in parallel (one call in flight per buyer, so nonces stay in order).
//   node scripts/traffic.mjs <sellersBaseUrl> [calls=20] [out=docs/evidence/traffic.json]
import { writeFileSync } from "node:fs";
import { Buyer } from "../packages/buyer/src/index.ts";

const [base, n = "20", out = "docs/evidence/traffic.json"] = process.argv.slice(2);
if (!base) { console.error("usage: traffic.mjs <sellersBaseUrl> [calls] [out]"); process.exit(2); }
const total = Number(n);
const routes = ["/v1/rating/turnstile-1", "/v1/pqready/qor14hk7glhlegyyhl3lszwyp82jyuvl8a7aszy49p", "/v1/oracle/params"];
const buyers = ["buyer-a", "buyer-b"].map((role) => new Buyer({ role }));
const results = [];
let next = 0;

async function worker(b) {
  while (next < total) {
    const i = next++;
    const url = base + routes[i % routes.length];
    try {
      const r = await b.fetch(url);
      results.push({ i, buyer: b.key.role, url, ok: true, ms: r.ms.total, payMs: r.ms.pay, amountUqor: r.paid?.amountUqor, l1Tx: r.paid?.l1Tx, inboxSeq: r.paid?.inboxSeq, paymentId: r.paid?.paymentId });
      console.log(`#${i} ${b.key.role} ${routes[i % routes.length].split("/")[2]} ${r.ms.total} ms ${r.paid?.l1Tx.slice(0, 12)}`);
    } catch (e) {
      results.push({ i, buyer: b.key.role, url, ok: false, error: String(e.message).slice(0, 200) });
      console.log(`#${i} FAIL ${String(e.message).slice(0, 120)}`);
    }
  }
}

const t0 = Date.now();
await Promise.all(buyers.map(worker));
const ok = results.filter((r) => r.ok);
const ms = ok.map((r) => r.ms).sort((a, b) => a - b);
const q = (p) => ms[Math.min(ms.length - 1, Math.floor(p * ms.length))];
const summary = { base, calls: total, ok: ok.length, failed: total - ok.length, wallSeconds: Math.round((Date.now() - t0) / 1000), p50ms: q(0.5), p95ms: q(0.95), at: new Date().toISOString() };
writeFileSync(out, JSON.stringify({ summary, results: results.sort((a, b) => a.i - b.i) }, null, 2));
console.log(summary);
process.exit(ok.length === total ? 0 : 1);
