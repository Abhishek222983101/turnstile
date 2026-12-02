// Chain access shared by the operator, watchtower and scripts: read clients, a hybrid-signed (ML-DSA-87)
// tx client built from a mnemonic, and decoded tx failures. Names verified against @qorechain/rdk@0.9.0 types.
import { createRdkClient, signerFromEnv, pqcKeypairFromEnv, decodeRdkTxError, type RestClient, type RdkClient, type RdkTxClient } from "@qorechain/rdk";

export const GAS_PRICE = "0.15uqor";

export interface ChainReader { rdk: RdkClient; rest: RestClient }

export function chainReader(opts: { rest?: string } = {}): ChainReader {
  const rdk = createRdkClient({ network: "testnet", ...(opts.rest ? { endpoints: { rest: opts.rest } } : {}) });
  return { rdk, rest: rdk.rest };
}

/** Hybrid-signed tx client for the account behind `mnemonic` (the mnemonic never leaves this function). */
export async function connectTx(rdk: RdkClient, mnemonic: string): Promise<RdkTxClient> {
  const env = { QORE_MNEMONIC: mnemonic };
  const signer = await signerFromEnv(env);
  if (!signer) throw new Error("no signer from mnemonic");
  const address = (await signer.getAccounts())[0]?.address;
  if (!address) throw new Error("signer has no account");
  const pqc = await pqcKeypairFromEnv(rdk, address, env);
  if (!pqc) throw new Error("no ML-DSA-87 key for account");
  return rdk.connectTx(signer, { gasPrice: GAS_PRICE, pqcKeypair: pqc.keypair, includePqcPublicKey: pqc.includePqcPublicKey });
}

export interface TxLike { code: number; codespace?: string; rawLog?: string; transactionHash: string; height?: number | bigint }
export interface Outcome { ok: boolean; tx: string; height: number; kind?: string; error?: string }

/** `{ok, tx, height, error?, kind?}` from a DeliverTxResponse; the chain's refusal decoded with decodeRdkTxError. */
export function txOutcome(res: TxLike): Outcome {
  const base = { tx: res.transactionHash, height: Number(res.height ?? 0) };
  if (res.code === 0) return { ok: true, ...base };
  const d = decodeRdkTxError({ code: res.code, codespace: res.codespace ?? "", rawLog: res.rawLog });
  return { ok: false, ...base, kind: (d as { kind?: string }).kind, error: d.message };
}

/** Same, for a thrown broadcast error (simulation refused, RPC down, ...). */
export function thrownOutcome(e: unknown): Outcome {
  const msg = e instanceof Error ? e.message : String(e);
  const kind = /already executed/i.test(msg) ? "withdrawal_already_done" : undefined;
  const tx = (/\btx ([0-9A-Fa-f]{64})\b/.exec(msg)?.[1] ?? "").toUpperCase(); // a chain-refused tx still has a hash
  return { ok: false, tx, height: 0, kind, error: (msg.split("\n")[0] ?? "").slice(0, 300) };
}

export const hexNo0x = (s: string) => s.replace(/^0x/, "").toLowerCase();
export const isFinalStatus = (s: string) => /^final/i.test(s);
export const isRejectedStatus = (s: string) => /reject/i.test(s);

/** The tx hash of `MsgSubmitBatch` for (rollupId, batchIndex), found by tx search at its submit height; undefined if not found. */
export async function findBatchTx(rdk: RdkClient, height: number, rollupId: string, batchIndex: number): Promise<string | undefined> {
  const res = await fetch(`${rdk.network.endpoints.rest}/cosmos/tx/v1beta1/txs?query=${encodeURIComponent(`tx.height=${height}`)}&limit=100`);
  if (!res.ok) return undefined;
  const j = (await res.json()) as { tx_responses?: { txhash: string; code: number; tx: { body: { messages: Record<string, unknown>[] } } }[] };
  for (const t of j.tx_responses ?? []) {
    if (t.code !== 0) continue;
    if (t.tx.body.messages.some((m) => String(m["@type"]).endsWith("MsgSubmitBatch") && m["rollup_id"] === rollupId && String(m.batch_index) === String(batchIndex))) return t.txhash;
  }
  return undefined;
}
