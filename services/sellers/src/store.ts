// T-01/T-02 seeding and T-03 quote persistence for the sellers service.
import { db, sellers, resources, quotes, sql, eq, and } from "@turnstile/db";
import { signMessage } from "@qorechain/qoresign";
import type { QuoteStore, StoredQuote } from "@turnstile/seller";
import type { MessageSigner } from "@turnstile/x402-qorechain";
import { b64, utf8 } from "@turnstile/core";

export interface SellerDef { slug: string; name: string; address: string; payTo: string; identity: MessageSigner; kemFingerprint?: Uint8Array;
  routes: { key: string; method: string; path: string; priceUqor: string; description: string }[] }

export class SellersStore implements QuoteStore {
  private d; private resourceIds = new Map<string, string>();
  constructor(url: string, private chainId: string) { this.d = db(url); }

  /** Idempotent: upsert seller + resources. `registeredSig` = QoreSign ML-DSA-87 signature by the seller's own key over its slug and payTo. */
  async seed(defs: SellerDef[], baseUrl: string) {
    for (const s of defs) {
      const sig = signMessage({ chainId: this.chainId, signer: s.address, data: `turnstile/seller/v1\n${s.slug}\n${s.payTo}`, classicalKey: s.identity.classicalKey, pqKey: s.identity.pqKey });
      const [row] = await this.d.insert(sellers).values({ slug: s.slug, name: s.name, address: s.address, payTo: Buffer.from(s.payTo, "hex"), kemFingerprint: s.kemFingerprint ? Buffer.from(s.kemFingerprint) : null,
        baseUrl, registeredSig: b64(utf8(JSON.stringify(sig))) })
        .onConflictDoUpdate({ target: sellers.slug, set: { name: s.name, address: s.address, baseUrl, registeredSig: b64(utf8(JSON.stringify(sig))), active: true } }).returning({ id: sellers.id });
      for (const r of s.routes) {
        const [res] = await this.d.insert(resources).values({ sellerId: row!.id, method: r.method, path: r.path, priceUqor: r.priceUqor, schemes: ["exact"], description: r.description })
          .onConflictDoUpdate({ target: [resources.sellerId, resources.method, resources.path], set: { priceUqor: r.priceUqor, description: r.description, schemes: ["exact"], active: true } }).returning({ id: resources.id });
        this.resourceIds.set(r.key, res!.id);
      }
    }
  }

  async put(q: StoredQuote & { resourceKey: string; amount: string }) {
    const resourceId = this.resourceIds.get(q.resourceKey);
    if (!resourceId) throw new Error(`unknown resource ${q.resourceKey}`);
    const extra = q.requirements.extra as { quoteId: string; quoteSig: string };
    await this.d.insert(quotes).values({ id: extra.quoteId, resourceId, scheme: "exact", requestHash: Buffer.from(q.requestHash, "hex"), amountUqor: q.amount,
      requirements: q.requirements, quoteSig: extra.quoteSig, expiresAt: new Date(q.expiresAt * 1000) });
  }
}
void sql; void eq; void and;
