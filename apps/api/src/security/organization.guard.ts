import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { organizationScopeMatches } from './organization-scope.js';

@Injectable()
export class OrganizationGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
      params: { organizationId?: string };
    }>();
    const raw = request.headers['x-organization-id'];
    const header = Array.isArray(raw) ? raw[0] : raw;
    const organizationId = request.params.organizationId;

    if (!organizationId || !organizationScopeMatches(header, organizationId)) {
      throw new ForbiddenException();
    }

    return true;
  }
}
