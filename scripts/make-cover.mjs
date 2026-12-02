// Renders the project cover (1920x1080) and the social card (1200x630): apps/web/public/cover.png, og.png.
//   node scripts/make-cover.mjs
// Design: bright, warm and inviting. One picture (a turnstile seen from above, a coin passing through), a very large name, one line, three honest numbers.
import puppeteer from "puppeteer-core";
const SITE = process.env.SITE ?? "https://turnstile-seven.vercel.app";
let batches = 118;
try { const st = await (await fetch(`${SITE}/api/v1/status`)).json(); batches = st.totals.batches; } catch { /* keep the fallback */ }

// rotor: three bars at 120 degrees, a blue sleeve near the hub, ink bars, round ends
const arm = (deg) => `<g transform="rotate(${deg} 1400 540)">
  <line x1="1400" y1="540" x2="1400" y2="225" stroke="#0b0b0f" stroke-width="40" stroke-linecap="round"/>
  <line x1="1400" y1="494" x2="1400" y2="400" stroke="#1d3cff" stroke-width="40" stroke-linecap="butt"/>
  <circle cx="1400" cy="225" r="30" fill="#fbfaf6" stroke="#0b0b0f" stroke-width="12"/></g>`;
const coin = (x, y, r, o, label) => `<g opacity="${o}"><circle cx="${x}" cy="${y}" r="${r}" fill="#f6b73c"/><circle cx="${x}" cy="${y}" r="${r * 0.82}" fill="none" stroke="#c98a14" stroke-width="${r * 0.07}"/>${label ? `<text x="${x}" y="${y + r * 0.1}" text-anchor="middle" font-family="IBM Plex Mono" font-weight="600" font-size="${r * 0.62}" fill="#0b0b0f">${label}</text><text x="${x}" y="${y + r * 0.56}" text-anchor="middle" font-family="IBM Plex Mono" font-weight="500" font-size="${r * 0.27}" fill="#7a5410">QOR</text>` : ""}</g>`;
const art = `<svg viewBox="0 0 1920 1080" width="1920" height="1080" style="position:absolute;inset:0"><g transform="translate(56 0)">
  <circle cx="1400" cy="540" r="420" fill="#e8eeff"/>
  <circle cx="1790" cy="900" r="170" fill="#dff3e7"/>
  <circle cx="1730" cy="230" r="150" fill="#fff0d2"/>
  <circle cx="1400" cy="540" r="352" fill="none" stroke="#0b0b0f" stroke-opacity=".28" stroke-width="4" stroke-dasharray="2 16" stroke-linecap="round"/>
  ${arm(0)}${arm(120)}${arm(240)}
  <circle cx="1400" cy="540" r="66" fill="#0b0b0f"/><circle cx="1400" cy="540" r="26" fill="#fbfaf6"/><circle cx="1400" cy="540" r="10" fill="#1d3cff"/>
  ${coin(1648, 372, 24, 0.2)}${coin(1688, 304, 32, 0.38)}${coin(1738, 226, 44, 0.65)}
  ${coin(1612, 448, 84, 1, "0.12")}
  <g transform="translate(1000 262)"><rect width="352" height="76" rx="38" fill="#fff" stroke="#0b0b0f" stroke-opacity=".12"/><circle cx="40" cy="38" r="16" fill="#0f7b4b"/><path d="M32 38 l6 6 l11 -12" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><text x="72" y="47" font-family="IBM Plex Mono" font-weight="500" font-size="25" fill="#0b0b0f">ML-DSA-44 signed</text></g>
  <g transform="translate(1004 806)"><rect width="378" height="76" rx="38" fill="#fff" stroke="#0b0b0f" stroke-opacity=".12"/><circle cx="40" cy="38" r="16" fill="#1d3cff"/><rect x="32" y="37" width="16" height="12" rx="3" fill="#fff"/><path d="M35 37 v-4 a5 5 0 0 1 10 0 v4" fill="none" stroke="#fff" stroke-width="3.5"/><text x="72" y="47" font-family="IBM Plex Mono" font-weight="500" font-size="25" fill="#0b0b0f">ML-KEM-1024 sealed</text></g>
</g></svg>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Instrument+Serif&family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>*{box-sizing:border-box;margin:0}html,body{background:#fbfaf6}body{width:1920px;height:1080px;position:relative;overflow:hidden;font-family:Inter,sans-serif;color:#0b0b0f}
.wash{position:absolute;inset:0;background:radial-gradient(1100px 700px at 8% 4%,#fff6e4 0%,rgba(255,246,228,0) 70%),radial-gradient(900px 700px at 100% 100%,#eaf0ff 0%,rgba(234,240,255,0) 70%)}
.live{position:absolute;left:112px;top:92px;display:flex;gap:14px;align-items:center;font:500 27px 'IBM Plex Mono';color:#4c4d55}.dot{width:15px;height:15px;border-radius:50%;background:#0f7b4b;box-shadow:0 0 0 7px rgba(15,123,75,.16)}
h1{position:absolute;left:104px;top:196px;font:400 292px/0.9 'Instrument Serif';letter-spacing:-0.025em}
.sub{position:absolute;left:112px;top:566px;font:500 54px/1.2 Inter;letter-spacing:-0.015em;color:#1b1c22;max-width:900px}
.facts{position:absolute;left:112px;bottom:92px;display:flex;gap:46px}.f b{display:block;font:400 76px/1 'Instrument Serif'}.f span{font:500 25px Inter;color:#55565e}
.rule{width:2px;background:rgba(11,11,15,.14)}
.url{position:absolute;right:112px;bottom:92px;font:500 27px 'IBM Plex Mono';color:#2a2b31}</style></head><body>
<div class="wash"></div>${art}
<div class="live"><span class="dot"></span>Live on QoreChain testnet</div>
<h1>Turnstile</h1>
<div class="sub">Pay-per-call APIs for AI agents,<br>settled by a post-quantum rollup.</div>
<div class="facts"><div class="f"><b>${batches}</b><span>batches anchored</span></div><div class="rule"></div><div class="f"><b>31</b><span>claims, each with a transaction</span></div><div class="rule"></div><div class="f"><b>1 of 3</b><span>fraud drills won</span></div></div>
<div class="url">turnstile-seven.vercel.app</div></body></html>`;

const b = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome-stable", args: ["--no-sandbox"] });
for (const [name, w, h] of [["cover", 1920, 1080], ["og", 1200, 630]]) {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h });
  await p.setContent(w === 1920 ? html : html.replace("<body>", `<body style="transform:scale(${h / 1080});transform-origin:0 0;margin-left:${(w - 1920 * (h / 1080)) / 2}px">`), { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 800));
  await p.screenshot({ path: `apps/web/public/${name}.png` }); await p.close(); console.log(`${name}.png ${w}x${h}`);
}
await b.close();
