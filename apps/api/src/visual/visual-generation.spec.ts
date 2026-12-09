import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../database/prisma/prisma.service.js';
import type { ExperiencesService } from '../experiences/experiences.service.js';
import { VisualGenerationService, visualRequestSchema } from './visual-generation.service.js';
import { WanAdapter, LtxAdapter, validateVideo, visualProviders } from './visual-adapters.js';

const storage = vi.hoisted(() => ({ image: vi.fn(), put: vi.fn(), read: vi.fn() }));
vi.mock('./visual-storage.js', () => ({ readAuthorizedImage: storage.image, FileVisualArtifactStore: class { put = storage.put; read = storage.read; } }));

const request = { provider: 'wan', sceneId: 'street', sourceUrl: 'https://owner.example/street.png', idempotencyKey: 'approved-test-001', externalProcessingConfirmed: true, derivativeUseConfirmed: true, licenseReviewConfirmed: true };
const source = { kind: 'image', url: request.sourceUrl, sourceName: 'Owner', sourceUrl: 'https://owner.example', licenseUrl: 'https://owner.example/rights', rights: 'verified' };

function setup() {
  const events: Array<{ id: string; experienceId: string; metadata: unknown }> = [];
  const tx = { $queryRaw: vi.fn().mockResolvedValue([]), analyticsEvent: {
    findFirst: vi.fn().mockResolvedValue(null), count: vi.fn().mockResolvedValue(0),
    create: vi.fn().mockImplementation(async ({ data }) => { const event = { id: `job-${events.length}`, ...data }; events.push(event); return event; }),
    update: vi.fn().mockImplementation(async ({ where, data }) => { const event = events.find((item) => item.id === where.id); Object.assign(event!, data); return event; }),
  } };
  const prisma = { ...tx, $transaction: vi.fn().mockImplementation(async (operation) => typeof operation === 'function' ? operation(tx) : Promise.all(operation)) };
  const experiences = { mediaContext: vi.fn().mockResolvedValue({ experience: { id: 'exp-a', organizationSlug: 'org-a' }, journey: [{ id: 'street', assets: [source] }] }), published: vi.fn().mockResolvedValue({ experience: { id: 'exp-a' }, journey: [{ assets: [] }] }) };
  const service = new VisualGenerationService(prisma as unknown as PrismaService, experiences as unknown as ExperiencesService);
  return { service, tx, prisma, events, experiences };
}

beforeEach(() => {
  vi.stubEnv('VISUAL_GENERATION_ENABLED', 'true');
  vi.stubEnv('VISUAL_ZERO_COST_CONFIRMED', 'true');
  vi.stubEnv('VISUAL_ARTIFACT_DIR', './visual-artifacts');
  vi.stubEnv('VISUAL_PUBLIC_API_URL', 'https://api.adr.example');
  storage.image.mockResolvedValue({ bytes: Buffer.from('authorized-image'), mime: 'image/png' });
  storage.put.mockResolvedValue(undefined);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.clearAllMocks(); });

describe('visual generation policy and persistence', () => {
  it('reserves quota before inference, persists provenance and requires a separate approval', async () => {
    const { service, tx, events } = setup();
    vi.spyOn(WanAdapter.prototype, 'generate').mockImplementation(async () => {
      expect(tx.analyticsEvent.create).toHaveBeenCalled();
      expect(tx.$queryRaw).toHaveBeenCalled();
      return { bytes: Buffer.from('video'), sha256: 'a'.repeat(64), mime: 'video/mp4', width: 640, height: 384, durationSeconds: 1 };
    });
    const result = await service.generate('org-a', 'west-side-ii', request, 'admin-a');
    expect(result).toMatchObject({ state: 'pending_review', costUnits: 0, fidelity: 'illustrative', published: false, candidate: { generationId: 'job-0', fidelity: 'illustrative' } });
    expect(events[0]?.metadata).toMatchObject({ organizationId: 'org-a', inputSha256: expect.any(String), sha256: 'a'.repeat(64), reviewerId: 'admin-a', reservedSeconds: 120 });
    expect(events).toHaveLength(2);
    expect(storage.put).toHaveBeenCalledWith('org-a', 'a'.repeat(64), expect.any(Buffer));
  });
  it('does not call a provider when disabled', async () => {
    vi.stubEnv('VISUAL_GENERATION_ENABLED', 'false');
    const { service, tx } = setup();
    await expect(service.generate('org-a', 'west', request, 'admin')).rejects.toMatchObject({ status: 503 });
    expect(tx.analyticsEvent.create).not.toHaveBeenCalled();
  });
  it('rejects media outside the approved scene before reserving quota', async () => {
    const { service, tx } = setup();
    await expect(service.generate('org-a', 'west', { ...request, sourceUrl: 'https://other.example/private.png' }, 'admin')).rejects.toMatchObject({ status: 400 });
    expect(tx.analyticsEvent.create).not.toHaveBeenCalled();
  });
  it('keeps a global rolling quota across all organizations and providers', async () => {
    const { service, tx } = setup();
    tx.analyticsEvent.count.mockResolvedValue(1);
    await expect(service.generate('org-a', 'west', request, 'admin')).rejects.toMatchObject({ status: 503 });
    expect(tx.analyticsEvent.count).toHaveBeenCalledWith({ where: { type: 'generation_visual_job', createdAt: { gte: expect.any(Date) } } });
    expect(storage.image).not.toHaveBeenCalled();
  });
  it('returns an existing job without retrying or consuming GPU', async () => {
    const { service, tx, events } = setup();
    const adapter = vi.spyOn(WanAdapter.prototype, 'generate').mockRejectedValue(new Error('provider_quota_or_gpu_unavailable'));
    const first = await service.generate('org-a', 'west', request, 'admin');
    tx.analyticsEvent.findFirst.mockResolvedValue(events[0]);
    const second = await service.generate('org-a', 'west', request, 'admin');
    expect(second).toEqual(first);
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(first).toMatchObject({ state: 'failed', failure: 'provider_quota_or_gpu_unavailable', candidate: null });
  });
  it('rejects reuse of an idempotency key with changed parameters', async () => {
    const { service, tx, events } = setup();
    vi.spyOn(WanAdapter.prototype, 'generate').mockRejectedValue(new Error('timeout'));
    await service.generate('org-a', 'west', request, 'admin');
    tx.analyticsEvent.findFirst.mockResolvedValue(events[0]);
    await expect(service.generate('org-a', 'west', { ...request, seed: 13 }, 'admin')).rejects.toMatchObject({ status: 400 });
  });
  it('fails closed when durable storage fails', async () => {
    const { service } = setup();
    vi.spyOn(WanAdapter.prototype, 'generate').mockResolvedValue({ bytes: Buffer.from('video'), sha256: 'a'.repeat(64), mime: 'video/mp4', width: 640, height: 384, durationSeconds: 1 });
    storage.put.mockRejectedValueOnce(new Error('disk_full'));
    expect(await service.generate('org-a', 'west', request, 'admin')).toMatchObject({ state: 'failed', candidate: null });
  });
  it('requires LTX commercial eligibility and rejects unsupported production models', async () => {
    const { service } = setup();
    const ltx = vi.spyOn(LtxAdapter.prototype, 'generate');
    await expect(service.generate('org-a', 'west', { ...request, provider: 'ltx' }, 'admin')).rejects.toMatchObject({ status: 400 });
    expect(ltx).not.toHaveBeenCalled();
    for (const provider of ['vggt', 'splatanything', 'paid-api']) expect(visualRequestSchema.safeParse({ ...request, provider }).success).toBe(false);
    expect(visualProviders.vggt.commercial).toBe('blocked');
  });
  it('scopes job reads to the authorized experience', async () => {
    const { service, tx } = setup();
    await expect(service.status('org-a', 'west', 'job-other')).rejects.toMatchObject({ status: 404 });
    expect(tx.analyticsEvent.findFirst).toHaveBeenCalledWith({ where: { id: 'job-other', experienceId: 'exp-a', type: 'generation_visual_job' } });
  });
  it('does not serve a generated artifact before human approval or after revocation', async () => {
    const { service } = setup();
    await expect(service.publishedArtifact('west', 'org-a', 'job-0')).rejects.toMatchObject({ status: 404 });
    expect(storage.read).not.toHaveBeenCalled();
  });
  it('rejects HTML and malformed containers returned as video', () => {
    expect(() => validateVideo(Buffer.from('<html>not a video</html>'))).toThrow('invalid_mp4');
  });
});
