// The three seller APIs' data, computed from LIVE QoreChain REST (nothing canned). Each function takes a narrow
// reader so tests can feed recorded responses; services/sellers/src/index.ts passes the real RestClient.
import type { RestClient, BatchView, RollupView, AnchorView } from "@qorechain/rdk";
import { fetchPqKeyStatus, fetchEvmWindow } from "@qorechain/qoresign/network";
import { fetchKemKey } from "@qorechain/qoreseal/network";

export class NotFound extends Error {}

export interface RollupReader {
  getRollup(id: string): Promise<RollupView>;
  listBatches(id: string): Promise<BatchView[]>;
  getAnchors(layerId: string): Promise<AnchorView[]>;
  getSubmitterBond(id: string, who: string): Promise<{ amount: string; pending: number }>;
  getLatestHeight(): Promise<number>;
}
export type Rating = ReturnType<typeof scoreRollup>;

const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]!; };

/** Pure scoring: 100 minus documented deductions; every deduction is returned as a reason. */
export function scoreRollup(f: {
  rollup: RollupView; batches: BatchView[]; anchors: number; bondUqor: bigint | null; minBondUqor: bigint; watched: boolean | null; headHeight: number; nowS: number;
}) {
  const reasons: { points: number; text: string }[] = [];
  const dock = (points: number, text: string) => reasons.push({ points: -points, text });
  const { rollup: r, batches: bs } = f;
  const final = bs.filter((b) => /final/i.test(b.status)).length;
  const bad = bs.filter((b) => /challenge|reject|revert/i.test(b.status));
  const times = bs.map((b) => b.submittedTime).filter((t) => t > 0).sort((a, b) => a - b);
  const gaps = times.slice(1).map((t, i) => t - times[i]!);
  const cadenceS = median(gaps);
  const lastBatchAgeS = times.length ? f.nowS - times[times.length - 1]! : null;
  const anchoredRatio = bs.length ? Math.min(1, f.anchors / bs.length) : null;

  if (!/active/i.test(r.status)) dock(40, `rollup status is "${r.status}", not active`);
  if (!bs.length) dock(20, "no settlement batches yet: nothing to rate on history");
  if (anchoredRatio !== null && anchoredRatio < 1) dock(Math.round(20 * (1 - anchoredRatio)), `${f.anchors} of ${bs.length} batches are anchored on the Main Chain`);
  if (bad.length) dock(Math.min(40, 15 * bad.length), `${bad.length} batch(es) challenged or rejected`);
  if (f.bondUqor !== null && f.bondUqor < f.minBondUqor) dock(15, `submitter bond ${f.bondUqor} uqor is below the network minimum ${f.minBondUqor}`);
  if (f.bondUqor === null) dock(5, "submitter bond could not be read");
  if ((r.challengeWindowSec ?? 0) > 0 && (r.challengeWindowSec ?? 0) < 3600) dock(10, `challenge window ${r.challengeWindowSec}s is shorter than 3600s`);
  if (r.executionVm !== "qledger-v1") dock(5, "execution is not re-executed by the chain (not qledger-v1)");
  if (r.sequencing !== "based") dock(5, "sequencing is not based (a single sequencer can censor)");
  if (f.watched === false) dock(10, "no independent watchtower is known to replay this rollup");
  if (lastBatchAgeS !== null && lastBatchAgeS > 86_400) dock(10, `last batch is ${Math.round(lastBatchAgeS / 3600)} h old`);
  const score = Math.max(0, Math.min(100, 100 + reasons.reduce((a, x) => a + x.points, 0)));
  return {
    rollupId: r.rollupId, score, grade: score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 40 ? "D" : "E",
    reasons: reasons.length ? reasons : [{ points: 0, text: "no deductions: active, anchored, bonded, watched" }],
    facts: {
      status: r.status, executionVm: r.executionVm || null, sequencing: r.sequencing || null, creator: r.creator, challengeWindowSec: r.challengeWindowSec ?? null,
      challengeBondUqor: r.challengeBond ?? null, depositPoolUqor: r.depositPool, escrowUqor: r.escrowBalance,
      batches: { total: bs.length, finalized: final, challengedOrRejected: bad.length, anchored: f.anchors, anchoredRatio, medianCadenceS: cadenceS, lastBatchAgeS },
      submitterBondUqor: f.bondUqor === null ? null : f.bondUqor.toString(), minSubmitterBondUqor: f.minBondUqor.toString(), independentWatchtower: f.watched,
    },
    source: { chain: "qorechain-diana", headHeight: f.headHeight, asOf: f.nowS },
  };
}

export async function rateRollup(rd: RollupReader, rollupId: string, o: { minBondUqor: bigint; watched: (id: string) => Promise<boolean | null>; nowS?: number }) {
  let rollup: RollupView;
  try { rollup = await rd.getRollup(rollupId); } catch (e) { if (/404|not found/i.test((e as Error).message)) throw new NotFound(`rollup ${rollupId} not found`); throw e; }
  const [batches, anchors, bond, head, watched] = await Promise.all([
    rd.listBatches(rollupId).catch(() => [] as BatchView[]),
    rd.getAnchors(rollup.layerId).catch(() => [] as AnchorView[]),
    rd.getSubmitterBond(rollupId, rollup.creator).then((b) => BigInt(b.amount)).catch(() => null),
    rd.getLatestHeight().catch(() => 0),
    o.watched(rollupId).catch(() => null),
  ]);
  return scoreRollup({ rollup, batches, anchors: anchors.length, bondUqor: bond, minBondUqor: o.minBondUqor, watched, headHeight: head, nowS: o.nowS ?? Math.floor(Date.now() / 1000) });
}
export const restReader = (rest: RestClient): RollupReader => rest;

// ── PQ readiness ──
const PQC_EXT = "/qorechain.pqc.v1.PQCHybridSignature";
export async function pqReadiness(rest: RestClient, restUrl: string, address: string, nowS = Math.floor(Date.now() / 1000)) {
  const [key, kem, evm, txs] = await Promise.all([
    fetchPqKeyStatus({ rest: restUrl, address }),
    fetchKemKey({ rest: restUrl, address }),
    fetchEvmWindow({ rest: restUrl, address }).catch(() => undefined),
    rest.searchTxs(`message.sender='${address}'`, { pageLimit: 20, maxPages: 1 }).catch(() => [] as Record<string, unknown>[]),
  ]);
  const recent = txs.slice(-20);
  const hybrid = recent.filter((t) => ((t as { tx?: { body?: { extension_options?: { "@type"?: string }[] } } }).tx?.body?.extension_options ?? []).some((e) => e["@type"] === PQC_EXT)).length;
  const classical = recent.length - hybrid;
  const rec: string[] = [];
  if (!key.registered) rec.push("Register an ML-DSA-87 key (MsgRegisterPQCKeyV2): until then every signature is quantum-forgeable.");
  else if (key.keyType !== "hybrid") rec.push(`Key type is ${key.keyType}; hybrid (secp256k1 + ML-DSA-87) is the network default.`);
  if (key.registered && key.possessionProven === false) rec.push("The registered key has no proof of possession; re-register with MsgRegisterPQCKeyV2.");
  if (!kem.registered) rec.push("Register an ML-KEM-1024 key (MsgRegisterKEMKey) so others can seal data to you (harvest-now-decrypt-later).");
  if (classical > 0 && recent.length) rec.push(`${classical} of the last ${recent.length} transactions carried no ML-DSA-87 layer.`);
  if (evm?.live) rec.push("An EVM authorization window is open: EVM-lane transactions are classical-only while it lasts.");
  const checks = [key.registered, key.keyType === "hybrid", !!kem.registered, recent.length === 0 || classical === 0];
  const score = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  return {
    address, readiness: score, label: score === 100 ? "quantum-ready" : score >= 50 ? "partly ready" : "exposed",
    pqKey: { registered: key.registered, algorithmId: key.algorithmId ?? null, keyType: key.keyType ?? null, possessionProven: key.possessionProven ?? null, publicKeyBytes: key.publicKey?.length ?? 0 },
    kemKey: { registered: kem.registered, algorithm: kem.algorithmName ?? null, registeredHeight: kem.registeredHeight?.toString() ?? null },
    evmWindow: evm ? { found: evm.found, live: evm.live, remainingBlocks: evm.remainingBlocks.toString(), remainingTxs: evm.remainingTxs.toString() } : null,
    recentTransactions: { sampled: recent.length, hybrid, classicalOrUnprotected: classical },
    recommendations: rec.length ? rec : ["No action needed: hybrid key, KEM key registered, recent transactions protected."],
    source: { chain: "qorechain-diana", asOf: nowS },
  };
}

// ── oracle ──
export const ORACLE_QUERIES = ["params", "height", "rollups", "rollup/<id>", "batches/<id>", "inbox/<id>", "anchors/<id>", "balance/<qor1>", "pqc/<qor1>"] as const;
export async function oracle(rest: RestClient, query: string) {
  const [kind, arg] = query.split("/", 2) as [string, string | undefined];
  const need = () => { if (!arg) throw new NotFound(`query "${kind}" needs an argument: ${kind}/<value>`); return arg; };
  const out = async (data: unknown) => ({ query, data, source: { chain: "qorechain-diana", asOf: Math.floor(Date.now() / 1000) } });
  const safe = <T>(p: Promise<T>) => p.catch((e) => { if (/404|not found/i.test((e as Error).message)) throw new NotFound(`${query} not found`); throw e; });
  switch (kind) {
    case "params": return out(await rest.getParams());
    case "height": return out({ latestHeight: await rest.getLatestHeight() });
    case "rollups": return out((await rest.listRollups()).map((r) => ({ rollupId: r.rollupId, status: r.status, executionVm: r.executionVm, sequencing: r.sequencing, creator: r.creator })));
    case "rollup": return out(await safe(rest.getRollup(need())));
    case "batches": return out(await safe(rest.listBatches(need())));
    case "inbox": return out(await safe(rest.getInbox(need())));
    case "anchors": { const a = await safe(rest.getAnchors(need())); return out(a.map(({ pqcSignature: _s, compressedStateProof: _c, ...x }) => x)); }
    case "balance": return out({ address: need(), balances: await rest.getAllBalances(need()) });
    case "pqc": { const a = await safe(rest.getPqcAccount(need())); return out({ address: a.address, algorithmName: a.algorithmName, publicKeyBytes: a.publicKey.length / 2 }); }
    default: throw new NotFound(`unknown oracle query "${kind}". Try: ${ORACLE_QUERIES.join(", ")}`);
  }
}
