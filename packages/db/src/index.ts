// Neon over WebSocket (neon-serverless Pool). The HTTP driver (neon-http) resolves api.<pooler-host>, whose TLS cert does not
// match the pooled hostname of this project; the WebSocket path connects to the host itself, works from Railway, Vercel and laptops.
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema.ts";
export * from "./schema.ts";
export { feeSummary, DEFAULT_FEE_BPS, type FeeRow } from "./fees.ts";

neonConfig.webSocketConstructor = ws as never;
const pools = new Map<string, Pool>();
export function db(url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL missing");
  let pool = pools.get(url);
  if (!pool) { pool = new Pool({ connectionString: url, max: 4 }); pool.on("error", () => { /* idle client dropped; the next query reconnects */ }); pools.set(url, pool); }
  return drizzle(pool, { schema });
}
export { sql, eq, and, or, gt, gte, lt, lte, desc, asc, inArray, isNull } from "drizzle-orm";
