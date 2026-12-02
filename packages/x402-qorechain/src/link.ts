// D-19 buyer link: a QoreSign ML-DSA-87 message from the buyer's qor1 account naming one rollup account.
// It lets the seller seal answers to the KEM key of that qor1 (read from the chain registry), and stops anyone
// claiming somebody else's rollup account (TH-27).
import { signMessage, type MessageSignature } from "@qorechain/qoresign";
import { LinkText, b64, unb64 } from "@turnstile/core";
import type { MessageSigner, MessageVerifier } from "./quote.ts";

export const signLink = (who: MessageSigner, chainId: string, rollupId: string, accountId: string): string =>
  b64(new TextEncoder().encode(JSON.stringify(signMessage({
    chainId, signer: who.signer, data: LinkText(chainId, rollupId, accountId), classicalKey: who.classicalKey, pqKey: who.pqKey,
  }))));

export const parseLink = (s: string): MessageSignature => JSON.parse(new TextDecoder().decode(unb64(s)));

/** True when `link` is a valid signature by `buyer` over the link text for `accountId`. Never throws. */
export async function verifyLink(a: { verify: MessageVerifier; chainId: string; rollupId: string; buyer: string; accountId: string; link: string }): Promise<boolean> {
  try {
    await a.verify({ chainId: a.chainId, signer: a.buyer, data: LinkText(a.chainId, a.rollupId, a.accountId), signature: parseLink(a.link) });
    return true;
  } catch { return false; }
}
