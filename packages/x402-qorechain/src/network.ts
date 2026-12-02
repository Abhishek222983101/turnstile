// Network constants and wire helpers for the x402 QoreChain binding (TRD §10.1).
import { encodePaymentRequiredHeader, decodePaymentRequiredHeader, encodePaymentSignatureHeader, decodePaymentSignatureHeader,
  encodePaymentResponseHeader, decodePaymentResponseHeader } from "@x402/core/http";
import { qledgerAccountId } from "@qorechain/rdk";
import { CHAIN_ID, X402_NETWORK, ASSET } from "@turnstile/core";

export { CHAIN_ID, X402_NETWORK, ASSET };
export const X402_VERSION = 2 as const;
export const CAIP_FAMILY = "cosmos:*" as const;
export const HEADER_REQUIRED = "PAYMENT-REQUIRED";
export const HEADER_SIGNATURE = "PAYMENT-SIGNATURE";
export const HEADER_RESPONSE = "PAYMENT-RESPONSE";
/** Facilitator rule (TRD §10.7): never post after expiresAt + this many seconds. */
export const POST_GRACE_S = 30;
export const DEFAULT_MAX_TIMEOUT_S = 60;

export { encodePaymentRequiredHeader, decodePaymentRequiredHeader, encodePaymentSignatureHeader, decodePaymentSignatureHeader,
  encodePaymentResponseHeader, decodePaymentResponseHeader };

/** The 64-hex account id a public key controls on the rollup. */
export const accountIdHex = (publicKey: Uint8Array) => Buffer.from(qledgerAccountId(publicKey)).toString("hex");
export const QOR = 1_000_000n;
export const formatQor = (uqor: bigint | string) => {
  const v = BigInt(uqor); const w = v / QOR, f = (v % QOR).toString().padStart(6, "0").replace(/0+$/, "");
  return f ? `${w}.${f}` : `${w}`;
};
/** "0.05" QOR → 50000n uqor. Accepts plain decimals only. */
export function parseQor(q: string): bigint {
  const m = /^(\d+)(?:\.(\d{1,6}))?$/.exec(q.trim());
  if (!m) throw new Error(`bad QOR amount: ${q}`);
  return BigInt(m[1]!) * QOR + BigInt((m[2] ?? "").padEnd(6, "0"));
}
