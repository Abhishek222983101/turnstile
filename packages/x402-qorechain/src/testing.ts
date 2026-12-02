// Test helpers: real ML-DSA keys (QoreSign ML-DSA-87 identities, qledger ML-DSA-44 accounts). No chain access.
import { addressFromPublicKey, deriveCanonicalPqKey, deriveClassicalKey } from "@qorechain/qoresign";
import { qledgerKeypairFromSeed } from "@qorechain/rdk";
import type { MessageSigner } from "./quote.ts";
import { pinnedVerifier } from "./quote.ts";

const MN = (n: number) => ["abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
  "legal winner thank year wave sausage worth useful legal winner thank yellow",
  "letter advice cage absurd amount doctor acoustic avoid letter advice cage above"][n]!;

export function testIdentity(n: number) {
  const mnemonic = MN(n);
  const classicalKey = deriveClassicalKey({ mnemonic });
  const address = addressFromPublicKey(classicalKey.publicKey, classicalKey.type).bech32;
  const pqKey = deriveCanonicalPqKey({ mnemonic, address });
  const who: MessageSigner = { signer: address, classicalKey, pqKey };
  return { mnemonic, address, who, pqPublicKey: pqKey.publicKey, verifier: pinnedVerifier(pqKey.publicKey) };
}
export function testAccount(n: number) {
  const kp = qledgerKeypairFromSeed(String(n).repeat(64).slice(0, 64).replace(/./g, (_c, i) => ((n + i) % 16).toString(16)));
  return { ...kp, accountIdHex: Buffer.from(kp.accountId).toString("hex") };
}
