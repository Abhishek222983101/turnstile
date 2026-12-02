// The only place env vars are read. Names come from docs/03-SYSTEM/CANON.md.
// Secrets (mnemonics, seeds) are read here and never logged: `redact()` masks them in any error.
import { z } from "zod";

const base = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  QORE_REST: z.url().default("https://api-testnet.qore.host"),
  QORE_RPC: z.url().default("https://rpc-testnet.qore.host"),
  QORE_EVM: z.url().default("https://evm-testnet.qore.host"),
  QORE_CHAIN_ID: z.string().default("qorechain-diana"),
  ROLLUP_ID: z.string().default("turnstile-1"),
  DATABASE_URL: z.string().min(1).optional(),
  SENTRY_DSN: z.string().optional(),
  PORT: z.coerce.number().int().positive().default(8080),
});

export type BaseEnv = z.infer<typeof base>;

/** Parse env for a service; `required` lists extra secret names that must be present. */
export function loadEnv<const K extends string>(required: readonly K[] = [], src: NodeJS.ProcessEnv = process.env): BaseEnv & Record<K, string> {
  const parsed = base.parse(src);
  const missing = required.filter((k) => !src[k]);
  if (missing.length) throw new Error(`missing env: ${missing.join(", ")}`);
  const extra = Object.fromEntries(required.map((k) => [k, src[k] as string])) as Record<K, string>;
  return { ...parsed, ...extra };
}

const SECRET = /(MNEMONIC|SEED|TOKEN|DSN|DATABASE_URL|PRIVATE)/;
/** Mask every secret-looking env value inside a string (for logs and errors). */
export function redact(text: string, src: NodeJS.ProcessEnv = process.env): string {
  let out = text;
  for (const [k, v] of Object.entries(src)) if (v && v.length > 8 && SECRET.test(k)) out = out.split(v).join(`<${k}>`);
  return out;
}
