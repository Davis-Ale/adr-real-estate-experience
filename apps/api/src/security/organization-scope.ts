export function organizationScopeMatches(header: string | undefined, organizationId: string): boolean {
  return typeof header === 'string' && header.length > 0 && header === organizationId;
}
