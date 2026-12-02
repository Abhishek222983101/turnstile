// P3.2 — the challenge path. Pure part: from a replay that disagrees with a batch, build the fraud proof and decide it locally
// with checkQledgerFraud (the chain's own decision procedure). Nothing is sent unless that returns true. This module never uses
// transitionRootValidator (known buggy) and shares no code with the operator's batching logic.
import { buildQledgerFraudProof, checkQledgerFraud, bytesToHex, EMPTY_INBOX_ACC, type BatchView, type QledgerResult } from "@qorechain/rdk";
import type { BatchReplay } from "@turnstile/core/replay";

export interface FraudCase { fraud: boolean; proof: Uint8Array; honest: QledgerResult; proofHashHex: string }

export function claimOf(b: Pick<BatchView, "inboxStart" | "inboxEnd" | "dataHash" | "prevStateRoot" | "stateRoot" | "withdrawalsRoot">) {
  return { inboxStart: b.inboxStart, inboxEnd: b.inboxEnd, dataHash: b.dataHash, prevStateRoot: b.prevStateRoot, stateRoot: b.stateRoot, withdrawalsRoot: b.withdrawalsRoot ?? "" };
}

/** Build the proof from the replay's parent state + inbox entries and check it as the chain would. Throws if the proof cannot decide. */
export function buildFraudCase(env: { chainId: string; rollupId: string }, batch: BatchView, r: Pick<BatchReplay, "parent" | "accFrom" | "entries">): FraudCase {
  const { proof, honest } = buildQledgerFraudProof(env, r.parent, r.accFrom || EMPTY_INBOX_ACC, r.entries);
  const fraud = checkQledgerFraud(env, claimOf(batch), proof);
  return { fraud, proof, honest, proofHashHex: bytesToHex(proof) };
}
