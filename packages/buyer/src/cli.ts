#!/usr/bin/env tsx
// turnstile pay <url> [--role buyer-a] [--max <QOR per call>]      one paid call: prints the opened answer and the proof link
// turnstile mcp-call <mcp-url> <tool> key=value … [--role buyer-a]  one paid tool call against a HOSTED MCP server that charges per call
// turnstile seal-seed [--role buyer-a]                            prints the 32-byte SEAL SEED (hex): it opens sealed answers and exit files but cannot sign or spend; paste it on /app/exit to unlock a sealed exit file in the browser
// turnstile login [--role seller-rating] [--site https://…]        Sign In With QoreChain: signs a SIWQ message with the role's keys, prints the dashboard link
// turnstile siwq-sign [--role seller-rating] < message.txt         signs a SIWQ message from stdin and prints the signature JSON (to paste on /app/seller)
import { signSiwq } from "@qorechain/qoresign";
import { loadRoleKey, messageSigner } from "@turnstile/core";
import { Buyer } from "./buyer.ts";
import { payMcp } from "./mcp.ts";
import { sealSeedFromMnemonic } from "@qorechain/qoreseal";
import { parseQor } from "@turnstile/x402-qorechain";

const [cmd, ...args] = process.argv.slice(2);
const flag = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const role = flag("role") ?? "buyer-a";

if (cmd === "pay") {
  const url = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--role" && args[args.indexOf(a) - 1] !== "--max");
  if (!url) { console.error("usage: turnstile pay <url> [--role buyer-a] [--max <QOR per call>]"); process.exit(2); }
  const max = flag("max");
  const r = await new Buyer({ role, policy: max ? { perCallMaxUqor: parseQor(max) } : undefined }).fetch(url);
  console.log(JSON.stringify(r, null, 2));
  if (r.paid) console.error(`\npaid ${r.paid.amountUqor} uqor · L1 tx https://dashboard.qorechain.io/explorer/tx/${r.paid.l1Tx} · ${r.ms.total} ms`);
} else if (cmd === "mcp-call") {
  const pos = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--role");
  const [endpoint, tool, ...kv] = pos;
  if (!endpoint || !tool) { console.error("usage: turnstile mcp-call <mcp-url> <tool> key=value … [--role buyer-a]"); process.exit(2); }
  const a = Object.fromEntries(kv.map((x) => [x.slice(0, x.indexOf("=")), x.slice(x.indexOf("=") + 1)]));
  const r = await payMcp(new Buyer({ role }), endpoint, tool, a);
  console.log(JSON.stringify(r, null, 2));
  if (r.paid) console.error(`\npaid ${r.paid.amountUqor} uqor over MCP · L1 tx https://dashboard.qorechain.io/explorer/tx/${r.paid.l1Tx} · ${r.ms.total} ms`);
} else if (cmd === "seal-seed") {
  console.log(Buffer.from(sealSeedFromMnemonic({ mnemonic: loadRoleKey(role).mnemonic })).toString("hex"));
  console.error("This seed opens sealed files addressed to you. It cannot sign transactions or move funds. Do not share it.");
} else if (cmd === "login") {
  const site = flag("site") ?? "https://turnstile-seven.vercel.app";
  const key = loadRoleKey(role), who = messageSigner(key);
  const n = (await (await fetch(`${site}/api/v1/siwq/nonce`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: key.address }) })).json()) as { message: string; error?: { message: string } };
  if (!n.message) { console.error("could not get a sign-in message:", n.error?.message); process.exit(1); }
  const signature = signSiwq({ message: n.message, classicalKey: who.classicalKey, pqKey: who.pqKey });
  const r = await fetch(`${site}/api/v1/siwq/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: key.address, message: n.message, signature }) });
  const j = (await r.json()) as { ok?: boolean; address?: string; possessionProven?: boolean; dashboard?: string; error?: { message: string } };
  if (!r.ok || !j.ok) { console.error("sign-in refused:", j.error?.message); process.exit(1); }
  console.log(`Signed in as ${j.address} (ML-DSA-87 key proven on chain: ${j.possessionProven}).\nOpen your dashboard (valid 1 hour):\n${j.dashboard}`);
} else if (cmd === "siwq-sign") {
  const message = (await new Response(process.stdin as unknown as ReadableStream).text()).replace(/\n$/, "");
  const who = messageSigner(loadRoleKey(role));
  console.log(JSON.stringify(signSiwq({ message, classicalKey: who.classicalKey, pqKey: who.pqKey })));
} else { console.error("commands: pay <url> | seal-seed | mcp-call <url> <tool> | login | siwq-sign"); process.exit(2); }
