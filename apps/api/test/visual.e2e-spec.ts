import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { VisualController, GeneratedMediaController } from '../src/visual/visual.controller.js';
import { VisualGenerationService } from '../src/visual/visual-generation.service.js';

describe('visual HTTP authorization', () => {
  let app: INestApplication;
  const visual = { generate: vi.fn().mockResolvedValue({ state: 'pending_review', published: false }), status: vi.fn(), publishedArtifact: vi.fn().mockRejectedValue(new NotFoundException()) };
  const secret = 'visual-test-secret-with-at-least-32-characters';
  function token(organizationId: string, role = 'ADMIN') {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'reviewer', organizationId, role, iss: 'adr-real-estate', aud: 'adr-api', exp: Math.floor(Date.now() / 1000) + 60 })).toString('base64url');
    return `Bearer ${header}.${payload}.${createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url')}`;
  }
  beforeAll(async () => {
    vi.stubEnv('JWT_SECRET', secret);
    const module = await Test.createTestingModule({ controllers: [VisualController, GeneratedMediaController], providers: [{ provide: VisualGenerationService, useValue: visual }] }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => { await app?.close(); vi.unstubAllEnvs(); });
  it('rejects anonymous generation', async () => {
    await request(app.getHttpServer()).post('/organizations/org-a/experiences/west/visual').send({}).expect(401);
    expect(visual.generate).not.toHaveBeenCalled();
  });
  it('rejects cross-tenant and member credentials', async () => {
    await request(app.getHttpServer()).post('/organizations/org-b/experiences/west/visual').set('Authorization', token('org-a')).send({}).expect(403);
    await request(app.getHttpServer()).post('/organizations/org-a/experiences/west/visual').set('Authorization', token('org-a', 'MEMBER')).send({}).expect(403);
    expect(visual.generate).not.toHaveBeenCalled();
  });
  it('passes the verified reviewer and organization to the engine', async () => {
    await request(app.getHttpServer()).post('/organizations/org-a/experiences/west/visual').set('Authorization', token('org-a')).send({ provider: 'wan' }).expect(201).expect({ state: 'pending_review', published: false });
    expect(visual.generate).toHaveBeenCalledWith('org-a', 'west', { provider: 'wan' }, 'reviewer');
  });
  it('requires an explicit tenant for public artifacts and denies unpublished files', async () => {
    await request(app.getHttpServer()).get('/experiences/west/generated/job-0').expect(404);
    expect(visual.publishedArtifact).not.toHaveBeenCalled();
    await request(app.getHttpServer()).get('/experiences/west/generated/job-0?org=org-a').expect(404).expect('Cache-Control', 'no-store');
  });
});
