import { describe, expect, it } from "vitest";
import { loadEnv, redact } from "./env.ts";

describe("env", () => {
  it("applies chain defaults", () => {
    const e = loadEnv([], {});
    expect(e.QORE_CHAIN_ID).toBe("qorechain-diana");
    expect(e.ROLLUP_ID).toBe("turnstile-1");
  });
  it("fails closed when a required secret is missing", () => {
    expect(() => loadEnv(["OPERATOR_MNEMONIC"], {})).toThrow(/OPERATOR_MNEMONIC/);
  });
  it("redacts secrets from text", () => {
    const src = { OPERATOR_MNEMONIC: "abandon ability able about above" };
    expect(redact("boom abandon ability able about above", src)).toBe("boom <OPERATOR_MNEMONIC>");
  });
});
