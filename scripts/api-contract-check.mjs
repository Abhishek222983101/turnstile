// Calls every public read route and checks the shape each one promises (docs/03-SYSTEM/API.md). Exits non-zero on any mismatch.
//   node scripts/api-contract-check.mjs [baseUrl]
const base = process.argv[2] ?? "https://turnstile-seven.vercel.app";
const is = (t) => (v) => typeof v === t, arr = Array.isArray;
const routes = [
  ["/api/v1/status", { ok: is("boolean"), chain: (v) => v?.chainId === "qorechain-diana" && v.height > 0, services: is("object"), totals: (v) => typeof v?.calls === "number" && typeof v?.batches === "number", asOf: is("string") }],
  ["/api/v1/rollup", { rollupId: (v) => v === "turnstile-1", status: is("string"), challengeWindowS: (v) => v === 3600, batches: (v) => v > 0, totals: is("object") }],
  ["/api/v1/batches", { items: (v) => arr(v) && v.length > 0 && v.every((b) => typeof b.index === "number" && /^[0-9a-f]{64}$/.test(b.stateRoot) && typeof b.entries === "number"), nextCursor: () => true }],
  ["/api/v1/batches/1", { index: (v) => v === 1, posts: arr, withdrawals: arr, watch: arr, anchored: is("boolean") }],
  ["/api/v1/payments?account=65ec84567fa389ca01b1ec0c2115fa0e30bf6ca5e580c7a2e3462cf304fce7b1", { items: (v) => arr(v) && v.every((p) => /^[0-9a-f]{64}$/.test(p.paymentId) && p.scheme === "exact") }],
  ["/api/v1/receipts", { items: (v) => arr(v) && v.length > 0 && v.every((r) => typeof r.receiptId === "string") }],
  ["/api/v1/sellers", null, (j) => arr(j) && j.length === 3 && j.every((s) => /^qor1/.test(s.address) && arr(s.resources) && s.resources.length > 0)],
  ["/api/v1/watchtower", { items: (v) => arr(v) && v.every((e) => typeof e.kind === "string") }],
  ["/api/v1/proof", null, (j) => arr(j) && j.length >= 14 && j.every((e) => e.id && e.what && e.at)],
];
let bad = 0;
{ // the site's displayed single-payment price must equal the live sellers' catalogue
  const sellers = process.env.SELLERS_URL ?? "https://sellers-production-9b830a21.up.railway.app";
  const cat = await (await fetch(sellers + "/v1/catalogue")).json(); const site = Number((await import("node:fs")).readFileSync("apps/web/src/lib/price.ts", "utf8").match(/EXACT_PRICE_UQOR = ([0-9_]+)/)[1].replaceAll("_", ""));
  const ok = cat.sellers.every((x) => Number(x.priceUqor) === site); console.log(`${ok ? "PASS" : "FAIL"}  displayed price ${site} uqor equals every seller's catalogue price`); if (!ok) bad++;
}
for (const [path, shape, whole] of routes) {
  const r = await fetch(base + path); const j = await r.json().catch(() => null);
  let why = r.status !== 200 ? `HTTP ${r.status}` : "";
  if (!why && shape) for (const [k, f] of Object.entries(shape)) if (!f(j?.[k])) { why = `field "${k}" has the wrong shape`; break; }
  if (!why && whole && !whole(j)) why = "wrong overall shape";
  console.log(`${why ? "FAIL" : "PASS"}  ${path.slice(0, 70).padEnd(72)} ${why}`); if (why) bad++;
}
for (const [path, want] of [["/api/v1/nope", "not_found"], ["/api/v1/batches/99999", "batch_not_found"], ["/api/v1/payments?account=zz", "bad_account"]]) {
  const r = await fetch(base + path); const j = await r.json(); const ok = [400, 404].includes(r.status) && j.error?.code === want; console.log(`${ok ? "PASS" : "FAIL"}  ${path.padEnd(72)} error.code=${j.error?.code}`); if (!ok) bad++;
}
const rl = await fetch(base + "/api/v1/status", { method: "OPTIONS" }); const cors = rl.headers.get("access-control-allow-origin") === "*"; console.log(`${cors ? "PASS" : "FAIL"}  CORS open on /api/v1`); if (!cors) bad++;
console.log(bad ? `${bad} failed` : "all contract checks passed"); process.exit(bad ? 1 : 0);
