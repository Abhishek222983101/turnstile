// Role key loading. Secrets come from env vars (Railway) or ~/.config/turnstile/<role>.json (local, 0600).
// Nothing here logs or returns a secret except to its caller.
import { readFileSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { qledgerKeypairFromSeed } from "@qorechain/rdk";
import { addressFromPublicKey, deriveClassicalKey } from "@qorechain/qoresign";

export interface RoleKey { role: string; address: string; mnemonic: string; l2Seed?: string }

const keysDir = () => process.env.TURNSTILE_KEYS_DIR ?? path.join(os.homedir(), ".config", "turnstile");
const ENV_PREFIX: Record<string, string> = {
  facilitator: "FACILITATOR", "seller-rating": "SELLER_RATING", "seller-pqready": "SELLER_PQREADY", "seller-oracle": "SELLER_ORACLE",
  "buyer-a": "BUYER_A", "buyer-b": "BUYER_B", "buyer-demo": "BUYER_DEMO",
};

/** Env first (`<PREFIX>_MNEMONIC`, `<PREFIX>_L2_SEED`, `<PREFIX>_ADDRESS`), then the key file. */
export function loadRoleKey(role: string, env: NodeJS.ProcessEnv = process.env): RoleKey {
  const p = ENV_PREFIX[role];
  if (p && env[`${p}_MNEMONIC`]) {
    const mnemonic = env[`${p}_MNEMONIC`]!;
    const ck = deriveClassicalKey({ mnemonic });
    return { role, mnemonic, l2Seed: env[`${p}_L2_SEED`], address: env[`${p}_ADDRESS`] ?? addressFromPublicKey(ck.publicKey, ck.type).bech32 };
  }
  const f = path.join(keysDir(), `${role}.json`);
  if (!existsSync(f)) throw new Error(`no key for role ${role}: set ${p ?? role.toUpperCase()}_MNEMONIC or create ${f}`);
  const k = JSON.parse(readFileSync(f, "utf8")) as { address: string; mnemonic: string; l2Seed?: string };
  return { role, address: k.address, mnemonic: k.mnemonic, l2Seed: k.l2Seed };
}

/** The role's ML-DSA-44 rollup account (needs `l2Seed`). */
export function l2Account(k: RoleKey) {
  if (!k.l2Seed) throw new Error(`role ${k.role} has no l2Seed`);
  const kp = qledgerKeypairFromSeed(k.l2Seed);
  return { ...kp, accountIdHex: Buffer.from(kp.accountId).toString("hex") };
}
