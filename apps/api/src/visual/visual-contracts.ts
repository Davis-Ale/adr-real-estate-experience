import { z } from 'zod';

export const visualJobSchema = z.object({
  organizationId: z.string(), organizationSlug: z.string(), experienceSlug: z.string(), sceneId: z.string(), provider: z.enum(['wan', 'ltx']),
  idempotencyKey: z.string(), fingerprint: z.string(),
  state: z.enum(['running', 'pending_review', 'failed']),
  reservedSeconds: z.literal(120), costUnits: z.literal(0),
  requestedAt: z.string(), deadlineAt: z.string(),
  input: z.object({ url: z.string(), sourceName: z.string(), sourceUrl: z.string().optional(), licenseUrl: z.string().optional() }),
  model: z.string(), spaceRevision: z.string(), licenseUrl: z.string(), seed: z.number(), seconds: z.number(), motion: z.string(),
  inputSha256: z.string().optional(), sha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  output: z.object({ width: z.number(), height: z.number(), durationSeconds: z.number() }).optional(),
  failure: z.string().optional(), completedAt: z.string().optional(),
  fidelity: z.literal('illustrative'), reviewerId: z.string(),
  consents: z.object({ externalProcessingConfirmed: z.literal(true), derivativeUseConfirmed: z.literal(true), licenseReviewConfirmed: z.literal(true), ltxRevenueBelow10MConfirmed: z.boolean() }),
});

