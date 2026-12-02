// Buyer SDK: GET → 402 → verify the signed quote → budget policy → sign one ML-DSA-44 payment → retry → open the sealed answer.
import { loadRoleKey, l2Account, messageSigner, sealKeys, CHAIN_ID, type RoleKey } from "@turnstile/core";
import { ExactClient, cachedChainVerifier, signLink, openAnswer, decodePaymentRequiredHeader, encodePaymentSignatureHeader, decodePaymentResponseHeader,
  HEADER_REQUIRED, HEADER_SIGNATURE, HEADER_RESPONSE, X402_VERSION } from "@turnstile/x402-qorechain";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { Spend, PolicyError, type Policy } from "./policy.ts";

export type Step = { step: "402"; ms: number; quoteId: string; amountUqor: string; seller: string } | { step: "signed"; ms: number; nonce: string } | { step: "settled"; ms: number; l1Tx: string; inboxSeq?: number } | { step: "answer"; ms: number; sealedBytes: number };
export interface BuyerOpts { onStep?: (s: Step) => void; role?: string; key?: RoleKey; restUrl?: string; rollupId?: string; chainId?: string; policy?: Policy; fetch?: typeof fetch }
export interface PaidResult {
  status: number; data: unknown;
  /** undefined when the route was free */
  paid?: { amountUqor: string; paymentId: string; quoteId: string; seller: string; l1Tx: string; inboxSeq?: number; payer: string };
  ms: { total: number; challenge: number; pay: number };
}
export class PaymentFailed extends Error { constructor(readonly status: number, readonly body: unknown) { super(`payment failed: HTTP ${status} ${JSON.stringify(body).slice(0, 300)}`); this.name = "PaymentFailed"; } }

export class Buyer {
  readonly key: RoleKey; readonly account: ReturnType<typeof l2Account>; readonly spend: Spend;
  private o: Required<Pick<BuyerOpts, "restUrl" | "rollupId" | "chainId">> & BuyerOpts;
  readonly keys: ReturnType<typeof sealKeys>; readonly identity: ReturnType<typeof messageSigner>; readonly cfg: { restUrl: string; rollupId: string; chainId: string; facilitatorUrl: string };
  private f: typeof fetch;
  private verifier: ReturnType<typeof cachedChainVerifier>;
  constructor(o: BuyerOpts = {}) {
    this.key = o.key ?? loadRoleKey(o.role ?? "buyer-a");
    this.account = l2Account(this.key); this.keys = sealKeys(this.key); this.identity = messageSigner(this.key);
    this.o = { restUrl: "https://api-testnet.qore.host", rollupId: "turnstile-1", chainId: CHAIN_ID, ...o };
    this.spend = new Spend(o.policy); this.f = o.fetch ?? fetch; this.verifier = cachedChainVerifier(this.o.restUrl);
    this.cfg = { restUrl: this.o.restUrl, rollupId: this.o.rollupId, chainId: this.o.chainId, facilitatorUrl: process.env.FACILITATOR_URL ?? "https://facilitator-production-7f4aa7c5.up.railway.app" };
  }

  /** `via` swaps only the transport of the paid request itself (used for MCP: the same 402 dance over JSON-RPC); chain and facilitator calls keep using the normal fetch. */
  async fetch(url: string, init: RequestInit = {}, via: typeof fetch = this.f): Promise<PaidResult> {
    const t0 = Date.now();
    const first = await via(url, init);
    const tChallenge = Date.now() - t0;
    if (first.status !== 402) return { status: first.status, data: await first.json().catch(() => null), ms: { total: Date.now() - t0, challenge: tChallenge, pay: 0 } };
    const header = first.headers.get(HEADER_REQUIRED);
    if (!header) throw new PaymentFailed(402, "402 without a PAYMENT-REQUIRED header");
    const required = decodePaymentRequiredHeader(header);
    const req = required.accepts.find((a: PaymentRequirements) => a.scheme === "exact");
    if (!req) throw new PaymentFailed(402, "seller offers no exact scheme");
    this.o.onStep?.({ step: "402", ms: tChallenge, quoteId: (req.extra as { quoteId: string }).quoteId, amountUqor: req.amount, seller: (req.extra as { seller: string }).seller });
    const facilitator = (req.extra as { facilitator: string }).facilitator;
    const acct = await this.f(`${facilitator}/account/${this.account.accountIdHex}`).then((r) => r.json() as Promise<{ nonce: string; linked: boolean }>);
    let linkSig: string | undefined;
    const client = new ExactClient({
      chainId: this.o.chainId, rollupId: this.o.rollupId, account: this.account, buyer: this.key.address,
      link: () => acct.linked ? undefined : (linkSig ??= signLink(this.identity, this.o.chainId, this.o.rollupId, this.account.accountIdHex)),
      nextNonce: async () => BigInt(acct.nonce), verify: this.verifier,
      beforeSign: (r, v) => this.spend.check(BigInt(r.amount), v.seller),
    });
    const { payload } = await client.createPaymentPayload(X402_VERSION, req);
    this.o.onStep?.({ step: "signed", ms: Date.now() - t0 - tChallenge, nonce: String((payload as { nonce?: string }).nonce ?? "") });
    const pp: PaymentPayload = { x402Version: X402_VERSION, resource: required.resource, accepted: req, payload };
    const t1 = Date.now();
    const second = await via(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), [HEADER_SIGNATURE]: encodePaymentSignatureHeader(pp) } });
    const body = await second.json().catch(() => null) as null | { envelope: string; answerHash: string; payment: { paymentId: string; quoteId: string; transaction: string } };
    if (second.status !== 200 || !body?.envelope) throw new PaymentFailed(second.status, body);
    const extra = req.extra as { quoteId: string; requestHash: string; seller: string };
    const tSettled = Date.now() - t1;
    const plain = openAnswer({ chainId: this.o.chainId, envelope: body.envelope, keys: this.keys, quoteId: extra.quoteId, requestHash: extra.requestHash, paymentId: body.payment.paymentId });
    this.spend.record(BigInt(req.amount));
    this.o.onStep?.({ step: "settled", ms: tSettled, l1Tx: body.payment.transaction, inboxSeq: (decodePaymentResponseHeader(second.headers.get(HEADER_RESPONSE) ?? "")?.extra as { inboxSeq?: number } | undefined)?.inboxSeq });
    this.o.onStep?.({ step: "answer", ms: Date.now() - t1 - tSettled, sealedBytes: body.envelope.length });
    const resp = second.headers.get(HEADER_RESPONSE); const settle = resp ? decodePaymentResponseHeader(resp) : undefined;
    return { status: 200, data: JSON.parse(new TextDecoder().decode(plain)),
      paid: { amountUqor: req.amount, paymentId: body.payment.paymentId, quoteId: extra.quoteId, seller: extra.seller, l1Tx: body.payment.transaction, inboxSeq: (settle?.extra as { inboxSeq?: number } | undefined)?.inboxSeq, payer: this.account.accountIdHex },
      ms: { total: Date.now() - t0, challenge: tChallenge, pay: Date.now() - t1 } };
  }
}
export { PolicyError };
