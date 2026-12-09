import { spawnSync } from 'node:child_process';

export function isolatedDatabaseUrl(value = process.env.TEST_DATABASE_URL) {
  if (!value) throw new Error('TEST_DATABASE_URL is required; production DATABASE_URL is never used');
  const url = new URL(value);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || !/^\/adr_test(?:_[a-z0-9_]+)?$/.test(url.pathname)) throw new Error('Only a loopback PostgreSQL adr_test database is allowed');
  return value;
}

if (process.argv.includes('--prepare')) {
  const result = spawnSync(process.platform === 'win32' ? 'pnpm.exe' : 'pnpm', ['--filter', '@adr/database', 'exec', 'prisma', 'db', 'push'], { stdio: 'inherit', windowsHide: true, env: { ...process.env, DATABASE_URL: isolatedDatabaseUrl() } });
  process.exitCode = result.status ?? 1;
}
