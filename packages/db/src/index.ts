import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema.ts";
export * from "./schema.ts";
export function db(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL missing");
  return drizzle(neon(url), { schema });
}
