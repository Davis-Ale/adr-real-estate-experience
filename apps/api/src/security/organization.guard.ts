import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

const claimsSchema = z.object({
  sub: z.string().min(1),
  organizationId: z.string().min(1),
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER']),
  exp: z.number().int(),
  iss: z.literal('adr-real-estate'),
  aud: z.literal('adr-api'),
});

@Injectable()
export class OrganizationGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
      params: { organizationId?: string };
      principal?: { sub: string };
    }>();
    const authorization = request.headers.authorization;
    const secret = process.env.JWT_SECRET;
    if (!secret || Buffer.byteLength(secret) < 32 || typeof authorization !== 'string' || !authorization.startsWith('Bearer ') || authorization.length > 4096) throw new UnauthorizedException();
    try {
      const parts = authorization.slice(7).split('.');
      if (parts.length !== 3) throw new Error();
      const [header, payload, signature] = parts as [string, string, string];
      const metadata = JSON.parse(Buffer.from(header, 'base64url').toString()) as { alg?: string; typ?: string };
      if (metadata.alg !== 'HS256' || metadata.typ !== 'JWT') throw new Error();
      const expected = createHmac('sha256', secret).update(`${header}.${payload}`).digest();
      const actual = Buffer.from(signature, 'base64url');
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error();
      const claims = claimsSchema.parse(JSON.parse(Buffer.from(payload, 'base64url').toString()));
      if (claims.exp <= Math.floor(Date.now() / 1000)) throw new Error();
      if (claims.organizationId !== request.params.organizationId || claims.role === 'MEMBER') throw new ForbiddenException();
      request.principal = { sub: claims.sub };
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      throw new UnauthorizedException();
    }
  }
}
