// Payment-side chain helpers shared by facilitator, sellers and buyer: REST client, hybrid L1 tx client, signing identities.
import { createRdkClient, signerFromEnv, pqcKeypairFromEnv, RestClient, type RdkTxClient } from "@qorechain/rdk";
import { deriveCanonicalPqKey, deriveClassicalKey, type ClassicalKey } from "@qorechain/qoresign";
import { deriveSealKeys } from "@qorechain/qoreseal";
import type { RoleKey } from "./keys.ts";

export const CHAIN_ID = "qorechain-diana" as const;
export const X402_NETWORK = "cosmos:qorechain-diana" as const;
export const ASSET = "uqor" as const;

export const rdkClient = () => createRdkClient({ network: "testnet" });
export const restClient = (url?: string) => new RestClient(url ?? rdkClient().network.endpoints.rest);

/** Hybrid (secp256k1 + ML-DSA-87) L1 signing client for a role. Gas price 0.15uqor. */
export async function connectRoleTx(k: RoleKey): Promise<RdkTxClient> {
  const rdk = rdkClient();
  const env = { QORE_MNEMONIC: k.mnemonic };
  const signer = await signerFromEnv(env);
  if (!signer) throw new Error(`no signer for role ${k.role}`);
  const pqc = await pqcKeypairFromEnv(rdk, k.address, env);
  if (!pqc) throw new Error(`no ML-DSA-87 key for role ${k.role}`);
  return rdk.connectTx(signer, { gasPrice: "0.15uqor", pqcKeypair: pqc.keypair, includePqcPublicKey: pqc.includePqcPublicKey });
}

/** QoreSign identity (message signatures): the canonical ML-DSA-87 key registered on chain + classical key. */
export function messageSigner(k: RoleKey): { signer: string; classicalKey: ClassicalKey; pqKey: ReturnType<typeof deriveCanonicalPqKey> } {
  return {
    signer: k.address,
    classicalKey: deriveClassicalKey({ mnemonic: k.mnemonic }),
    pqKey: deriveCanonicalPqKey({ mnemonic: k.mnemonic, address: k.address }),
  };
}

/** QoreSeal ML-KEM-1024 keys of a role (index 0), the ones registered in the chain registry. */
export const sealKeys = (k: RoleKey) => deriveSealKeys({ mnemonic: k.mnemonic });
