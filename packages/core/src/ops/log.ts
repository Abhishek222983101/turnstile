// Structured logs: one pino JSON line per event, {svc, event, tx?, ms?, ...}. The web app renders these
// (and the matching Neon rows) as the live architecture view. Secrets are redacted by path and by value.
import pino from "pino";
import { redact as redactText } from "../env.ts";

export type Logger = pino.Logger;

export function makeLogger(svc: string, level = process.env.LOG_LEVEL ?? "info"): Logger {
  return pino({
    level,
    base: { svc },
    messageKey: "msg",
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: { level: (label) => ({ level: label }) },
    redact: { paths: ["mnemonic", "*.mnemonic", "seed", "*.seed", "secretKey", "*.secretKey", "l2Seed", "*.l2Seed"], censor: "<redacted>" },
  });
}

/** Error to a short, secret-free string (for logs and DB rows). */
export const errText = (e: unknown, max = 300): string => {
  const cause = e instanceof Error && (e as { cause?: { message?: string } }).cause?.message;
  const msg = (e instanceof Error ? e.message : String(e)).split("\nparams:")[0] ?? "";
  return redactText(cause ? `${msg} | ${cause}` : msg).slice(0, max);
};
