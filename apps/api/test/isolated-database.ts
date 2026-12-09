export function isolatedDatabaseUrl() {
  const value = process.env.TEST_DATABASE_URL;
  if (!value) throw new Error('TEST_DATABASE_URL is required; production DATABASE_URL is never used');
  const url = new URL(value);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || !/^\/adr_test(?:_[a-z0-9_]+)?$/.test(url.pathname)) throw new Error('Only a loopback PostgreSQL adr_test database is allowed');
  return value;
}
