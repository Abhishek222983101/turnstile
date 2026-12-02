// Neon-backed SessionStore (tables T-05 sessions, T-06 vouchers, T-07 redemptions, plus an inbox_posts row for the redemption post).
import { createHash } from "node:crypto";
import { db, sql } from "@turnstile/db";
import type { SessionRow, SessionStore } from "@turnstile/seller";

type R = Record<string, unknown>;
const hex = (v: unknown) => Buffer.from(v as Uint8Array).toString("hex");
export class NeonSessionStore implements SessionStore {
  private d; private sellerId?: string;
  constructor(url: string, private slug: string, private rollupId: string) { this.d = db(url); }
  private async seller() {
    if (!this.sellerId) { const r = await this.d.execute(sql`select id from sellers where slug=${this.slug}`); this.sellerId = String((r.rows[0] as R).id); }
    return this.sellerId;
  }
  private map(x: R, last?: R): SessionRow {
    return { id: String(x.id), payer: hex(x.payer), sessionAccount: hex(x.session_account), buyer: String(x.buyer ?? ""), payTo: hex(x.pay_to), creditLimit: BigInt(String(x.credit_limit_uqor)), redeemEvery: BigInt(String(x.redeem_every_uqor)),
      price: BigInt(String(x.price_uqor ?? 0)), epoch: Number(x.epoch), epochNonce: BigInt(String(x.epoch_nonce)), cumulative: BigInt(String(x.cumulative_uqor)), redeemed: BigInt(String(x.redeemed_uqor)), calls: Number(x.calls),
      status: x.status === "open" ? "open" : x.status === "blocked" ? "blocked" : "closed", expiresAt: Math.floor(new Date(String(x.expires_at)).getTime() / 1000), lastVoucher: last ? Uint8Array.from(last.tx_bytes as Uint8Array) : undefined };
  }
  async create(r: Omit<SessionRow, "id">): Promise<SessionRow> {
    const sid = await this.seller();
    const q = await this.d.execute(sql`insert into sessions (seller_id, payer, session_account, pay_to, credit_limit_uqor, redeem_every_uqor, epoch, epoch_nonce, cumulative_uqor, redeemed_uqor, calls, status, expires_at, buyer, price_uqor)
      values (${sid}, decode(${r.payer},'hex'), decode(${r.sessionAccount},'hex'), decode(${r.payTo},'hex'), ${r.creditLimit.toString()}, ${r.redeemEvery.toString()}, ${r.epoch}, ${r.epochNonce.toString()}, 0, 0, 0, 'open', to_timestamp(${r.expiresAt}), ${r.buyer}, ${r.price.toString()}) returning *`);
    return this.map(q.rows[0] as R);
  }
  async get(id: string): Promise<SessionRow | undefined> {
    if (!/^[0-9a-f-]{36}$/.test(id)) return undefined;
    const q = await this.d.execute(sql`select * from sessions where id=${id}`);
    const x = q.rows[0] as R | undefined; if (!x) return undefined;
    const v = Number(x.cumulative_uqor) > 0 ? (await this.d.execute(sql`select tx_bytes from vouchers where session_id=${id} and epoch=${Number(x.epoch)} order by cumulative_uqor desc limit 1`)).rows[0] as R | undefined : undefined;
    return this.map(x, v);
  }
  async accept(r: SessionRow, v: { id: string; callIndex: number; requestHash: string; answerHash: string; bytes: Uint8Array }) {
    await this.d.execute(sql`insert into vouchers (id, session_id, epoch, nonce, cumulative_uqor, call_index, request_hash, answer_hash, tx_bytes)
      values (decode(${v.id},'hex'), ${r.id}, ${r.epoch}, ${r.epochNonce.toString()}, ${r.cumulative.toString()}, ${v.callIndex}, decode(${v.requestHash},'hex'), decode(${v.answerHash},'hex'), ${Buffer.from(v.bytes)}) on conflict do nothing`);
    await this.d.execute(sql`update sessions set cumulative_uqor=${r.cumulative.toString()}, calls=${r.calls}, updated_at=now() where id=${r.id}`);
  }
  async save(r: SessionRow) {
    await this.d.execute(sql`update sessions set epoch=${r.epoch}, epoch_nonce=${r.epochNonce.toString()}, cumulative_uqor=${r.cumulative.toString()}, redeemed_uqor=${r.redeemed.toString()}, calls=${r.calls}, status=${r.status}::session_status, updated_at=now() where id=${r.id}`);
  }
  async redemption(a: { sessionId: string; epoch: number; voucherId: string; amount: bigint; tx: string; poster: string; bytes: number }) {
    const ph = createHash("sha256").update(a.voucherId).digest("hex");
    const p = await this.d.execute(sql`insert into inbox_posts (rollup_id, kind, poster, payload_hash, bytes, l1_tx, status) values (${this.rollupId}, 'voucher_redeem', ${a.poster}, decode(${ph},'hex'), ${a.bytes}, ${a.tx}, 'posted') on conflict (l1_tx) do update set status='posted' returning id`);
    await this.d.execute(sql`insert into redemptions (session_id, epoch, voucher_id, amount_uqor, post_id, status) values (${a.sessionId}, ${a.epoch}, decode(${a.voucherId},'hex'), ${a.amount.toString()}, ${(p.rows[0] as R).id}, 'posted') on conflict (session_id, epoch) do nothing`);
  }
}
