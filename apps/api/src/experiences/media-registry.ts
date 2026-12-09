import { z } from 'zod';
import type { JourneyAsset } from '@adr/shared';

const httpsUrl = z.url().max(2000).refine((value) => URL.canParse(value) && new URL(value).protocol === 'https:' && !new URL(value).username && !new URL(value).password);
export const mediaApprovalSchema = z.object({
  sceneId: z.string().min(1).max(160),
  commercialUseConfirmed: z.literal(true),
  assets: z.array(z.object({
    kind: z.enum(['image', 'video']),
    url: httpsUrl,
    sourceName: z.string().trim().min(1).max(160),
    sourceUrl: httpsUrl,
    licenseUrl: httpsUrl,
    fidelity: z.enum(['documentary', 'illustrative']),
    generationId: z.string().min(1).max(160).optional(),
  }).strict().refine((asset) => (!asset.generationId || (asset.fidelity === 'illustrative' && asset.kind === 'video')) && (!/^\/experiences\/[^/]+\/generated\/[^/]+$/.test(new URL(asset.url).pathname) || Boolean(asset.generationId)))).max(4),
}).strict();

export function approvedSceneMedia(events: Array<{ metadata: unknown }>): Record<string, JourneyAsset[]> {
  const scenes: Record<string, JourneyAsset[]> = Object.create(null) as Record<string, JourneyAsset[]>;
  for (const event of events) {
    const parsed = mediaApprovalSchema.safeParse(event.metadata);
    if (!parsed.success || Object.hasOwn(scenes, parsed.data.sceneId)) continue;
    scenes[parsed.data.sceneId] = parsed.data.assets.map((asset) => ({ ...asset, rights: 'verified' }));
  }
  return scenes;
}
