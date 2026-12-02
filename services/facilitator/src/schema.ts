import { z } from "zod";
// x402 v2 verify/settle request body; deeper validation lives in the scheme (V1..V10).
const Requirements = z.object({ scheme: z.string(), network: z.string(), asset: z.string(), amount: z.string(), payTo: z.string(), maxTimeoutSeconds: z.number(), extra: z.record(z.string(), z.unknown()) });
export const SettleRequestSchemaLike = z.object({
  x402Version: z.number(),
  paymentPayload: z.object({ x402Version: z.number(), resource: z.any().optional(), accepted: Requirements, payload: z.record(z.string(), z.unknown()), extensions: z.record(z.string(), z.unknown()).optional() }),
  paymentRequirements: Requirements,
});
