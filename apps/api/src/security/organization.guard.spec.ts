import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import type { ExecutionContext } from '@nestjs/common';
import { OrganizationGuard } from './organization.guard.js';

const secret = 'development-test-key-with-at-least-32-bytes';
function token(overrides: Record<string, unknown> = {}) {
  const head = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ sub: 'admin', organizationId: 'org-a', role: 'ADMIN', exp: Math.floor(Date.now() / 1000) + 60, iss: 'adr-real-estate', aud: 'adr-api', ...overrides })).toString('base64url');
  return `${head}.${body}.${createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url')}`;
}
function context(authorization?: string) {
  return { switchToHttp: () => ({ getRequest: () => ({ headers: { authorization, 'x-organization-id': 'org-a' }, params: { organizationId: 'org-a' } }) }) } as unknown as ExecutionContext;
}
afterEach(() => vi.unstubAllEnvs());
describe('organization authorization', () => {
  it('rejects the unsigned organization header', () => {
    vi.stubEnv('JWT_SECRET', secret);
    expect(() => new OrganizationGuard().canActivate(context())).toThrow('Unauthorized');
  });
  it('validates signature, expiry, organization and role', () => {
    vi.stubEnv('JWT_SECRET', secret);
    const guard = new OrganizationGuard();
    expect(guard.canActivate(context('Bearer ' + token()))).toBe(true);
    expect(() => guard.canActivate(context('Bearer ' + token({ organizationId: 'org-b' })))).toThrow('Forbidden');
    expect(() => guard.canActivate(context('Bearer ' + token({ role: 'MEMBER' })))).toThrow('Forbidden');
    expect(() => guard.canActivate(context('Bearer ' + token({ exp: 1 })))).toThrow('Unauthorized');
    expect(() => guard.canActivate(context('Bearer ' + token() + 'x'))).toThrow('Unauthorized');
  });
  it('fails closed without a signing key', () => {
    vi.stubEnv('JWT_SECRET', '');
    expect(() => new OrganizationGuard().canActivate(context('Bearer ' + token()))).toThrow('Unauthorized');
  });
});
