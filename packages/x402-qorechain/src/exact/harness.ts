// Shared test harness: a facilitator over an in-memory chain with real ML-DSA-44 / ML-DSA-87 keys.
import { encodeQledgerDeposit, signQledgerTx, encodeQledgerTx } from "@qorechain/rdk";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { b64, hexToBytes } from "@turnstile/core";
import { ExactFacilitator } from "./facilitator.ts";
import { MemoryChain, MemoryStore, MockPoster, newEffective } from "./memory.ts";
import { ExactClient } from "./client.ts";
import { buildExactRequirements, uuidv7 } from "./server.ts";
import { signLink } from "../link.ts";
import { withoutQuoteSig } from "../quote.ts";
import { testAccount, testIdentity } from "../testing.ts";

export const CHAIN = "qorechain-diana", ROLLUP = "turnstile-test";
export async function harness(opts: { latencyMs?: number; balance?: bigint; start?: number } = {}) {
  let nowMs = opts.start ?? 1_800_000_000_000;
  const seller = testIdentity(0), buyer = testIdentity(2), stranger = testIdentity(1);
  const payTo = testAccount(1), A = testAccount(5), B = testAccount(6);
  const chain = new MemoryChain({ chainId: CHAIN, rollupId: ROLLUP }, opts.latencyMs ?? 0);
  const eff = newEffective(chain);
  chain.add("deposit:qor1test", encodeQledgerDeposit(A.accountId, opts.balance ?? 1_000_000n));
  chain.add("deposit:qor1test", encodeQledgerDeposit(B.accountId, 1_000_000n));
  await eff.sync();
  const store = new MemoryStore(), poster = new MockPoster(chain);
  const kem = new Set([buyer.address]);
  const fac = new ExactFacilitator({ chainId: CHAIN, rollupId: ROLLUP, ledger: eff, poster, store, verifyMessage: async (a) => {
    // the "registry": each qor1 maps to its ML-DSA-87 key
    const v = [buyer, stranger, seller].find((i) => i.address === a.signer);
    if (!v) throw new Error("unknown signer");
    return v.verifier(a);
  }, hasKemKey: async (a) => kem.has(a), now: () => nowMs, waitPriorMs: 3000 });
  const quote = (amount = "50000", over: Partial<Parameters<typeof buildExactRequirements>[0]> = {}): PaymentRequirements => {
    const req = buildExactRequirements({ seller: seller.who, sellerPayTo: payTo.accountIdHex, rollupId: ROLLUP, facilitatorUrl: "https://f.test", amount,
      method: "GET", path: "/v1/rating/turnstile-1", query: "", quoteId: uuidv7(nowMs), nowS: Math.floor(nowMs / 1000), chainId: CHAIN, ...over });
    store.quotes.set((req.extra as { quoteId: string }).quoteId, { id: (req.extra as { quoteId: string }).quoteId, requirements: req, expiresAt: (req.extra as { expiresAt: number }).expiresAt, consumed: false, sellerPayTo: payTo.accountIdHex });
    return req;
  };
  const client = (acct = A, o: { link?: boolean; buyerAddr?: string; buyerId?: typeof buyer } = {}) => { let counter: bigint | undefined; return new ExactClient({
    chainId: CHAIN, rollupId: ROLLUP, account: acct, buyer: o.buyerAddr ?? buyer.address,
    link: () => (o.link === false ? undefined : signLink((o.buyerId ?? buyer).who, CHAIN, ROLLUP, acct.accountIdHex)),
    nextNonce: async () => { counter ??= eff.account(acct.accountId).nonce; return counter++; },
    verify: seller.verifier,
  }); };
  const payload = async (req: PaymentRequirements, c = client()): Promise<PaymentPayload> => {
    const r = await c.createPaymentPayload(2, req);
    return { x402Version: 2, accepted: withoutQuoteSig(req), payload: r.payload };
  };
  /** payload with an arbitrary tx instead of what the client would sign */
  const rawPayload = (req: PaymentRequirements, acct = A, tx: { nonce: number; amount: number; to?: string }, extra: Record<string, unknown> = {}): PaymentPayload => {
    const t = signQledgerTx({ chainId: CHAIN, rollupId: ROLLUP, secretKey: acct.secretKey, publicKey: acct.publicKey, nonce: tx.nonce, amount: tx.amount, to: hexToBytes(tx.to ?? req.payTo) });
    return { x402Version: 2, accepted: req, payload: { tx: b64(encodeQledgerTx(t)), payer: acct.accountIdHex, nonce: String(tx.nonce), buyer: buyer.address,
      link: signLink(buyer.who, CHAIN, ROLLUP, acct.accountIdHex), ...extra } };
  };
  return { fac, chain, eff, store, poster, quote, payload, rawPayload, client, A, B, payTo, seller, buyer, stranger, kem,
    advance: (ms: number) => { nowMs += ms; } };
}
