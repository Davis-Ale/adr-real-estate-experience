import { describe, expect, it, vi } from 'vitest';
import { journeyScenes } from '@adr/shared';
import { ExperiencesService } from './experiences.service.js';
import type { PrismaService } from '../database/prisma/prisma.service.js';
import type { GeoService } from '../geo/geo.service.js';
import { IntelligenceService } from '../intelligence/intelligence.service.js';

const property = { id: 'home', name: 'Home', latitude: null, longitude: null };

describe('journey publication', () => {
  it('requires verified rights, including illustrative assets', () => {
    const scenes = journeyScenes(property, [{ ...property, id: 'cafe' }], [{ kind: 'image', url: 'https://example.com/a.jpg', sourceName: 'Owner', fidelity: 'documentary', rights: 'unverified' }], [{ kind: 'video', url: 'https://example.com/drive.mp4', sourceName: 'Owner', fidelity: 'illustrative', rights: 'verified' }]);
    expect(scenes.map((scene) => scene.readiness)).toEqual(['available', 'missing', 'missing']);
    expect(scenes[2]?.assets).toEqual([]);
    expect(scenes[2]?.location?.latitude).toBeNull();
  });

  function service(rows: unknown[]) {
    const prisma = { experience: { findMany: vi.fn().mockResolvedValue(rows) }, analyticsEvent: { create: vi.fn() } };
    return { service: new ExperiencesService(prisma as unknown as PrismaService, {} as GeoService, new IntelligenceService()), prisma };
  }

  it('rejects ambiguous published slugs instead of picking another organization', async () => {
    const rows = ['org-a', 'org-b'].map((organizationId) => ({ organizationId, property: { organizationId } }));
    const { service: api, prisma } = service(rows);
    await expect(api.published('same-slug')).rejects.toMatchObject({ status: 404 });
    expect(prisma.experience.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { slug: 'same-slug', status: 'PUBLISHED', property: { status: 'ACTIVE' } } }));
  });

  it('rejects a property belonging to a different organization', async () => {
    const { service: api } = service([{ organizationId: 'org-a', property: { organizationId: 'org-b' } }]);
    await expect(api.published('private')).rejects.toMatchObject({ status: 404 });
  });

  it('does not persist a visit to a scene in a different experience', async () => {
    const { service: api, prisma } = service([{ id: 'exp-a', organizationId: 'org-a', property: { id: 'home', organizationId: 'org-a' }, scenes: [] }]);
    await expect(api.record('home', { type: 'journey_scene', metadata: { sceneId: 'place:other-company', returnTo: 'street', readiness: 'missing' } })).rejects.toMatchObject({ status: 400 });
    expect(prisma.analyticsEvent.create).not.toHaveBeenCalled();
  });

  it('keeps generation disabled even if unused provider credentials exist', () => {
    expect(new IntelligenceService().discover([]).intelligence).toMatchObject({ generationStatus: 'disabled', generated: false, costUnits: 0 });
  });
});

describe('routing outage', () => {
  it('retains real catalog places without inventing distances', async () => {
    const { discoverPlaces } = await import('@adr/shared');
    const result = discoverPlaces([{ id: 'cafe', name: 'Padaria da Neide', category: 'bakery', latitude: -25.458, longitude: -49.338, distanceMeters: null, durationSeconds: null }]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: 'cafe', distanceMeters: null, durationSeconds: null });
  });
});

it('scopes explicitly requested organizations before reading experience data', async () => {
  const prisma = { experience: { findMany: vi.fn().mockResolvedValue([]) } };
  const api = new ExperiencesService(prisma as unknown as PrismaService, {} as GeoService, new IntelligenceService());
  await expect(api.published('same-slug', 'org-a')).rejects.toMatchObject({ status: 404 });
  expect(prisma.experience.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ organization: { slug: 'org-a' }, property: { status: 'ACTIVE', organization: { slug: 'org-a' } } }) }));
});

it('uses the household to order catalog stops even without selected interests', async () => {
  const { personalizePlaces } = await import('@adr/shared');
  const places = [
    { id: 'school', name: 'School', category: 'school', latitude: -25.45, longitude: -49.33, distanceMeters: 100, durationSeconds: 60 },
    { id: 'cafe', name: 'Cafe', category: 'cafe', latitude: -25.45, longitude: -49.33, distanceMeters: 100, durationSeconds: 60 },
  ];
  expect(personalizePlaces(places, 'family', [])[0]?.id).toBe('school');
  expect(personalizePlaces(places, 'solo', [])[0]?.id).toBe('cafe');
  expect(personalizePlaces(places, 'family', ['cafe'])[0]?.id).toBe('cafe');
});

it('resolves approved media for every catalog scene, including stops outside the default itinerary', async () => {
  const image = { kind: 'image', url: 'https://owner.example/interior.png', sourceName: 'Owner', sourceUrl: 'https://owner.example', licenseUrl: 'https://owner.example/rights', fidelity: 'documentary' };
  const prisma = {
    experience: { findMany: vi.fn().mockResolvedValue([{ id: 'exp', organizationId: 'org', organization: { slug: 'adr' }, property: { id: 'home', organizationId: 'org', title: 'Home', latitude: null, longitude: null }, scenes: [{ places: [{ id: 'extra-stop', name: 'Extra stop', latitude: null, longitude: null }] }] }]) },
    analyticsEvent: { findMany: vi.fn().mockResolvedValue([{ metadata: { sceneId: 'place:extra-stop', commercialUseConfirmed: true, assets: [image] } }]) },
  };
  const service = new ExperiencesService(prisma as unknown as PrismaService, {} as GeoService, new IntelligenceService());
  const context = await service.mediaContext(undefined, 'west', 'adr');
  expect(context.journey.find((scene) => scene.id === 'place:extra-stop')).toMatchObject({ readiness: 'available', assets: [{ ...image, rights: 'verified' }] });
  expect(prisma.analyticsEvent.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { experienceId: 'exp', type: 'media_approval' } }));
});
