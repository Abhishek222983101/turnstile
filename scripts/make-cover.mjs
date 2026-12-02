// Renders the project cover (1920x1080) and the social card (1200x630) from the live numbers: apps/web/public/cover.png, og.png.
//   node scripts/make-cover.mjs
import puppeteer from "puppeteer-core";
const SITE = process.env.SITE ?? "https://turnstile-seven.vercel.app";
const st = await (await fetch(`${SITE}/api/v1/status`)).json(); const t = st.totals;
const html = (w, h) => `<!doctype html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Instrument+Serif&family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>*{box-sizing:border-box;margin:0}body{width:${w}px;height:${h}px;background:#fafafa;color:#09090b;font-family:Inter,sans-serif;position:relative;overflow:hidden}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(9,9,11,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(9,9,11,.06) 1px,transparent 1px);background-size:${w / 28}px ${w / 28}px;-webkit-mask-image:radial-gradient(ellipse at 20% 30%,#000,transparent 70%)}
.in{position:relative;padding:${h * 0.09}px ${w * 0.06}px;height:100%;display:flex;flex-direction:column;justify-content:space-between}
.eyebrow{font:500 ${h * 0.022}px 'IBM Plex Mono';color:#5f6068;display:flex;gap:12px;align-items:center}.dot{width:${h * 0.014}px;height:${h * 0.014}px;border-radius:50%;background:#0f7b4b}
h1{font:400 ${h * 0.135}px/0.96 'Instrument Serif';letter-spacing:-0.02em;max-width:${w * 0.82}px}h1 i{color:#1d3cff}
p{font-size:${h * 0.03}px;line-height:1.45;color:#5f6068;max-width:${w * 0.62}px;margin-top:${h * 0.03}px}
.row{display:flex;gap:${w * 0.012}px}.card{background:#fff;border:1px solid rgba(9,9,11,.13);padding:${h * 0.025}px ${w * 0.014}px;min-width:${w * 0.15}px}
.card b{display:block;font:400 ${h * 0.07}px 'Instrument Serif'}.card span{font-size:${h * 0.02}px;color:#5f6068}
.chips{display:flex;gap:10px;flex-wrap:wrap;margin-top:${h * 0.03}px}.chip{border:1px solid rgba(9,9,11,.13);background:#fff;padding:6px 14px;font:500 ${h * 0.019}px 'IBM Plex Mono'}
.url{font:500 ${h * 0.024}px 'IBM Plex Mono'}</style></head><body><div class="grid"></div><div class="in">
<div class="eyebrow"><span class="dot"></span>x402 v2 · QoreChain testnet · rollup turnstile-1</div>
<div><h1>Pay-per-call APIs for AI agents, settled by a <i>post-quantum</i> rollup.</h1><p>ML-DSA-44 payments, ML-KEM-1024 sealed answers, ML-DSA-87 anchored batches, an independent watchtower, and a Solidity verifier on QoreChain's EVM.</p>
<div class="chips"><span class="chip">402 + signed quote</span><span class="chip">session: 50 calls, 1 post</span><span class="chip">MCP paid tools</span><span class="chip">receipt verify + tamper</span></div></div>
<div style="display:flex;justify-content:space-between;align-items:flex-end"><div class="row"><div class="card"><b>${t.paidCalls}</b><span>paid calls</span></div><div class="card"><b>${t.batches}</b><span>anchored batches</span></div><div class="card"><b>${t.withdrawalsExecuted}</b><span>withdrawals</span></div></div><div class="url">${SITE.replace("https://", "")}</div></div></div></body></html>`;
const b = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome-stable", args: ["--no-sandbox"] });
for (const [name, w, h] of [["cover", 1920, 1080], ["og", 1200, 630]]) {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h }); await p.setContent(html(w, h), { waitUntil: "networkidle0" }); await new Promise((r) => setTimeout(r, 600));
  await p.screenshot({ path: `apps/web/public/${name}.png` }); await p.close(); console.log(`${name}.png ${w}x${h}`);
}
await b.close();
