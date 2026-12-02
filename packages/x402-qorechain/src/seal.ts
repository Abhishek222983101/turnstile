// Sealed answers and usage records (TRD §10.8). The recipient key comes ONLY from the chain's KEM registry,
// never from a request header (TH-15). aad binds each envelope to quote, request and payment.
import { seal, open, envelopeToText, envelopeFromText, deriveSealKeys, type SealKeyPair } from "@qorechain/qoreseal";
import { fetchMlkemPublicKey } from "@qorechain/qoreseal/network";
import { SEAL_PURPOSE_ANSWER, SEAL_PURPOSE_USAGE, answerAad, sha256Hex, utf8 } from "@turnstile/core";

const cache = new Map<string, { key: Uint8Array; at: number }>();
/** ML-KEM-1024 key of `address` from the chain registry (cached 5 min). Throws KEM_KEY_NOT_REGISTERED if none. */
export async function registryKemKey(rest: string, address: string, ttlMs = 300_000): Promise<Uint8Array> {
  const hit = cache.get(address);
  if (hit && Date.now() - hit.at < ttlMs) return hit.key;
  const key = await fetchMlkemPublicKey({ rest, address });
  cache.set(address, { key, at: Date.now() });
  return key;
}
export const hasRegistryKemKey = (rest: string) => async (address: string) => {
  try { await registryKemKey(rest, address); return true; } catch { return false; }
};

export interface SealAnswerArgs { chainId: string; mlkemPublicKey: Uint8Array; plaintext: Uint8Array; quoteId: string; requestHash: string; paymentId: string }
/** `mlkem` mode only (no classical-only path, TH-22). Returns the text envelope and sha256(plaintext). */
export function sealAnswer(a: SealAnswerArgs): { envelope: string; answerHash: string } {
  const env = seal({ chainId: a.chainId, purpose: SEAL_PURPOSE_ANSWER, mode: "mlkem", recipients: [{ mlkemPublicKey: a.mlkemPublicKey }], plaintext: a.plaintext,
    aad: answerAad(a.quoteId, a.requestHash, a.paymentId) });
  return { envelope: envelopeToText(env), answerHash: sha256Hex(a.plaintext) };
}
export function openAnswer(a: { chainId: string; envelope: string; keys: SealKeyPair; quoteId: string; requestHash: string; paymentId: string }): Uint8Array {
  return open({ chainId: a.chainId, purpose: SEAL_PURPOSE_ANSWER, envelope: envelopeFromText(a.envelope), keys: a.keys, aad: answerAad(a.quoteId, a.requestHash, a.paymentId) });
}
export const sealKeysFromMnemonic = (mnemonic: string) => deriveSealKeys({ mnemonic });

export interface UsageRecord { v: 1; paymentId: string; quoteId: string; requestHash: string; answerHash: string; payer: string; payTo: string; amount: string; at: number }
/** Sealed to buyer AND seller; must fit one qledger post (≤ 6,144 B). */
export function sealUsageRecord(a: { chainId: string; buyerKey: Uint8Array; sellerKey: Uint8Array; record: UsageRecord }): Uint8Array {
  const env = seal({ chainId: a.chainId, purpose: SEAL_PURPOSE_USAGE, mode: "mlkem", recipients: [{ mlkemPublicKey: a.buyerKey }, { mlkemPublicKey: a.sellerKey }],
    plaintext: utf8(JSON.stringify(a.record)), aad: answerAad(a.record.quoteId, a.record.requestHash, a.record.paymentId) });
  if (env.length > 6144) throw new Error(`usage record ${env.length} B exceeds one post (6144 B)`);
  return env;
}
export function openUsageRecord(a: { chainId: string; envelope: Uint8Array; keys: SealKeyPair; quoteId: string; requestHash: string; paymentId: string }): UsageRecord {
  return JSON.parse(new TextDecoder().decode(open({ chainId: a.chainId, purpose: SEAL_PURPOSE_USAGE, envelope: a.envelope, keys: a.keys, aad: answerAad(a.quoteId, a.requestHash, a.paymentId) })));
}
