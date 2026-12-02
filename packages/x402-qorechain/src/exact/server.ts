// P1.3 — `exact` server side: price parsing and signed quote construction (TRD §10.3).
import type { PaymentRequirements } from "@x402/core/types";
import type { SchemeNetworkServer, AssetAmount, Price, Network } from "@x402/core/types";
import { requestHashOf } from "@turnstile/core";
import { ASSET, CHAIN_ID, DEFAULT_MAX_TIMEOUT_S, X402_NETWORK, parseQor } from "../network.ts";
import { signQuote, type MessageSigner, type QuoteInput } from "../quote.ts";

export class ExactServer implements SchemeNetworkServer {
  readonly scheme = "exact";
  readonly defaultAssetTransferMethod = "default";
  readonly paymentFlows = { default: { supported: ["upfront"], default: "upfront" } } as const;
  async enhancePaymentRequirements(req: PaymentRequirements): Promise<PaymentRequirements> { return req; }
  /** "0.05" / 0.05 (QOR) or { amount: "50000", asset: "uqor" } (uqor) */
  async parsePrice(price: Price, network: Network): Promise<AssetAmount> {
    if (network !== X402_NETWORK) throw new Error(`unsupported network ${network}`);
    if (typeof price === "object" && price && "amount" in price) {
      if ((price as AssetAmount).asset !== ASSET) throw new Error("asset must be uqor");
      return { amount: String((price as AssetAmount).amount), asset: ASSET };
    }
    return { amount: parseQor(String(price).replace(/^\$/, "")).toString(), asset: ASSET };
  }
}

export interface BuildRequirementsInput {
  seller: MessageSigner; sellerPayTo: string; rollupId: string; facilitatorUrl: string; facilitatorFee?: string;
  amount: string; method: string; path: string; query: string; body?: Uint8Array;
  quoteId: string; nowS: number; maxTimeoutSeconds?: number; payer?: string; nonce?: string; chainId?: string;
}
/** One exact `PaymentRequirements` with a signed quote (a signature costs ≈ ms, no chain call). */
export function buildExactRequirements(i: BuildRequirementsInput): PaymentRequirements {
  const chainId = i.chainId ?? CHAIN_ID, maxTimeoutSeconds = i.maxTimeoutSeconds ?? DEFAULT_MAX_TIMEOUT_S;
  const requestHash = requestHashOf(i.method, i.path, i.query, i.body);
  const q: QuoteInput = { quoteId: i.quoteId, requestHash, scheme: "exact", network: X402_NETWORK, amount: i.amount, asset: ASSET, payTo: i.sellerPayTo,
    maxTimeoutSeconds, expiresAt: i.nowS + maxTimeoutSeconds, rollupId: i.rollupId };
  const quoteSig = signQuote(q, i.seller, chainId);
  return { scheme: "exact", network: X402_NETWORK, asset: ASSET, amount: i.amount, payTo: i.sellerPayTo, maxTimeoutSeconds,
    extra: { rollupId: i.rollupId, chainId, quoteId: i.quoteId, requestHash, ...(i.payer ? { payer: i.payer } : {}), ...(i.nonce ? { nonce: i.nonce } : {}),
      facilitator: i.facilitatorUrl, facilitatorFee: i.facilitatorFee ?? "0", sealTo: "registry", seller: i.seller.signer, quoteSig, expiresAt: q.expiresAt } };
}

/** uuid v7 (time-ordered) */
export function uuidv7(now = Date.now()): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  const t = BigInt(now);
  for (let i = 0; i < 6; i++) b[i] = Number((t >> BigInt(8 * (5 - i))) & 0xffn);
  b[6] = (b[6]! & 0x0f) | 0x70; b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Buffer.from(b).toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
