// Creates ~/.config/turnstile/services.env (0600): FACILITATOR_TOKEN_SECRET + the three derived seller bearer tokens
// (HMAC-SHA256(secret, slug), same rule as services/facilitator/src/app.ts tokenFor). Idempotent; prints nothing secret.
import { existsSync, writeFileSync, readFileSync, chmodSync } from "node:fs";
import { randomBytes, createHmac } from "node:crypto";
import os from "node:os"; import path from "node:path";
const f = path.join(process.env.TURNSTILE_KEYS_DIR ?? path.join(os.homedir(), ".config", "turnstile"), "services.env");
if (!existsSync(f)) {
  const secret = randomBytes(32).toString("hex"), tok = (s) => createHmac("sha256", secret).update(s).digest("hex");
  writeFileSync(f, [`FACILITATOR_TOKEN_SECRET=${secret}`, `SELLER_RATING_FACILITATOR_TOKEN=${tok("rating")}`, `SELLER_PQREADY_FACILITATOR_TOKEN=${tok("pqready")}`, `SELLER_ORACLE_FACILITATOR_TOKEN=${tok("oracle")}`, ""].join("\n"), { mode: 0o600 });
}
chmodSync(f, 0o600);
console.log(`secrets file ready: ${f} (${readFileSync(f, "utf8").split("\n").filter(Boolean).length} entries)`);
