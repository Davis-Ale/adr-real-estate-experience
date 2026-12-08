import { z } from "zod";

export const coordinateSchema = z.object({
  latitude: z.number().gte(-90).lte(90),
  longitude: z.number().gte(-180).lte(180),
});

export const householdSchema = z.enum(["solo", "couple", "family"]);
export const interestSchema = z.enum(["cafe", "school", "market", "park", "fitness", "health"]);

export const profileInputSchema = z.object({
  household: householdSchema,
  interests: z.array(interestSchema).max(6),
  commuteQuery: z.string().trim().min(3).max(120).optional(),
});

export const routeInputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("approach") }),
  z.object({ kind: z.literal("streets") }),
  z.object({
    kind: z.literal("detour"),
    placeId: z.string().min(1).optional(),
    to: coordinateSchema.optional(),
    from: coordinateSchema.optional(),
  }),
]);

export const analyticsInputSchema = z.object({
  type: z.string().trim().min(1).max(64).regex(/^[a-z0-9._-]+$/),
  sessionId: z.string().trim().min(8).max(80).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const journeyEventSchema = z.object({
  sceneId: z.string().min(1).max(160),
  returnTo: z.string().min(1).max(160),
  readiness: z.enum(["available", "missing"]),
}).strict();

export function parseInput<T>(schema: z.ZodType<T>, payload: unknown): T {
  return schema.parse(payload);
}

export const publicSlugSchema = z.string().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const publicOrganizationSchema = publicSlugSchema.optional();
