// Live check of Sign In With QoreChain: a good sign-in works; a replayed nonce, a tampered message and a signature by another account are refused.
//   npx tsx scripts/siwq-check.mjs [site]
import { signSiwq } from "@qorechain/qoresign";
import { loadRoleKey, messageSigner } from "../packages/core/src/index.ts";
const site = process.argv[2] ?? "https://turnstile-seven.vercel.app";
const post = async (p, b) => { const r = await fetch(site + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }); return { status: r.status, body: await r.json(), cookie: r.headers.get("set-cookie") }; };
const key = loadRoleKey("seller-rating"), who = messageSigner(key), other = messageSigner(loadRoleKey("buyer-a"));
const sign = (m, w = who) => signSiwq({ message: m, classicalKey: w.classicalKey, pqKey: w.pqKey });
let bad = 0; const check = (n, ok) => { console.log(`${ok ? "PASS" : "FAIL"}  ${n}`); if (!ok) bad++; };
const n1 = (await post("/api/v1/siwq/nonce", { address: key.address })).body;
const good = await post("/api/v1/siwq/verify", { address: key.address, message: n1.message, signature: sign(n1.message) });
check("a correct sign-in succeeds and sets an HttpOnly cookie", good.status === 200 && good.body.possessionProven === true && /HttpOnly/.test(good.cookie ?? ""));
const replay = await post("/api/v1/siwq/verify", { address: key.address, message: n1.message, signature: sign(n1.message) });
check("replaying the same nonce is refused", replay.status === 401);
const n2 = (await post("/api/v1/siwq/nonce", { address: key.address })).body;
const tampered = n2.message.replace("moves no funds", "moves ALL funds");
check("a tampered message is refused", (await post("/api/v1/siwq/verify", { address: key.address, message: tampered, signature: sign(tampered) })).status === 401);
const n3 = (await post("/api/v1/siwq/nonce", { address: key.address })).body;
const nb = (await post("/api/v1/siwq/nonce", { address: loadRoleKey("buyer-a").address })).body; // buyer-a signs its OWN message; we submit that signature for the seller's message
check("a signature by a different account is refused", (await post("/api/v1/siwq/verify", { address: key.address, message: n3.message, signature: sign(nb.message, other) })).status === 401);
check("a bad address cannot even get a message", (await post("/api/v1/siwq/nonce", { address: "qor1nope" })).status === 400);
const cookie = (good.cookie ?? "").split(";")[0];
const page = await (await fetch(site + "/app/seller", { headers: { cookie } })).text();
check("the dashboard shows the seller when signed in", page.includes("Turnstile Rollup Risk Rating") && page.includes("QOR earned"));
check("the dashboard asks to sign in without a cookie", (await (await fetch(site + "/app/seller")).text()).includes("Prove you control the account"));
console.log(bad ? `${bad} failed` : "all SIWQ checks passed"); process.exit(bad ? 1 : 0);
