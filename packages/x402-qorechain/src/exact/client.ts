// P1.3 — `exact` client: verify the seller's signed quote, then sign one ML-DSA-44 qledger transfer that pays it.
// Implements @x402/core SchemeNetworkClient, so it registers with the stock `x402Client`.
import { signQledgerTx, encodeQledgerTx } from "@qorechain/rdk";
import type { PaymentRequirements } from "@x402/core/types";
import type { SchemeNetworkClient, PaymentPayloadResult } from "@x402/core/types";
import { b64, hexToBytes, type ExactPayload } from "@turnstile/core";
import { X402_VERSION } from "../network.ts";
import { verifyQuote, type MessageVerifier, QuoteError } from "../quote.ts";

export interface BuyerAccount { publicKey: Uint8Array; secretKey: Uint8Array; accountIdHex: string }

export interface ExactClientOpts {
  chainId: string; rollupId: string;
  account: BuyerAccount;
  /** qor1 that owns the registry ML-KEM key (D-19) */
  buyer: string;
  /** base64 link signature; sent while the facilitator has not yet recorded this account (first use) */
  link?: () => string | undefined;
  /** next unused nonce of the payer, including payments still in flight */
  nextNonce: () => Promise<bigint>;
  verify: MessageVerifier;
  /** payTo / seller the buyer trusts; a quote that differs is refused before signing */
  expectPayTo?: (req: PaymentRequirements) => string | undefined;
  expectSeller?: (req: PaymentRequirements) => string | undefined;
  /** after the quote is verified and before anything is signed: throw to refuse (budget policy lives here) */
  beforeSign?: (req: PaymentRequirements, verified: { seller: string }) => void | Promise<void>;
  /** called with the nonce actually used, so the caller can keep its own counter ahead */
  onSigned?: (info: { nonce: bigint; amount: bigint; paymentId?: string; req: PaymentRequirements }) => void;
}

export class ExactClient implements SchemeNetworkClient {
  readonly scheme = "exact";
  constructor(private o: ExactClientOpts) {}

  async createPaymentPayload(x402Version: number, req: PaymentRequirements): Promise<PaymentPayloadResult> {
    if (x402Version !== X402_VERSION) throw new QuoteError("unsupported_scheme", "x402 version 2 only");
    if (req.scheme !== "exact") throw new QuoteError("unsupported_scheme", "not an exact requirement");
    const vq = await verifyQuote(req, { verify: this.o.verify, chainId: this.o.chainId, expectPayTo: this.o.expectPayTo?.(req), expectSeller: this.o.expectSeller?.(req) });
    await this.o.beforeSign?.(req, { seller: vq.seller });
    const pinned = (req.extra as { nonce?: string }).nonce;
    const nonce = pinned !== undefined ? BigInt(pinned) : await this.o.nextNonce();
    const tx = signQledgerTx({ chainId: this.o.chainId, rollupId: this.o.rollupId, secretKey: this.o.account.secretKey, publicKey: this.o.account.publicKey,
      nonce, amount: BigInt(req.amount), to: hexToBytes(req.payTo) });
    const payload: ExactPayload = { tx: b64(encodeQledgerTx(tx)), payer: this.o.account.accountIdHex, nonce: nonce.toString(), buyer: this.o.buyer, link: this.o.link?.() };
    if (payload.link === undefined) delete payload.link;
    this.o.onSigned?.({ nonce, amount: BigInt(req.amount), req });
    return { x402Version, payload: payload as unknown as Record<string, unknown> };
  }
}

/** A void: self-transfer at `nonce`, cancels any outstanding payment at that nonce (TRD §10.7). Post it yourself. */
export function signVoid(o: { chainId: string; rollupId: string; account: BuyerAccount; nonce: bigint }): Uint8Array {
  return encodeQledgerTx(signQledgerTx({ chainId: o.chainId, rollupId: o.rollupId, secretKey: o.account.secretKey, publicKey: o.account.publicKey,
    nonce: o.nonce, amount: 1n, to: hexToBytes(o.account.accountIdHex) }));
}
