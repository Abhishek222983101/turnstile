#!/usr/bin/env tsx
// turnstile pay <url> [--role buyer-a] [--max 0.1]   one paid call; prints the opened answer and the proof links
import { Buyer } from "./buyer.ts";
import { parseQor } from "@turnstile/x402-qorechain";
const [cmd, url, ...rest] = process.argv.slice(2);
const flag = (n: string) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : undefined; };
if (cmd !== "pay" || !url) { console.error("usage: turnstile pay <url> [--role buyer-a] [--max <QOR per call>]"); process.exit(2); }
const max = flag("max");
const b = new Buyer({ role: flag("role") ?? "buyer-a", policy: max ? { perCallMaxUqor: parseQor(max) } : undefined });
const r = await b.fetch(url);
console.log(JSON.stringify(r, null, 2));
if (r.paid) console.error(`\npaid ${r.paid.amountUqor} uqor · L1 tx https://dashboard.qorechain.io/explorer/tx/${r.paid.l1Tx} · ${r.ms.total} ms`);
