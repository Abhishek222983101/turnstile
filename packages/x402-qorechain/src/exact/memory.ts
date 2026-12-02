// In-memory FacilitatorStore and mock chain for tests and local runs (no Neon, no L1).
import { qledgerAccumulate, bytesToHex, type QledgerEntry } from "@qorechain/rdk";
import type { SettleResponse } from "@x402/core/types";
import { EffectiveLedger, type InboxSource } from "@turnstile/core";
import type { FacilitatorStore, PaymentRow, Poster, PostResult, StoredQuote } from "./facilitator.ts";
import { PostError } from "./facilitator.ts";

export class MemoryStore implements FacilitatorStore {
  quotes = new Map<string, StoredQuote>();
  payments = new Map<string, PaymentRow>();
  links = new Map<string, { address: string; link: string }>();
  blocked = new Set<string>();
  settled = new Map<string, SettleResponse>();
  async getQuote(id: string) { return this.quotes.get(id); }
  async getPayment(id: string) { return this.payments.get(id); }
  async getLink(a: string) { return this.links.get(a); }
  async putLink(a: string, address: string, link: string) { if (!this.links.has(a)) this.links.set(a, { address, link }); }
  async isBlocked(p: string) { return this.blocked.has(p); }
  async recordQueued(row: PaymentRow) {
    const q = this.quotes.get(row.quoteId)!; if (q.consumed) throw new Error("quote already consumed");
    q.consumed = true; this.payments.set(row.id, row);
  }
  async recordPosted(id: string, post: PostResult) { const p = this.payments.get(id)!; p.status = "posted"; p.l1Tx = post.txHash; p.inboxSeq = String(post.seq); }
  async recordFailed(id: string, status: "failed" | "skipped", error: string, release: boolean) {
    const p = this.payments.get(id)!; p.status = status; p.error = error;
    if (release) { this.quotes.get(p.quoteId)!.consumed = false; this.payments.delete(id); }
  }
  async getSettled(id: string) { return this.settled.get(id); }
  async putSettled(id: string, r: SettleResponse) { this.settled.set(id, r); }
}

/** An inbox living in memory: posts get sequence numbers and accumulators exactly like the chain's. */
export class MemoryChain implements InboxSource {
  list: QledgerEntry[] = [];
  acc = ""; height = 1000;
  constructor(readonly env: { chainId: string; rollupId: string }, readonly latencyMs = 0) {}
  async head() { return { headSequence: this.list.length, headAcc: this.acc }; }
  async entries(from: number, to: number) { return this.list.slice(from, to); }
  add(poster: string, payload: Uint8Array) {
    const e = { height: ++this.height, poster, payload };
    this.acc = bytesToHex(qledgerAccumulate({ ...this.env, from: this.list.length, accFrom: this.acc, entries: [e] })).toLowerCase();
    this.list.push(e); return { seq: this.list.length, acc: this.acc, height: this.height };
  }
}

export class MockPoster implements Poster {
  address = "qor1facilitatortest";
  posts: Uint8Array[] = [];
  failNext: string | undefined;
  constructor(private chain: MemoryChain) {}
  async post(data: Uint8Array): Promise<PostResult> {
    if (this.chain.latencyMs) await new Promise((r) => setTimeout(r, this.chain.latencyMs));
    if (this.failNext) { const m = this.failNext; this.failNext = undefined; throw new PostError(m); }
    this.posts.push(data);
    const r = this.chain.add(this.address, data);
    return { txHash: "AA".repeat(31) + this.posts.length.toString(16).padStart(2, "0"), height: r.height, seq: r.seq, inboxAcc: r.acc, poster: this.address, feeUqor: "109000", ms: this.chain.latencyMs };
  }
}
export const newEffective = (chain: MemoryChain) => new EffectiveLedger(chain, chain.env);
