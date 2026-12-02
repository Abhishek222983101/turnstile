// Opens a session, makes N paid calls with vouchers (no per-call chain round trip), closes it, and prints calls vs on-chain posts.
//   node scripts/session-demo.mjs <sellersBaseUrl> [calls=50] [slug=oracle] [role=buyer-b] [out=docs/evidence/session-demo.json]
import { writeFileSync } from "node:fs";
import { Buyer, BuyerSession } from "../packages/buyer/src/index.ts";
const [base, n = "50", slug = "oracle", role = "buyer-b", out = "docs/evidence/session-demo.json"] = process.argv.slice(2);
if (!base) { console.error("usage: session-demo.mjs <sellersBaseUrl> [calls] [slug] [role] [out]"); process.exit(2); }
const path = { rating: "/v1/rating/turnstile-1", pqready: "/v1/pqready/qor14hk7glhlegyyhl3lszwyp82jyuvl8a7aszy49p", oracle: "/v1/oracle/params" }[slug];
const buyer = new Buyer({ role });
const t0 = Date.now(), steps = [];
const s = await BuyerSession.open(buyer, base, slug, { creditUqor: 200_000n, onStep: (k, d) => { steps.push({ k, ...d }); console.log(k, JSON.stringify(d)); } });
const openMs = Date.now() - t0, times = [];
for (let i = 0; i < Number(n); i++) { const r = await s.fetch(path); times.push(r.ms.total); if (i % 10 === 9 || i === 0) console.log(`call ${i + 1}: ${r.ms.total} ms · cumulative ${r.session.cumulative} · epoch ${r.session.epoch}`); }
const closed = await s.closeAndSweep(); console.log("swept back:", JSON.stringify(closed.swept));
times.sort((a, b) => a - b);
const summary = { base, slug, role, calls: Number(n), sessionId: s.terms.sessionId, sessionAccount: s.terms.sessionAccount, priceUqor: s.terms.priceUqor, fundTx: s.fundTx, openMs, callP50ms: times[Math.floor(times.length / 2)], callP95ms: times[Math.floor(times.length * 0.95)], redeemedUqor: closed.session.redeemedUqor, closeRedeemTx: closed.redeemedTx, at: new Date().toISOString() };
writeFileSync(out, JSON.stringify({ summary, steps }, null, 2)); console.log(summary);
