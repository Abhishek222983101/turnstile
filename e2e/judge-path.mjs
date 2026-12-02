// The 60-second judge path, run in a real browser against a live URL: pay for one call, follow the payment, verify a receipt, tamper it.
//   node e2e/judge-path.mjs [baseUrl]          (CHROME_PATH overrides /usr/bin/google-chrome-stable)
import puppeteer from "puppeteer-core";
const base = process.argv[2] ?? "https://turnstile-seven.vercel.app";
const t0 = Date.now(), log = (m) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} s  ${m}`);
const browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome-stable", args: ["--no-sandbox"] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 900 });
const click = async (text) => { await page.waitForFunction((t) => [...document.querySelectorAll("button,a")].some((e) => e.textContent.trim().startsWith(t)), { timeout: 90000 }, text);
  await page.evaluate((t) => [...document.querySelectorAll("button,a")].find((e) => e.textContent.trim().startsWith(t)).click(), text); };
const text = () => page.evaluate(() => document.body.innerText);
let ok = true; const check = (name, cond) => { log(`${cond ? "PASS" : "FAIL"}  ${name}`); if (!cond) ok = false; };

await page.goto(base + "/", { waitUntil: "networkidle2" }); check("landing loads with the headline", (await text()).includes("Pay-per-call APIs for AI agents"));
await page.goto(base + "/app/playground", { waitUntil: "networkidle2" });
await click("Pay 0."); log("pressed Pay");
await page.waitForFunction(() => document.body.innerText.includes("Paid and opened"), { timeout: 90000 });
const t1 = await text(); check("payment completed and the answer opened", t1.includes("Paid and opened") && t1.includes("explorer") === false);
check("the inbox transaction link is shown", await page.evaluate(() => [...document.querySelectorAll("a")].some((a) => a.href.includes("dashboard.qorechain.io/explorer/tx/"))));
await click("Follow this payment"); await page.waitForFunction(() => location.pathname === "/app/ledger", { timeout: 30000 });
check("ledger page shows the batch table", (await text()).includes("Challenge window"));
await page.goto(base + "/app/ledger#verify", { waitUntil: "networkidle2" });
await click("Verify on chain"); await page.waitForFunction(() => document.body.innerText.includes("VALID"), { timeout: 60000 });
check("receipt verifies VALID", (await text()).includes("VALID") && !(await text()).includes("NOT VALID"));
await click("Verify in Solidity"); await page.waitForFunction(() => document.querySelector('[data-testid="evm-result"]')?.innerText.includes("VALID in Solidity"), { timeout: 60000 });
check("Solidity contract verifies the receipt (VALID in Solidity)", (await text()).includes("VALID in Solidity") && !(await text()).includes("NOT VALID in Solidity"));
await page.evaluate(() => document.querySelector('input[type="checkbox"]').click());
await click("Verify on chain"); await page.waitForFunction(() => document.body.innerText.includes("NOT VALID"), { timeout: 60000 });
check("tampered receipt is NOT VALID and a check is marked failed", (await text()).includes("NOT VALID") && (await text()).includes("✗"));
await click("Verify in Solidity"); await page.waitForFunction(() => document.querySelector('[data-testid="evm-result"]')?.innerText.includes("NOT VALID in Solidity"), { timeout: 60000 });
check("tampered receipt is NOT VALID in Solidity too", true);
const total = (Date.now() - t0) / 1000; log(`total ${total.toFixed(1)} s (budget 60 s)`); check("judge path within 60 s", total <= 60);
await page.screenshot({ path: "docs/screens/p6/judge-path-final.png", fullPage: false });
await browser.close(); process.exit(ok ? 0 : 1);
