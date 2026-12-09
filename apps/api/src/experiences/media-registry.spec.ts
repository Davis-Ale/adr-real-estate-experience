import { describe, expect, it } from 'vitest';
import { approvedSceneMedia, mediaApprovalSchema } from './media-registry.js';
import { journeyScenes } from '@adr/shared';

const asset = { kind: 'image', url: 'https://media.example.org/street.webp', sourceName: 'Owner', sourceUrl: 'https://media.example.org/source', licenseUrl: 'https://media.example.org/license', fidelity: 'documentary' };
const approval = { sceneId: 'street', commercialUseConfirmed: true, assets: [asset] };
describe('approved scene media', () => {
  it('associates approved media with the actual scene contract', () => {
    const media = approvedSceneMedia([{ metadata: approval }]);
    const scenes = journeyScenes({ id: 'home', name: 'Home', latitude: null, longitude: null }, [], [], media.street);
    expect(scenes[0]).toMatchObject({ readiness: 'available', assets: [{ ...asset, rights: 'verified' }] });
  });
  it('requires source, license, explicit commercial approval and safe media URL', () => {
    expect(mediaApprovalSchema.safeParse({ ...approval, commercialUseConfirmed: false }).success).toBe(false);
    expect(mediaApprovalSchema.safeParse({ ...approval, assets: [{ ...asset, licenseUrl: undefined }] }).success).toBe(false);
    expect(mediaApprovalSchema.safeParse({ ...approval, assets: [{ ...asset, url: 'javascript:alert(1)' }] }).success).toBe(false);
    expect(approvedSceneMedia([{ metadata: { arbitrary: true } }])).toEqual({});
  });
  it('honors the newest revocation without reviving older media', () => {
    expect(approvedSceneMedia([{ metadata: { ...approval, assets: [] } }, { metadata: approval }]).street).toEqual([]);
  });
  it('does not advertise unsupported world adapters as ready', () => {
    const scenes = journeyScenes({ id: 'home', name: 'Home', latitude: null, longitude: null }, [], [{ ...asset, kind: 'world', rights: 'verified', fidelity: 'illustrative' }]);
    expect(scenes.at(-1)?.readiness).toBe('missing');
  });
  it('cannot relabel generated artifacts as documentary or omit their generation link', () => {
    const generated = { ...asset, kind: 'video', url: 'https://api.example/experiences/west/generated/job-1?org=adr' };
    expect(mediaApprovalSchema.safeParse({ ...approval, assets: [generated] }).success).toBe(false);
    expect(mediaApprovalSchema.safeParse({ ...approval, assets: [{ ...generated, generationId: 'job-1' }] }).success).toBe(false);
    expect(mediaApprovalSchema.safeParse({ ...approval, assets: [{ ...generated, generationId: 'job-1', fidelity: 'illustrative' }] }).success).toBe(true);
  });
});
