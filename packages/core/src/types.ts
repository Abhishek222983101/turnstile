// Shared wire contracts. Mirrors docs/03-SYSTEM/CONTRACTS.md (shape) and TRD §10 (meaning).
import { z } from "zod";
import { createHash } from "node:crypto";
import { isCanonicalQorAddress } from "@qorechain/rdk";

export const Uqor = z.string().regex(/^[0-9]{1,20}$/, "uqor decimal string");
export const Hex32 = z.string().regex(/^[0-9a-f]{64}$/, "32-byte lower-case hex");
export const B64 = z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/, "base64");
export const QorAddress = z.string().refine(isCanonicalQorAddress, "canonical qor1 address");
export const UnixS = z.number().int().nonnegative();
export const Network = z.literal("cosmos:qorechain-diana");
export const ChainId = z.literal("qorechain-diana");
export const RollupId = z.string().min(1); // deployment value from ROLLUP_ID (turnstile-1)
export const SchemeWire = z.enum(["exact", "batch-settlement"]);
export const SchemeDb = z.enum(["exact", "batch_settlement"]);
export const schemeToDb = (s: z.infer<typeof SchemeWire>) => (s === "exact" ? "exact" : "batch_settlement") as "exact" | "batch_settlement";

export const SessionTerms = z.object({ creditLimit: Uqor, redeemEvery: Uqor, sessionTtl: z.number().int().positive() });

export const QuoteExtra = z.object({
  rollupId: RollupId,
  chainId: ChainId,
  quoteId: z.string().uuid(),
  requestHash: Hex32,
  payer: Hex32.optional(),
  nonce: z.string().regex(/^[0-9]+$/).optional(),
  facilitator: z.string().url(),
  facilitatorFee: Uqor,
  sealTo: z.literal("registry"),
  seller: QorAddress,
  quoteSig: B64,
  expiresAt: UnixS,
  session: SessionTerms.optional(),
});
export type QuoteExtra = z.infer<typeof QuoteExtra>;

/** Exactly the fields QoreSign signs (TRD §10.3). */
export const QuoteSigned = z.object({
  quoteId: z.string(), requestHash: Hex32, scheme: SchemeWire, network: Network,
  amount: Uqor, asset: z.literal("uqor"), payTo: Hex32, maxTimeoutSeconds: z.number().int(),
  expiresAt: UnixS, rollupId: RollupId,
});
export type QuoteSigned = z.infer<typeof QuoteSigned>;

/** Keys sorted recursively, no whitespace. */
export const canonicalJson = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

export const LinkText = (chainId: string, rollupId: string, accountIdHex: string) =>
  `turnstile/link/v1\n${chainId}\n${rollupId}\n${accountIdHex}`; // D-19

export const ExactPayload = z.object({
  tx: B64,
  payer: Hex32,
  nonce: z.string().regex(/^[0-9]+$/),
  buyer: QorAddress,
  link: B64.optional(),
});
export type ExactPayload = z.infer<typeof ExactPayload>;

export const InvalidReason = z.enum([
  "unsupported_scheme", "unsupported_network", "quote_mismatch", "quote_expired", "quote_used",
  "invalid_payload", "invalid_signature", "payer_mismatch", "recipient_mismatch", "amount_mismatch",
  "nonce_mismatch", "insufficient_funds", "duplicate_payment", "payer_blocked",
  "buyer_unlinked", "buyer_no_kem_key",
  "voucher_not_cumulative", "credit_exceeded", "session_closed", "equivocation",
  // facilitator-side operational reasons (settle only)
  "post_failed", "not_executed", "payment_expired", "unauthorized", "queue_full",
]);
export type InvalidReason = z.infer<typeof InvalidReason>;

export const PaymentResponseExtra = z.object({
  paymentId: Hex32, quoteId: z.string().uuid(), answerHash: Hex32,
  inboxSeq: z.string().optional(), batchIndex: z.number().int().optional(),
  responseSig: B64,
});
export const SealedBody = z.object({
  envelope: z.string().startsWith("qoreseal:"),
  answerHash: Hex32,
  mimeType: z.string(),
});
export const SEAL_PURPOSE_ANSWER = "turnstile/answer/v1";
export const SEAL_PURPOSE_USAGE = "turnstile/usage/v1";

export const sha256 = (...parts: Uint8Array[]): Uint8Array => {
  const h = createHash("sha256"); for (const p of parts) h.update(p); return new Uint8Array(h.digest());
};
export const sha256Hex = (...parts: Uint8Array[]): string => Buffer.from(sha256(...parts)).toString("hex");
export const hexToBytes = (h: string) => new Uint8Array(Buffer.from(h, "hex"));
export const bytesToHexStr = (b: Uint8Array) => Buffer.from(b).toString("hex");
export const utf8 = (s: string) => new TextEncoder().encode(s);
export const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64");
export const unb64 = (s: string) => new Uint8Array(Buffer.from(s, "base64"));

export const paymentIdOf = (txBytes: Uint8Array) => sha256Hex(txBytes);
/** AAD binding a sealed answer to quote, request and payment (TRD §10.4). */
export const answerAad = (quoteId: string, requestHash: string, paymentId: string) =>
  sha256(utf8(quoteId), hexToBytes(requestHash), hexToBytes(paymentId));
/** sha256(method ‖ path ‖ query ‖ sha256(body)); fields joined by NUL so no two requests collide. */
export const requestHashOf = (method: string, path: string, query: string, body: Uint8Array = new Uint8Array()) =>
  sha256Hex(utf8([method.toUpperCase(), path, query].join("\0")), sha256(body));

// ── log lines (every service) ──
export interface LogLine { svc: string; event: string; tx?: string; ms?: number; [k: string]: unknown }
