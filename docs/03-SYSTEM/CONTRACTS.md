---
doc: contracts
purpose: Paste-ready TypeScript (zod 4) types shared across packages. The code's copy lives in packages/core/src/schemas/*.ts and must match this file. TRD §10 is normative for meaning; this file is normative for shape.
status: active
last_updated: 2026-12-02
reads_with: [TRD.md, API.md, DATA-MODEL.md, CANON.md]
---
# Shared contracts (packages/core/src/schemas)

> Conventions: amounts are **uqor decimal strings** on the wire, `bigint` in code · account ids are **64-char lower-case hex** (32 bytes) · `qor1…` addresses pass rdk `isCanonicalQorAddress` · bytes on the wire are **base64** unless the name ends in `Hex` · timestamps are unix seconds (wire) / `timestamptz` (DB).
> Library types are imported, never re-declared: `PaymentRequired`, `PaymentRequirements`, `PaymentPayload`, `VerifyResponse`, `SettleResponse`, `SupportedResponse` from `@x402/core/types`; `QledgerTx`, `SettlementReceipt`, `BatchView` from `@qorechain/rdk`; `MessageSignature` from `@qorechain/qoresign`. Our zod schemas validate the **`extra` and `payload` parts** we own.

## 1. Primitives (`primitives.ts`)
```ts
import { z } from "zod";
import { isCanonicalQorAddress } from "@qorechain/rdk";

export const Uqor = z.string().regex(/^[0-9]{1,20}$/, "uqor decimal string");
export const Hex32 = z.string().regex(/^[0-9a-f]{64}$/, "32-byte lower-case hex");
export const B64 = z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/, "base64");
export const QorAddress = z.string().refine(isCanonicalQorAddress, "canonical qor1 address");
export const UnixS = z.number().int().nonnegative();
export const Network = z.literal("cosmos:qorechain-diana");
export const ChainId = z.literal("qorechain-diana");
export const RollupId = z.literal("turnstile-1"); // read from ROLLUP_ID; literal for the hackathon deployment
export const SchemeWire = z.enum(["exact", "batch-settlement"]);
export const SchemeDb = z.enum(["exact", "batch_settlement"]); // Postgres enum `scheme`
export const schemeToDb = (s: z.infer<typeof SchemeWire>) => (s === "exact" ? "exact" : "batch_settlement") as const;
```

## 2. `PaymentRequirements.extra` (`requirements.ts`) — TRD §10.3
```ts
export const SessionTerms = z.object({
  creditLimit: Uqor,          // seller's max unredeemed exposure
  redeemEvery: Uqor,          // redeem when unredeemed ≥ this
  sessionTtl: z.number().int().positive(), // seconds
});

export const QuoteExtra = z.object({
  rollupId: RollupId,
  chainId: ChainId,
  quoteId: z.string().uuid(),          // uuid v7
  requestHash: Hex32,                  // sha256(method‖path‖query‖sha256(body))
  payer: Hex32.optional(),
  nonce: z.string().regex(/^[0-9]+$/).optional(), // exact only
  facilitator: z.string().url(),
  facilitatorFee: Uqor,                // included in amount
  sealTo: z.literal("registry"),
  seller: QorAddress,                  // signer of quoteSig
  quoteSig: B64,                       // base64(JSON.stringify(MessageSignature))
  expiresAt: UnixS,
  session: SessionTerms.optional(),    // batch-settlement only
});

/** Exactly the bytes QoreSign signs (TRD §10.3). Keys sorted, no whitespace. */
export const QuoteSigned = z.object({
  quoteId: z.string(), requestHash: Hex32, scheme: SchemeWire, network: Network,
  amount: Uqor, asset: z.literal("uqor"), payTo: Hex32, maxTimeoutSeconds: z.number().int(),
  expiresAt: UnixS, rollupId: RollupId,
});
export const canonicalJson = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
```
Sign: `signMessage({ chainId, signer: seller, data: canonicalJson(q), classicalKey, pqKey })` (`@qorechain/qoresign@0.2.0`). Verify: `verifyMessageWithChain({ rest, chainId, signer: seller, data, signature, requirePq: true })` → throws on failure.

## 3. `exact` payload (`exact.ts`) — TRD §10.4
```ts
export const LinkText = (chainId: string, rollupId: string, accountIdHex: string) =>
  `turnstile/link/v1\n${chainId}\n${rollupId}\n${accountIdHex}`; // D-19

export const ExactPayload = z.object({
  tx: B64,                        // encodeQledgerTx(signQledgerTx({...}))  (3,783 B decoded)
  payer: Hex32,                   // qledgerAccountId(publicKey)
  nonce: z.string().regex(/^[0-9]+$/),
  buyer: QorAddress,              // owner of the registry ML-KEM key (D-19)
  link: B64.optional(),           // base64(JSON MessageSignature over LinkText); first use only
});
export const paymentIdOf = (txBytes: Uint8Array) => sha256Hex(txBytes); // stable: signing is deterministic
```
`PAYMENT-SIGNATURE` = base64(JSON `PaymentPayload` with `payload: ExactPayload`, `accepted: PaymentRequirements`).

## 4. `batch-settlement` (`session.ts`) — TRD §10.6
```ts
export const SessionOpenRequest = z.object({   // POST /v1/session (seller)
  payer: Hex32,                 // buyer main L2 account
  sessionAccount: Hex32,        // fresh ML-DSA-44 account (seed from buyer seed + index)
  fundingTx: B64,               // transfer payer → sessionAccount (posted via facilitator)
  buyer: QorAddress,
  link: B64,                    // LinkText(sessionAccount) signed by buyer (D-19)
  quoteId: z.string().uuid(),
});
export const SessionOpenResponse = z.object({
  sessionId: z.string().uuid(), sessionAccount: Hex32, epoch: z.number().int().nonnegative(),
  epochNonce: z.string(), terms: SessionTerms, status: z.enum(["opening", "open"]),
});
export const VoucherPayload = z.object({        // PaymentPayload.payload for batch-settlement
  sessionId: z.string().uuid(),
  epoch: z.number().int().nonnegative(),
  voucher: B64,                 // transfer sessionAccount → payTo at epochNonce, amount = cumulative
  cumulative: Uqor,             // must equal previous cumulative + price
  buyer: QorAddress,
});
export const SessionState = z.object({          // API-06
  sessionId: z.string().uuid(), seller: z.string(), payer: Hex32, sessionAccount: Hex32,
  creditLimit: Uqor, redeemEvery: Uqor, epoch: z.number().int(), cumulative: Uqor, redeemed: Uqor,
  calls: z.number().int(), status: z.enum(["opening", "open", "redeeming", "closed", "blocked"]),
  redemptions: z.array(z.object({ epoch: z.number().int(), amount: Uqor, postTx: z.string(), status: z.string() })),
  equivocations: z.array(z.object({ voucherA: B64, voucherB: B64 })),
});
```
Seller voucher check, in order: decode + `verifyQledgerTx` · `from == sessionAccount` · `nonce == epochNonce` · `to == payTo` · `amount == cumulative == prev + price` · `cumulative ≤ balance(sessionAccount)` · `cumulative − redeemed ≤ creditLimit`. Two valid vouchers at one nonce with different bytes → store both, status `blocked`.

## 5. `PAYMENT-RESPONSE` (`response.ts`) — TRD §10.4
```ts
export const PaymentResponseExtra = z.object({
  paymentId: Hex32, quoteId: z.string().uuid(), answerHash: Hex32,
  inboxSeq: z.string().optional(), batchIndex: z.number().int().optional(),
  responseSig: B64,             // seller MessageSignature over canonicalJson({paymentId, quoteId, answerHash, transaction})
});
export const SealedBody = z.object({
  envelope: z.string().startsWith("qoreseal:"), // envelopeToText(seal(...))
  answerHash: Hex32,            // sha256(plaintext)
  mimeType: z.string(),
});
export const answerAad = (quoteId: string, requestHash: string, paymentId: string) =>
  sha256(utf8(`${quoteId}`), hexToBytes(requestHash), hexToBytes(paymentId)); // concat then sha256
export const SEAL_PURPOSE_ANSWER = "turnstile/answer/v1";
export const SEAL_PURPOSE_USAGE = "turnstile/usage/v1";
```
Seal: `seal({ chainId, purpose: SEAL_PURPOSE_ANSWER, mode: "mlkem", recipients: [{ mlkemPublicKey }], plaintext, aad })` with `mlkemPublicKey = await fetchMlkemPublicKey({ rest, address: buyer })`. Open: `open({ chainId, purpose, envelope: envelopeFromText(text), keys: deriveSealKeys({ mnemonic }), aad })`.

## 6. Receipts (`receipt.ts`) — TRD §10.9
```ts
export const PaymentReceipt = z.object({
  v: z.literal(1),
  paymentId: Hex32, quoteId: z.string().uuid(), requestHash: Hex32, answerHash: Hex32,
  payer: Hex32, payTo: Hex32, amount: Uqor, nonce: z.string(),
  postTx: z.string(), postHeight: z.number().int(), inboxSeq: z.string(),
  batchIndex: z.number().int(), batchReceipt: z.unknown(), // rdk SettlementReceipt (validated by receiptSchemaError)
  responseSig: B64,
});
export const VerifyResult = z.object({            // API-08
  valid: z.boolean(), mode: z.enum(["chain", "signature-only"]),
  checks: z.object({ anchorSignature: z.boolean(), batchRoot: z.boolean(), rollupLayer: z.boolean(),
    chainId: z.boolean(), paymentIncluded: z.boolean(), responseSignature: z.boolean() }),
  failedCheck: z.string().optional(), explain: z.array(z.string()),
});
```
Batch receipt: `buildSettlementReceipt(rdkClient, rollupId, batchIndex)`; verify: `verifySettlementReceipt(receipt, { client })` (only `chain` mode can return `valid: true`).

## 7. Chain ↔ DB status mapping (`status.ts`)
| Source | Value | DB enum value |
|---|---|---|
| rdk `BatchStatus` | `submitted` / `challenged` / `finalized` / `rejected` | `batch_status`: `submitted` / `challenged` / `final` / `reverted` |
| replay result | tx applied | `payment_status` `batched` |
| replay result | tx skipped (nonce/balance) | `payment_status` `skipped` |
| batch final (`isBatchFinal`) + withdrawal in root | — | `withdrawal_status` `claimable` |

## 8. Errors (`errors.ts`)
```ts
export const InvalidReason = z.enum([
  "unsupported_scheme", "unsupported_network", "quote_mismatch", "quote_expired", "quote_used",
  "invalid_payload", "invalid_signature", "payer_mismatch", "recipient_mismatch", "amount_mismatch",
  "nonce_mismatch", "insufficient_funds", "duplicate_payment", "payer_blocked",
  "buyer_unlinked", "buyer_no_kem_key",
  // batch-settlement only
  "voucher_not_cumulative", "credit_exceeded", "session_closed", "equivocation",
]);
export const ApiError = z.object({ error: z.object({ code: z.string(), message: z.string(), details: z.record(z.string(), z.unknown()).optional() }) });
```

## 9. Read API shapes (`api.ts`) — API-01..12
Use the JSON in API.md as fixtures (`apps/web/src/fixtures/*.json`) until P5.2 lands; every route handler validates its output with the matching schema in `api.ts` (`StatusResponse`, `RollupResponse`, `BatchItem`, `BatchDetail`, `PaymentItem`, `SessionState`, `ReceiptResponse`, `VerifyResult`, `SellerCatalogue`, `WatchEvent`, `ProofItem`, `DemoPayResponse`), and a zod test asserts every fixture parses.

## 10. SDK calls used (verified in installed types, 2 Dec 2026)
| Need | Call | Package |
|---|---|---|
| L2 key | `qledgerKeypairFromSeed(seed) → {publicKey, secretKey, accountId}` | rdk 0.9.0 |
| sign payment | `signQledgerTx({chainId, rollupId, secretKey, publicKey, nonce, amount, to? \| recipient?})` → `encodeQledgerTx` | rdk |
| verify payment | `decodeQledgerTx(bytes)`, `verifyQledgerTx(tx, chainId, rollupId)`, `qledgerAccountId(pk)` | rdk |
| replay | `fetchQledgerEntries(rest, {chainId, rollupId, from, to, accFrom})` → `executeQledger({chainId, rollupId}, ledger, entries)`; `new QledgerLedger()` `.get/.set/.root/.clone` | rdk |
| batch | `planQledgerBatch(rest, {chainId, rollupId, submitter, ledger, inclusionMargin?})` → `tx.submitBatch(plan.input, {anchor: "require"})` | rdk |
| withdraw | `qledgerWithdrawalProof(chainId, rollupId, withdrawals, i)` → `tx.executeWithdrawal(...)` | rdk |
| fraud | `buildQledgerFraudProof(env, parentLedger, accFrom, entries)`, `checkQledgerFraud(env, claim, proof)`, `fraudProofForBatch(client, rollupId, batch)` → `tx.challengeBatch(...)` | rdk |
| post | `tx.postRollupData({rollupId, data})` | rdk |
| L1 bank send (hybrid) | `tx.broadcast(msgs, {fee: "auto", memo})` (untyped; required once a PQC key is registered) | rdk |
| KEM register | `tx.registerKemKey({publicKey})` | rdk |
| KEM lookup | `fetchMlkemPublicKey({rest, address})`, `fetchKemKey({rest, address})` | qoreseal 0.1.0 |
| seal / open | `seal(SealArgs)`, `open(OpenArgs)`, `envelopeToText`, `envelopeFromText`, `deriveSealKeys({mnemonic})`, `envelopeSize` | qoreseal |
| quote / link sign | `signMessage`, `verifyMessageWithChain`, `signSiwq`, `verifySiwqWithChain` | qoresign 0.2.0 |
| x402 interfaces | `SchemeNetworkClient`, `SchemeNetworkServer`, `SchemeNetworkFacilitator`, `x402Client`, `x402ResourceServer`, `x402HTTPResourceServer`, `HTTPFacilitatorClient` | `@x402/core` 2.33.0 (`/client`, `/server`, `/facilitator`, `/http`, `/types`) |

## Added 3 Dec 2026 (QoreChain EVM, chain id 9800)
| Contract | Address | Purpose |
|---|---|---|
| `AgentSpendCap` | `0x16c2cb5600d37195C88fde5327771652b1d02dFd` (deploy tx `0x0781630b…abdac3`) | Per-agent limits: `setPolicy(agent, perCall, daily, expiresAt, sellers[])` and `revoke(agent)` need a registered and proven ML-DSA-87 key (`pqcKeyStatus`, 0x0a02); `check(agent, seller, amount, spent24h)` is a view the facilitator calls. 9 Foundry tests. |
| `Groth16Verifier` | `0x4E499B476A556F1086B0813f104637C469F21205` | snarkjs-generated verifier for `packages/zk/circuits/fee_audit.circom` (BN254 pairing precompile 0x08). |
| `FeeAudit` | `0xAE05f8faDD76F827B3e80A3382a54cF31A4549A5` | `check(a,b,c,pub)` view and `record(...)` (stores commitment, fee bps and fee). Public signals `[commitment, feeBps, fee]`. |
