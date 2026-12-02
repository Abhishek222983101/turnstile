// P2.3 — settlement receipts and self-contained exit files (Exit Kit idea: docs/01-BUSINESS/COMPETITOR-DELTA.md).
// An exit file = Merkle proof of one withdrawal + the batch's ML-DSA-87 settlement receipt + batch reference.
// `verifyExit` and `claimExit` need only the file and the chain, never a Turnstile server.
import { z } from "zod";
import {
  buildSettlementReceipt, verifySettlementReceipt, qorehash, qledgerWithdrawalLeaf, qledgerWithdrawalProof, bytesToHex, hexToBytes,
  receiptSchemaError, type RdkClient, type RdkTxClient, type SettlementReceipt, type QledgerWithdrawal,
} from "@qorechain/rdk";
import { seal, open, envelopeToText, envelopeFromText, type SealKeyPair } from "@qorechain/qoreseal";
import { hexNo0x, isFinalStatus, txOutcome, thrownOutcome } from "./chain.ts";

export const RDK_CHECKS = ["rollupLayerBinding", "batchStateRoot", "anchorOnChain", "creatorAuthority", "pqcSignature", "chainBinding"] as const;
export const EXIT_CHECKS = [...RDK_CHECKS, "withdrawalInBatch", "rootsOnChain"] as const;
export type ExitCheck = (typeof EXIT_CHECKS)[number];

const hex = z.string().regex(/^[0-9a-f]*$/i);
export const ExitFile = z.object({
  v: z.literal(1),
  kind: z.literal("turnstile/exit"),
  chainId: z.string(),
  rollupId: z.string(),
  batchIndex: z.number().int().nonnegative(),
  withdrawal: z.object({ index: z.string().regex(/^\d+$/), recipient: z.string(), amount: z.string().regex(/^\d+$/), denom: z.literal("uqor") }),
  /** sibling hashes, leaf to root (hex) */
  proof: z.array(hex),
  withdrawalsRoot: hex,
  /** where the batch sits on chain; everything here is re-read from the chain when verifying */
  batch: z.object({ stateRoot: hex, submittedAtHeight: z.number().int(), submitTx: z.string().optional(), inboxStart: z.number().int(), inboxEnd: z.number().int() }),
  receipt: z.custom<SettlementReceipt>((r) => typeof r === "object" && r !== null),
  note: z.string().optional(),
});
export type ExitFile = z.infer<typeof ExitFile>;

export interface ExitVerification {
  valid: boolean;
  mode: "chain" | "signature-only";
  checks: Record<ExitCheck, boolean>;
  failedCheck?: ExitCheck | "schema";
  explain: string[];
}

/** Recompute a qledger withdrawals-tree root from one leaf and its sibling path (index taken modulo 2^depth, as the chain does). */
export function withdrawalRootFromProof(chainId: string, rollupId: string, w: { index: bigint; recipient: string; amount: bigint }, proof: Uint8Array[]): Uint8Array {
  let node = qledgerWithdrawalLeaf(chainId, rollupId, w.index, w.recipient, w.amount);
  let idx = Number(w.index % BigInt(2 ** proof.length));
  for (const sib of proof) {
    node = idx % 2 === 1 ? qorehash(sib, node) : qorehash(node, sib);
    idx >>= 1;
  }
  return node;
}

/** Pure check (no chain): the exit's leaf and sibling path hash up to its stated withdrawals root. */
export function withdrawalProofHolds(e: ExitFile): boolean {
  try {
    const root = withdrawalRootFromProof(e.chainId, e.rollupId, { index: BigInt(e.withdrawal.index), recipient: e.withdrawal.recipient, amount: BigInt(e.withdrawal.amount) }, e.proof.map((p) => hexToBytes(p)));
    return bytesToHex(root).toLowerCase() === hexNo0x(e.withdrawalsRoot);
  } catch { return false; }
}

/** Build the exit file for withdrawal `i` (position in `ws`) of a final batch from chain data. */
export async function buildExit(rdk: RdkClient, a: { chainId: string; rollupId: string; batchIndex: number; ws: QledgerWithdrawal[]; i: number; submitTx?: string }): Promise<{ exit: ExitFile; receipt: SettlementReceipt }> {
  const batch = await rdk.rest.getBatch(a.rollupId, a.batchIndex);
  const receipt = await buildSettlementReceipt(rdk, a.rollupId, a.batchIndex);
  const w = a.ws[a.i]!;
  const proof = qledgerWithdrawalProof(a.chainId, a.rollupId, a.ws, a.i).map((p) => bytesToHex(p));
  const exit: ExitFile = {
    v: 1, kind: "turnstile/exit", chainId: a.chainId, rollupId: a.rollupId, batchIndex: a.batchIndex,
    withdrawal: { index: String(w.index), recipient: w.recipient, amount: String(w.amount), denom: "uqor" },
    proof, withdrawalsRoot: hexNo0x(batch.withdrawalsRoot),
    batch: { stateRoot: hexNo0x(batch.stateRoot), submittedAtHeight: batch.submittedAt, submitTx: a.submitTx, inboxStart: batch.inboxStart, inboxEnd: batch.inboxEnd },
    receipt,
    note: "Self-contained: verify and claim with `node scripts/claim.mjs <this file>`; needs only this file and QoreChain testnet.",
  };
  return { exit, receipt };
}

const noChecks = (): Record<ExitCheck, boolean> => Object.fromEntries(EXIT_CHECKS.map((k) => [k, false])) as Record<ExitCheck, boolean>;

/** Verify an exit file against the chain: the six rdk receipt checks plus withdrawal-in-batch and root agreement. */
export async function verifyExit(input: unknown, opts: { rdk: RdkClient }): Promise<ExitVerification> {
  const parsed = ExitFile.safeParse(input);
  if (!parsed.success) return { valid: false, mode: "chain", checks: noChecks(), failedCheck: "schema", explain: [`not a valid exit file: ${parsed.error.issues[0]?.message ?? "bad shape"} at ${parsed.error.issues[0]?.path.join(".")}`] };
  const e = parsed.data;
  const checks = noChecks();
  const explain: string[] = [];
  // 1. the settlement receipt, re-read from chain state by rdk (chain mode: the only mode that can be valid)
  const schemaErr = receiptSchemaError(e.receipt);
  if (schemaErr) return { valid: false, mode: "chain", checks, failedCheck: "schema", explain: [schemaErr] };
  let rv;
  try { rv = await verifySettlementReceipt(e.receipt, { client: opts.rdk }); }
  catch (err) { return { valid: false, mode: "chain", checks, failedCheck: "schema", explain: [`receipt could not be verified: ${err instanceof Error ? err.message : String(err)}`] }; }
  for (const k of RDK_CHECKS) checks[k] = rv.checks[k];
  if (rv.reason) explain.push(rv.reason);
  // 2. the withdrawal's leaf and proof hash up to the stated withdrawals root
  checks.withdrawalInBatch = withdrawalProofHolds(e);
  if (!checks.withdrawalInBatch) explain.push("the withdrawal leaf and proof do not hash to the stated withdrawals root");
  // 3. the stated roots are the ones the chain holds for that batch, and the receipt is for the same batch
  try {
    const b = await opts.rdk.rest.getBatch(e.rollupId, e.batchIndex);
    checks.rootsOnChain = hexNo0x(b.withdrawalsRoot) === hexNo0x(e.withdrawalsRoot) && hexNo0x(b.stateRoot) === hexNo0x(e.batch.stateRoot)
      && hexNo0x(e.receipt.stateRoot) === hexNo0x(b.stateRoot) && e.receipt.batchIndex === e.batchIndex && e.receipt.rollupId === e.rollupId && e.receipt.chainId === e.chainId;
  } catch { checks.rootsOnChain = false; }
  if (!checks.rootsOnChain) explain.push("withdrawals root, state root or batch reference differ from what the chain holds");
  const failedCheck = EXIT_CHECKS.find((k) => !checks[k]);
  return { valid: !failedCheck && rv.valid, mode: rv.mode, checks, failedCheck, explain };
}

/** Verify the file, then pay the withdrawal. Anyone can submit; the recipient inside the file is paid. */
export async function claimExit(input: unknown, opts: { rdk: RdkClient; tx: RdkTxClient }) {
  const v = await verifyExit(input, opts);
  if (!v.valid) return { ok: false as const, stage: "verify" as const, verification: v };
  const e = ExitFile.parse(input);
  const batch = await opts.rdk.rest.getBatch(e.rollupId, e.batchIndex);
  if (!isFinalStatus(batch.status)) return { ok: false as const, stage: "not-final" as const, verification: v, error: `batch ${e.batchIndex} is ${batch.status}; withdrawals pay only after the challenge window` };
  try {
    const res = await opts.tx.executeWithdrawal({
      rollupId: e.rollupId, batchIndex: e.batchIndex, withdrawalIndex: BigInt(e.withdrawal.index), recipient: e.withdrawal.recipient,
      denom: e.withdrawal.denom, amount: BigInt(e.withdrawal.amount), proof: e.proof.map((p) => hexToBytes(p)),
    }, { fee: "auto" });
    return { ...txOutcome(res), stage: "execute" as const, verification: v };
  } catch (err) { return { ...thrownOutcome(err), stage: "execute" as const, verification: v }; }
}

/** Flip one hex digit of a JSON document at `pos` (for tamper tests); returns the new text. */
export function flipOneByte(text: string, pos: number): string {
  const c = text[pos] ?? "x";
  const repl = /[0-9a-f]/.test(c) ? (c === "0" ? "1" : "0") : c === "x" ? "y" : "x";
  return text.slice(0, pos) + repl + text.slice(pos + 1);
}

// ---- sealed exit file (closes the Exit Kit gap): the exit file encrypted with ML-KEM-1024 to the withdrawal recipient's registered key ----
export const SEAL_PURPOSE_EXIT = "turnstile/exit/v1";
export const SealedExit = z.object({ v: z.literal(1), kind: z.literal("turnstile/exit-sealed"), chainId: z.string(), rollupId: z.string(), batchIndex: z.number().int(), withdrawalIndex: z.string(), recipient: z.string(), envelope: z.string(),
  note: z.string().optional() });
export type SealedExit = z.infer<typeof SealedExit>;
const exitAad = (rollupId: string, batchIndex: number, withdrawalIndex: string, recipient: string) => new TextEncoder().encode(`${SEAL_PURPOSE_EXIT}|${rollupId}|${batchIndex}|${withdrawalIndex}|${recipient}`);

/** Encrypt an exit file to `mlkemPublicKey` (the recipient's key from the chain KEM registry). Only the key holder can read it; the aad binds it to this withdrawal. */
export function sealExit(e: ExitFile, mlkemPublicKey: Uint8Array): SealedExit {
  const env = seal({ chainId: e.chainId, purpose: SEAL_PURPOSE_EXIT, mode: "mlkem", recipients: [{ mlkemPublicKey }], plaintext: new TextEncoder().encode(JSON.stringify(e)),
    aad: exitAad(e.rollupId, e.batchIndex, e.withdrawal.index, e.withdrawal.recipient) });
  return { v: 1, kind: "turnstile/exit-sealed", chainId: e.chainId, rollupId: e.rollupId, batchIndex: e.batchIndex, withdrawalIndex: e.withdrawal.index, recipient: e.withdrawal.recipient, envelope: envelopeToText(env),
    note: "Encrypted to the recipient's ML-KEM-1024 key. Open and claim with `node scripts/claim.mjs <this file> --role <role>`." };
}
/** Decrypt a sealed exit file with the recipient's seal keys. Throws if the key is not the recipient's or the file was altered. */
export function openExit(input: unknown, keys: SealKeyPair): ExitFile {
  const s = SealedExit.parse(input);
  const plain = open({ chainId: s.chainId, purpose: SEAL_PURPOSE_EXIT, envelope: envelopeFromText(s.envelope), keys, aad: exitAad(s.rollupId, s.batchIndex, s.withdrawalIndex, s.recipient) });
  return ExitFile.parse(JSON.parse(new TextDecoder().decode(plain)));
}
