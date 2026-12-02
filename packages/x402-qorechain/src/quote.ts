// P1.2 — QoreSign ML-DSA-87 signed quotes (TRD §10.3). The quote is the seller's signed promise of price, payee,
// request and expiry; verified against the seller's ON-CHAIN ML-DSA-87 key, never against a key the seller supplies.
import { signMessage, verifyMessage, type ClassicalKey, type MessageSignature, type PqKeyPair } from "@qorechain/qoresign";
import { verifyMessageWithChain, fetchPqKeyStatus } from "@qorechain/qoresign/network";
import type { PaymentRequirements } from "@x402/core/types";
import { QuoteSigned, QuoteExtra, canonicalJson, b64, unb64, type InvalidReason } from "@turnstile/core";

export interface QuoteInput {
  quoteId: string; requestHash: string; scheme: "exact" | "batch-settlement"; network: "cosmos:qorechain-diana";
  amount: string; asset: "uqor"; payTo: string; maxTimeoutSeconds: number; expiresAt: number; rollupId: string;
}
export interface MessageSigner { signer: string; classicalKey: ClassicalKey; pqKey: Pick<PqKeyPair, "secretKey"> }

/** Verifies a QoreSign message against the signer's key on chain. Injectable so tests can pin a key. */
export type MessageVerifier = (a: { chainId: string; signer: string; data: string; signature: MessageSignature }) => Promise<void>;

export const chainVerifier = (rest: string): MessageVerifier => async (a) => {
  await verifyMessageWithChain({ rest, chainId: a.chainId, signer: a.signer, data: a.data, signature: a.signature, requirePq: true });
};
/** Same check as {@link chainVerifier}, but the signer's ML-DSA-87 key (read from the chain's registry) is cached for `ttlMs`, so a call does not wait for a
 *  registry lookup each time. The key is still taken from the chain, never from the message; a key rotated within the TTL is picked up when it expires. */
export function cachedChainVerifier(rest: string, ttlMs = 300_000): MessageVerifier {
  const cache = new Map<string, { at: number; key: Uint8Array }>();
  return async (a) => {
    let hit = cache.get(a.signer);
    if (!hit || Date.now() - hit.at > ttlMs) {
      const st = await fetchPqKeyStatus({ rest, address: a.signer });
      if (!st.registered || !st.publicKey) throw new Error(`${a.signer} has no ML-DSA-87 key on the network`);
      hit = { at: Date.now(), key: st.publicKey }; cache.set(a.signer, hit);
    }
    verifyMessage({ chainId: a.chainId, signer: a.signer, data: a.data, signature: a.signature, pqPublicKey: hit!.key, requirePq: true });
  };
}
/** Test/offline verifier pinned to a known ML-DSA-87 public key (stands in for the registry lookup). */
export const pinnedVerifier = (pqPublicKey: Uint8Array): MessageVerifier => async (a) =>
  verifyMessage({ chainId: a.chainId, signer: a.signer, data: a.data, signature: a.signature, pqPublicKey, requirePq: true });

export class QuoteError extends Error {
  constructor(readonly reason: InvalidReason | "quote_signature_invalid" | "quote_malformed" | "seller_unexpected", message: string) { super(message); }
}

export const signedFields = (q: QuoteInput): QuoteSigned => QuoteSigned.parse({
  quoteId: q.quoteId, requestHash: q.requestHash, scheme: q.scheme, network: q.network, amount: q.amount, asset: q.asset,
  payTo: q.payTo, maxTimeoutSeconds: q.maxTimeoutSeconds, expiresAt: q.expiresAt, rollupId: q.rollupId,
});

/** Sign the canonical JSON of the 10 quote fields. Returns base64(JSON(MessageSignature)). */
export function signQuote(q: QuoteInput, who: MessageSigner, chainId: string): string {
  const sig = signMessage({ chainId, signer: who.signer, data: canonicalJson(signedFields(q)), classicalKey: who.classicalKey, pqKey: who.pqKey });
  return b64(new TextEncoder().encode(JSON.stringify(sig)));
}

/** Rebuild the signed fields from a `PaymentRequirements` (so tampering with ANY field changes what is verified). */
export function quoteFromRequirements(req: PaymentRequirements): QuoteInput {
  const x = QuoteExtra.safeParse(req.extra);
  if (!x.success) throw new QuoteError("quote_malformed", `extra does not match QuoteExtra: ${x.error.issues[0]?.path.join(".")}`);
  return { quoteId: x.data.quoteId, requestHash: x.data.requestHash, scheme: req.scheme as QuoteInput["scheme"], network: req.network as QuoteInput["network"],
    amount: req.amount, asset: req.asset as "uqor", payTo: req.payTo, maxTimeoutSeconds: req.maxTimeoutSeconds, expiresAt: x.data.expiresAt, rollupId: x.data.rollupId };
}

export const parseQuoteSig = (s: string): MessageSignature => JSON.parse(new TextDecoder().decode(unb64(s)));

export interface VerifyQuoteOpts {
  verify: MessageVerifier; chainId: string; now?: number;
  /** refuse unless the quote pays this account id (the seller's catalogue payTo) */
  expectPayTo?: string;
  /** refuse unless the quote is signed by this qor1 address */
  expectSeller?: string;
  /** skip the expiry check (facilitator re-checks expiry itself with its grace rule) */
  ignoreExpiry?: boolean;
}

/** Throws QuoteError unless the quote is well formed, unexpired, and signed by the seller's on-chain key. */
export async function verifyQuote(req: PaymentRequirements, o: VerifyQuoteOpts): Promise<QuoteInput & { seller: string }> {
  const q = quoteFromRequirements(req);
  const x = QuoteExtra.parse(req.extra);
  if (o.expectSeller && x.seller !== o.expectSeller) throw new QuoteError("seller_unexpected", `quote signed by ${x.seller}, expected ${o.expectSeller}`);
  if (o.expectPayTo && q.payTo !== o.expectPayTo) throw new QuoteError("recipient_mismatch", "payTo differs from the seller's registered payTo");
  if (!o.ignoreExpiry && (o.now ?? Math.floor(Date.now() / 1000)) > q.expiresAt) throw new QuoteError("quote_expired", `quote expired at ${q.expiresAt}`);
  try {
    await o.verify({ chainId: o.chainId, signer: x.seller, data: canonicalJson(signedFields(q)), signature: parseQuoteSig(x.quoteSig) });
  } catch (e) {
    throw new QuoteError("quote_signature_invalid", `quote signature does not verify against ${x.seller}'s on-chain key: ${(e as Error).message}`);
  }
  return { ...q, seller: x.seller };
}

/**
 * Requirements without `extra.quoteSig`. The 8.6 KB quote signature is only needed by the buyer, once (to verify the
 * quote). Buyers omit it from the `accepted` echo in PAYMENT-SIGNATURE so the header stays ≈ 8 KB instead of ≈ 19 KB;
 * seller and facilitator compare requirements with the signature stripped on both sides (the quote itself is pinned by
 * quoteId in their own store, which holds the signed original).
 */
export const withoutQuoteSig = (req: PaymentRequirements): PaymentRequirements => {
  const { quoteSig: _s, ...extra } = req.extra as Record<string, unknown>;
  return { ...req, extra };
};
