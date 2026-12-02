// P4.1 — `batch-settlement` vouchers (D-03, TRD §10.6). A voucher is a qledger transfer signed (ML-DSA-44) by a funded SESSION account
// at a fixed nonce, to the seller, for a CUMULATIVE amount. Only the latest is ever redeemed (one inbox post for N calls); because every
// voucher uses the same nonce, executing one makes every other a no-op on chain. The seller's loss is bounded by the credit limit.
import { createHash } from "node:crypto";
import { decodeQledgerTx, encodeQledgerTx, signQledgerTx, verifyQledgerTx, qledgerAccountId, QLEDGER_KIND_TRANSFER } from "@qorechain/rdk";

export type VoucherReason = "bad_encoding" | "bad_signature" | "wrong_kind" | "wrong_payee" | "wrong_account" | "wrong_nonce" | "voucher_not_cumulative" | "amount_mismatch" | "credit_exceeded" | "equivocation";
export interface VoucherCheck {
  chainId: string; rollupId: string;
  /** hex id of the session account that must have signed */ sessionAccount: string;
  /** hex id of the seller's rollup account */ payTo: string;
  epochNonce: bigint;
  /** cumulative amount of the last accepted voucher in this epoch (0 at the start) */ last: bigint;
  /** the price of this call (uqor): the new cumulative must be exactly last + price */ price: bigint;
  creditLimit: bigint;
}
export type VoucherResult = { ok: true; cumulative: bigint; id: string; bytes: Uint8Array } | { ok: false; reason: VoucherReason; expectedCumulative?: bigint };

const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
export const voucherId = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export function signVoucher(a: { chainId: string; rollupId: string; account: { publicKey: Uint8Array; secretKey: Uint8Array }; nonce: bigint; payTo: string; cumulative: bigint }): string {
  const tx = signQledgerTx({ chainId: a.chainId, rollupId: a.rollupId, secretKey: a.account.secretKey, publicKey: a.account.publicKey, nonce: a.nonce, amount: a.cumulative, to: a.payTo });
  return Buffer.from(encodeQledgerTx(tx)).toString("base64");
}

/** Pure check of one voucher against the session state. `prev` = bytes of the last accepted voucher (for equivocation). */
export function verifyVoucher(b64: string, c: VoucherCheck, prev?: Uint8Array): VoucherResult {
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(Buffer.from(b64, "base64")); } catch { return { ok: false, reason: "bad_encoding" }; }
  const tx = decodeQledgerTx(bytes);
  if (!tx) return { ok: false, reason: "bad_encoding" };
  if (!verifyQledgerTx(tx, c.chainId, c.rollupId)) return { ok: false, reason: "bad_signature" };
  if (tx.kind !== QLEDGER_KIND_TRANSFER) return { ok: false, reason: "wrong_kind" };
  if (!tx.to || hex(tx.to) !== c.payTo) return { ok: false, reason: "wrong_payee" };
  if (hex(qledgerAccountId(tx.publicKey, tx.scheme)) !== c.sessionAccount) return { ok: false, reason: "wrong_account" };
  if (tx.nonce !== c.epochNonce) return { ok: false, reason: "wrong_nonce", expectedCumulative: c.last + c.price };
  if (tx.amount <= c.last) {
    if (tx.amount === c.last && prev && hex(prev) !== hex(bytes)) return { ok: false, reason: "equivocation" };
    return { ok: false, reason: "voucher_not_cumulative", expectedCumulative: c.last + c.price };
  }
  if (tx.amount !== c.last + c.price) return { ok: false, reason: "amount_mismatch", expectedCumulative: c.last + c.price };
  if (tx.amount > c.creditLimit) return { ok: false, reason: "credit_exceeded" };
  return { ok: true, cumulative: tx.amount, id: voucherId(bytes), bytes };
}
