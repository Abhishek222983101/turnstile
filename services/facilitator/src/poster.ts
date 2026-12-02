// The facilitator's L1 side: MsgPostRollupData from its own hybrid-signed account. One post at a time
// (the facilitator class serialises); a sequence mismatch is retried once after a short wait.
import { decodeRdkTxError, type RdkTxClient, type RestClient } from "@qorechain/rdk";
import { PostError, type Poster, type PostResult } from "@turnstile/x402-qorechain";

interface Ev { type: string; attributes: readonly { key: string; value: string }[] }
const attr = (events: readonly Ev[], type: string, key: string) => events.find((e) => e.type === type)?.attributes.find((a) => a.key === key)?.value;

export class RdkPoster implements Poster {
  lastHeight = 0;
  constructor(private tx: RdkTxClient, readonly address: string, private rollupId: string, private rest: RestClient) {}

  async balanceUqor(): Promise<bigint> { return BigInt(await this.rest.getBalance(this.address)); }

  async post(data: Uint8Array): Promise<PostResult> {
    const t0 = Date.now();
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await this.tx.postRollupData({ rollupId: this.rollupId, data }, { fee: "auto" });
        if (res.code !== 0) {
          const d = decodeRdkTxError({ code: res.code, codespace: (res as { codespace?: string }).codespace ?? "", rawLog: res.rawLog });
          throw new PostError(`chain refused post (tx ${res.transactionHash}): ${d.message}`, false);
        }
        const events = res.events as readonly Ev[];
        const seq = attr(events, "rdk_data_posted", "sequence"), acc = attr(events, "rdk_data_posted", "inbox_acc");
        if (!seq || !acc) throw new PostError(`tx ${res.transactionHash} included but carries no rdk_data_posted event`, false);
        const dataFee = BigInt((attr(events, "rdk_data_posted", "fee") ?? "0uqor").replace(/uqor$/, ""));
        const gasFee = BigInt((attr(events, "tx", "fee") ?? "0uqor").replace(/uqor$/, "")); // tx event carries the gas fee
        this.lastHeight = Number(res.height);
        return { txHash: res.transactionHash, height: Number(res.height), seq: Number(seq), inboxAcc: acc, poster: this.address, feeUqor: (dataFee + gasFee).toString(),
          gasUsed: Number(res.gasUsed), ms: Date.now() - t0 };
      } catch (e) {
        if (e instanceof PostError) throw e;
        const msg = (e as Error).message ?? String(e);
        if (attempt === 0 && /sequence/i.test(msg)) { await new Promise((r) => setTimeout(r, 1500)); continue; }
        throw new PostError(msg.split("\n")[0]!.slice(0, 300), /timeout|ECONN|fetch failed|503|502/i.test(msg));
      }
    }
  }
}
