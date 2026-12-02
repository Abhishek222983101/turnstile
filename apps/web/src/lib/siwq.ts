// Sign In With QoreChain (SIWQ v1, docs.qorechain.io/qoresign/spec/siwq-v1) for sellers and buyers.
// The server issues a single-use nonce (stored in Neon, table T-15), renders the SIWQ message, and verifies the signature with
// verifySiwqWithChain: message layout, nonce, domain, expiry, the secp256k1 key controls the address, and the ML-DSA-87 signature
// against the key REGISTERED ON CHAIN for that address. A session is then an HMAC-signed, HttpOnly cookie.
import "server-only";
import { createHmac, randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { createSiwqMessage, parseSiwqMessage, type SiwqSignature } from "@qorechain/qoresign";
import { verifySiwqWithChain } from "@qorechain/qoresign/network";
import { db, sql } from "@turnstile/db";
import { REST_URL } from "@/lib/data";

const CHAIN_ID = "qorechain-diana";
const secret = () => process.env.SESSION_SECRET ?? process.env.DEMO_SALT ?? "turnstile-dev-secret";
const b64u = (b: Buffer) => b.toString("base64url");
export const COOKIE = "ts_session";
export const SESSION_TTL_S = 3600;

export async function issueMessage(address: string, host: string, scheme: string) {
  if (!/^qor1[0-9a-z]{38}$/.test(address)) throw new Error("address must be a qor1 account");
  const nonce = randomBytes(9).toString("base64url").replace(/[^A-Za-z0-9]/g, "a").slice(0, 12);
  const issuedAt = new Date().toISOString().replace(/\.\d+Z$/, "Z"), expirationTime = new Date(Date.now() + 5 * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
  const message = createSiwqMessage({ domain: host, scheme, address, statement: "Sign in to Turnstile. This only proves you control this QoreChain account; it moves no funds.", uri: `${scheme}://${host}`, chainId: CHAIN_ID, nonce, issuedAt, expirationTime });
  await db().execute(sql`insert into idempotency_keys (key, scope, request_hash, response) values (${"siwq:" + nonce}, 'siwq', ${createHash("sha256").update(address).digest()}, ${JSON.stringify({ address, expirationTime, messageHash: createHash('sha256').update(message).digest('hex') })}::jsonb)`);
  return { message, nonce, issuedAt, expirationTime, domain: host };
}

export async function verifySignIn(a: { address: string; message: string; signature: SiwqSignature; host: string }) {
  const parsed = parseSiwqMessage(a.message);
  const row = (await db().execute(sql`delete from idempotency_keys where key=${"siwq:" + parsed.nonce} and scope='siwq' returning response`)).rows[0] as { response: { address: string; messageHash?: string } } | undefined; // single use
  if (!row) throw new Error("unknown or already used nonce");
  if (row.response.address !== a.address) throw new Error("nonce was issued for a different address");
  if (row.response.messageHash !== createHash("sha256").update(a.message).digest("hex")) throw new Error("the message is not the one that was issued"); // exact text only
  const f = await verifySiwqWithChain({ rest: REST_URL, address: a.address, message: a.message, signature: a.signature, domain: a.host, nonce: parsed.nonce, chainId: CHAIN_ID, requirePq: true });
  return { address: f.address, possessionProven: f.possessionProven };
}

export function makeSession(address: string) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_S, body = b64u(Buffer.from(JSON.stringify({ a: address, e: exp })));
  return `${body}.${b64u(createHmac("sha256", secret()).update(body).digest())}`;
}
export function readSession(token?: string): { address: string; exp: number } | undefined {
  if (!token) return undefined;
  const [body, mac] = token.split("."); if (!body || !mac) return undefined;
  const want = createHmac("sha256", secret()).update(body).digest(), got = Buffer.from(mac, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return undefined;
  const j = JSON.parse(Buffer.from(body, "base64url").toString()) as { a: string; e: number };
  return j.e > Date.now() / 1000 ? { address: j.a, exp: j.e } : undefined;
}
