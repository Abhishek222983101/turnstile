// Browser test of the sealed exit file: download the sealed file of a real withdrawal from the live API, unlock it ON THE PAGE with the recipient's
// seal seed (read from the local key file, never printed), verify it against the chain, and check a wrong seed is refused. Needs the recipient's key.
//   npx tsx e2e/exit-unlock.mjs [baseUrl] [batch=75] [index=42] [role=seller-pqready]
import puppeteer from "puppeteer-core";
import { sealSeedFromMnemonic } from "@qorechain/qoreseal";
import { loadRoleKey } from "../packages/core/src/index.ts";
const [base = "https://turnstile-seven.vercel.app", batch = "75", idx = "42", role = "seller-pqready"] = process.argv.slice(2);
let ok = true; const check = (n, c) => { console.log(`${c ? "PASS" : "FAIL"}  ${n}`); if (!c) ok = false; };
const sealed = await (await fetch(`${base}/api/v1/exits/${batch}/${idx}`)).text();
const seed = Buffer.from(sealSeedFromMnemonic({ mnemonic: loadRoleKey(role).mnemonic })).toString("hex");
const browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome-stable", args: ["--no-sandbox"] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 900 });
const text = () => page.evaluate(() => document.body.innerText);
const fill = async (sel, v) => { await page.$eval(sel, (e) => { e.value = ""; }); await page.focus(sel); await page.evaluate((s, val) => { const el = document.querySelector(s); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set; set.call(el, val); el.dispatchEvent(new Event("input", { bubbles: true })); }, sel, v); };
const click = (t) => page.evaluate((x) => [...document.querySelectorAll("button")].find((e) => e.textContent.trim().includes(x)).click(), t);
await page.goto(`${base}/app/exit`, { waitUntil: "networkidle2" });
await fill("textarea", sealed); await fill('input[type="password"]', "00".repeat(32)); await click("Unlock here");
await page.waitForFunction(() => /cannot open/.test(document.body.innerText), { timeout: 15000 });
check("a wrong seal seed is refused", (await text()).includes("cannot open"));
await fill('input[type="password"]', seed); await click("Unlock here");
await page.waitForFunction(() => /QOR/.test(document.body.innerText) || /cannot open|not sealed|alter/.test(document.body.innerText), { timeout: 15000 }); if (!(await text()).includes("QOR")) console.log("page says:", (await text()).split("\n").filter((l) => /cannot|seed|sealed|JSON/.test(l)).join(" | ").slice(0, 300));
check("the right seal seed opens the file in the browser", (await text()).includes("turnstile-1 #" + batch));
await click("Verify against the chain"); await page.waitForFunction(() => /Valid:|Not valid/.test(document.body.innerText), { timeout: 60000 });
check("the opened file verifies against the chain (8 of 8 checks)", (await text()).includes("Valid: 8 of 8 checks pass"));
await browser.close(); process.exit(ok ? 0 : 1);
