import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GenerativeGateway } from './generative.gateway.js';
import type { PrismaService } from '../database/prisma/prisma.service.js';

const places = [{ id: 'known', name: 'Catalog place', category: 'bakery', latitude: 0, longitude: 0, distanceMeters: null, durationSeconds: null }];
const prisma = { analyticsEvent: { count: vi.fn(), create: vi.fn() } };
const gateway = () => new GenerativeGateway(prisma as unknown as PrismaService);
function enable() {
  for (const [name, value] of Object.entries({ AI_GENERATION_ENABLED: 'true', AI_ZERO_COST_CONFIRMED: 'true', AI_PROVIDER_URL: 'https://provider.example.org/chat/completions', AI_PROVIDER_KEY: 'test-only', AI_MODEL: 'test-model' })) vi.stubEnv(name, value);
}
beforeEach(() => { vi.resetAllMocks(); prisma.analyticsEvent.count.mockResolvedValue(0); prisma.analyticsEvent.create.mockResolvedValue({}); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe('generative gateway boundaries', () => {
  it('never calls a provider without explicit no-cost activation', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch); vi.stubEnv('AI_GENERATION_ENABLED', 'false');
    expect(await gateway().plan('exp', places, 'couple', ['cafe'])).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('audits and accepts only validated catalog IDs from a real response shape', async () => {
    enable();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content: JSON.stringify({ placeIds: ['known'] }) } }] })));
    expect(await gateway().plan('exp', places, 'couple', ['cafe'])).toEqual(['known']);
    expect(prisma.analyticsEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ experienceId: 'exp', type: 'generation_attempt' }) }));
  });
  it('rejects hallucinated places and provider errors', async () => {
    enable(); vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content: '{"placeIds":["invented"]}' } }] })));
    expect(await gateway().plan('exp', places, 'couple', [])).toBeNull();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('provider unavailable')));
    expect(await gateway().plan('exp', places, 'couple', [])).toBeNull();
  });
  it('enforces the persisted daily request budget before contacting the provider', async () => {
    enable(); prisma.analyticsEvent.count.mockResolvedValue(20);
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    expect(await gateway().plan('exp', places, 'couple', [])).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
