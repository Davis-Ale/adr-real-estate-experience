import { BadRequestException, Inject, Injectable, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { visualJobSchema } from './visual-contracts.js';
import { PrismaService } from '../database/prisma/prisma.service.js';
import { ExperiencesService } from '../experiences/experiences.service.js';
import { readBody } from '../http/read-body.js';
import { LtxAdapter, WanAdapter, visualProviders, visualRevisions, VISUAL_ADAPTERS, VISUAL_ARTIFACT_STORE } from './visual-adapters.js';
import type { VisualAdapter, VisualInput } from './visual-adapters.js';
import { FileVisualArtifactStore, readAuthorizedImage } from './visual-storage.js';
import type { VisualArtifactStore } from './visual-storage.js';

export const visualRequestSchema = z.object({
  sceneId: z.string().min(1).max(160),
  provider: z.enum(['wan', 'ltx']),
  sourceUrl: z.url().max(2000),
  idempotencyKey: z.string().regex(/^[a-zA-Z0-9_-]{8,80}$/),
  externalProcessingConfirmed: z.literal(true),
  derivativeUseConfirmed: z.literal(true),
  licenseReviewConfirmed: z.literal(true),
  ltxRevenueBelow10MConfirmed: z.boolean().optional(),
  motion: z.enum(['hold', 'slow-push']).default('hold'),
  seed: z.number().int().min(0).max(2147483647).default(42),
  seconds: z.number().min(0.5).max(3).default(2),
}).strict();

export function cinematicPrompt(motion: 'hold' | 'slow-push') {
  return `Architectural visualization derived from the supplied image. ${motion === 'hold' ? 'Locked camera, subtle ambient motion.' : 'Very slow forward camera movement.'} Preserve visible geometry and composition. Do not add buildings, rooms, doors, signs or people. This is an illustrative derivative, never evidence of real street or interior coverage.`;
}

@Injectable()
export class VisualGenerationService {
  private readonly adapters: ReadonlyMap<string, VisualAdapter>;
  private readonly artifacts: VisualArtifactStore;
  constructor(private readonly prisma: PrismaService, private readonly experiences: ExperiencesService, @Optional() @Inject(VISUAL_ADAPTERS) adapters?: ReadonlyMap<string, VisualAdapter>, @Optional() @Inject(VISUAL_ARTIFACT_STORE) artifacts?: VisualArtifactStore) {
    this.adapters = adapters ?? new Map<string, VisualAdapter>([['wan', new WanAdapter()], ['ltx', new LtxAdapter()]]);
    this.artifacts = artifacts ?? new FileVisualArtifactStore();
  }

  async generate(organizationId: string, slug: string, payload: unknown, reviewerId: string) {
    const input = readBody(visualRequestSchema, payload);
    const experience = await this.experiences.mediaContext(organizationId, slug);
    const scene = experience.journey.find((item) => item.id === input.sceneId);
    const source = scene?.assets.find((asset) => asset.kind === 'image' && asset.url === input.sourceUrl && asset.rights === 'verified');
    if (!source) throw new BadRequestException('Fonte não aprovada nesta cena');
    if (process.env.VISUAL_GENERATION_ENABLED !== 'true' || process.env.VISUAL_ZERO_COST_CONFIRMED !== 'true' || !process.env.VISUAL_ARTIFACT_DIR) throw new ServiceUnavailableException('Geração visual desativada');
    if (input.provider === 'ltx' && input.ltxRevenueBelow10MConfirmed !== true) throw new BadRequestException('Licença LTX exige confirmação de elegibilidade');
    const provider = visualProviders[input.provider];
    const fingerprint = createHash('sha256').update(JSON.stringify({ ...input, idempotencyKey: undefined, organizationId, experienceId: experience.experience.id })).digest('hex');
    const event = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(742196431)`;
      const existing = await tx.analyticsEvent.findFirst({ where: { experienceId: experience.experience.id, type: 'generation_visual_job', metadata: { path: ['idempotencyKey'], equals: input.idempotencyKey } } });
      if (existing) {
        if (visualJobSchema.parse(existing.metadata).fingerprint !== fingerprint) throw new BadRequestException('Chave de geração já utilizada');
        return { record: existing, reused: true };
      }
      const recent = await tx.analyticsEvent.count({ where: { type: 'generation_visual_job', createdAt: { gte: new Date(Date.now() - 86400000) } } });
      if (recent >= 1) throw new ServiceUnavailableException('Cota conservadora de GPU esgotada por 24 horas');
      const now = Date.now();
      const metadata = visualJobSchema.parse({ organizationId, organizationSlug: experience.experience.organizationSlug, experienceSlug: slug, sceneId: input.sceneId, provider: input.provider, idempotencyKey: input.idempotencyKey, fingerprint, state: 'running', reservedSeconds: 120, costUnits: 0, requestedAt: new Date(now).toISOString(), deadlineAt: new Date(now + 180000).toISOString(), input: { url: source.url, sourceName: source.sourceName, sourceUrl: source.sourceUrl, licenseUrl: source.licenseUrl }, model: provider.model, spaceRevision: visualRevisions[input.provider], licenseUrl: provider.licenseUrl, seed: input.seed, seconds: input.seconds, motion: input.motion, fidelity: 'illustrative', reviewerId, consents: { externalProcessingConfirmed: input.externalProcessingConfirmed, derivativeUseConfirmed: input.derivativeUseConfirmed, licenseReviewConfirmed: input.licenseReviewConfirmed, ltxRevenueBelow10MConfirmed: input.ltxRevenueBelow10MConfirmed === true } });
      return { record: await tx.analyticsEvent.create({ data: { experienceId: experience.experience.id, type: 'generation_visual_job', sessionId: reviewerId, metadata } }), reused: false };
    });
    if (event.reused) return { ...this.result(event.record.id, visualJobSchema.parse(event.record.metadata)), published: experience.journey.some((item) => item.assets.some((asset) => asset.generationId === event.record.id)) };
    let job = visualJobSchema.parse(event.record.metadata);
    try {
      const signal = AbortSignal.timeout(180000);
      const image = await readAuthorizedImage(source.url, signal);
      const inputSha256 = createHash('sha256').update(image.bytes).digest('hex');
      job = { ...job, inputSha256 };
      await this.prisma.analyticsEvent.update({ where: { id: event.record.id }, data: { metadata: job } });
      const task: VisualInput = { ...image, prompt: cinematicPrompt(input.motion), seed: input.seed, seconds: input.seconds };
      const output = await this.adapters.get(input.provider)!.generate(task, signal);
      await this.artifacts.put(organizationId, output.sha256, output.bytes);
      job = { ...job, state: 'pending_review', sha256: output.sha256, output: { width: output.width, height: output.height, durationSeconds: output.durationSeconds }, completedAt: new Date().toISOString() };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'generation_failed';
      job = { ...job, state: 'failed', failure: /^[a-z0-9_]+$/.test(message) ? message : 'network_timeout_or_storage_failure', completedAt: new Date().toISOString() };
    }
    await this.prisma.$transaction([
      this.prisma.analyticsEvent.update({ where: { id: event.record.id }, data: { metadata: job } }),
      this.prisma.analyticsEvent.create({ data: { experienceId: event.record.experienceId, type: 'generation_visual_result', sessionId: reviewerId, metadata: { jobId: event.record.id, state: job.state, sha256: job.sha256 ?? null, failure: job.failure ?? null, costUnits: 0 } } }),
    ]);
    return this.result(event.record.id, job);
  }

  async status(organizationId: string, slug: string, jobId: string) {
    const experience = await this.experiences.mediaContext(organizationId, slug);
    const event = await this.prisma.analyticsEvent.findFirst({ where: { id: jobId, experienceId: experience.experience.id, type: 'generation_visual_job' } });
    if (!event) throw new NotFoundException();
    const job = visualJobSchema.parse(event.metadata);
    if (job.organizationId !== organizationId) throw new NotFoundException();
    if (job.state === 'running' && Date.parse(job.deadlineAt) < Date.now()) return { ...this.result(jobId, job), state: 'interrupted', failure: 'worker_interrupted_no_automatic_retry' };
    return { ...this.result(jobId, job), published: experience.journey.some((item) => item.assets.some((asset) => asset.generationId === jobId)) };
  }

  async artifact(organizationId: string, slug: string, jobId: string) {
    const job = await this.status(organizationId, slug, jobId);
    if (!job.sha256 || job.state !== 'pending_review') throw new NotFoundException();
    return this.artifacts.read(organizationId, job.sha256);
  }

  async publishedArtifact(slug: string, organizationSlug: string, jobId: string) {
    const experience = await this.experiences.mediaContext(undefined, slug, organizationSlug);
    const asset = experience.journey.flatMap((scene) => scene.assets).find((item) => item.generationId === jobId);
    if (!asset) throw new NotFoundException();
    const event = await this.prisma.analyticsEvent.findFirst({ where: { id: jobId, experienceId: experience.experience.id, type: 'generation_visual_job' } });
    const job = visualJobSchema.safeParse(event?.metadata);
    if (!job.success || job.data.organizationId !== experience.organizationId || job.data.state !== 'pending_review' || !job.data.sha256) throw new NotFoundException();
    return this.artifacts.read(job.data.organizationId, job.data.sha256);
  }

  private result(id: string, job: z.infer<typeof visualJobSchema>) {
    const origin = process.env.VISUAL_PUBLIC_API_URL;
    const safeOrigin = origin && URL.canParse(origin) && new URL(origin).protocol === 'https:' && !new URL(origin).username && !new URL(origin).password ? new URL(origin).origin : null;
    const candidate = job.state === 'pending_review' && safeOrigin ? { kind: 'video' as const, url: `${safeOrigin}/experiences/${encodeURIComponent(job.experienceSlug)}/generated/${id}?org=${encodeURIComponent(job.organizationSlug)}`, sourceName: `${job.model} · ${job.input.sourceName}`.slice(0, 160), sourceUrl: `https://huggingface.co/spaces/${visualProviders[job.provider].space}`, licenseUrl: job.licenseUrl, fidelity: 'illustrative' as const, generationId: id } : null;
    return { id, ...job, candidate, published: false };
  }
}
