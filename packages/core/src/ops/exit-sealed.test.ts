import { describe, it, expect } from "vitest";
import { deriveSealKeys } from "@qorechain/qoreseal";
import { sealExit, openExit, withdrawalProofHolds, type ExitFile } from "./exit.ts";

const M1 = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const M2 = "legal winner thank year wave sausage worth useful legal winner thank yellow";
const exit: ExitFile = { v: 1, kind: "turnstile/exit", chainId: "qorechain-diana", rollupId: "turnstile-1", batchIndex: 3, withdrawal: { index: "0", recipient: "qor1xyz", amount: "10000", denom: "uqor" }, proof: [], withdrawalsRoot: "00",
  batch: { stateRoot: "00", submittedAtHeight: 1, inboxStart: 0, inboxEnd: 1 }, receipt: {} as never };
describe("sealed exit file", () => {
  it("opens with the recipient's key and returns the same exit file", () => {
    const k = deriveSealKeys({ mnemonic: M1 });
    const s = sealExit(exit, k.mlkemPublicKey);
    expect(s.envelope).not.toContain("qor1xyz"); // the withdrawal details are not readable without the key
    expect(openExit(s, k)).toEqual(exit); void withdrawalProofHolds;
  });
  it("refuses another key", () => { const s = sealExit(exit, deriveSealKeys({ mnemonic: M1 }).mlkemPublicKey); expect(() => openExit(s, deriveSealKeys({ mnemonic: M2 }))).toThrow(); });
  it("refuses a file moved to another withdrawal (aad binding)", () => {
    const k = deriveSealKeys({ mnemonic: M1 }), s = sealExit(exit, k.mlkemPublicKey);
    expect(() => openExit({ ...s, withdrawalIndex: "1" }, k)).toThrow();
  });
});
