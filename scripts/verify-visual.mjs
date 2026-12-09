import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';

const commands = [
  ['api-types', ['--filter', 'api', 'exec', 'tsc', '--noEmit']],
  ['web-types', ['--filter', 'web', 'exec', 'tsc', '--noEmit']],
  ['api-lint', ['--filter', 'api', 'lint']],
  ['web-lint', ['--filter', 'web', 'lint']],
  ['api-tests', ['--filter', 'api', 'test']],
  ['visual-http-tests', ['--filter', 'api', 'exec', 'vitest', 'run', '--config', 'vitest.config.e2e.ts', 'test/visual.e2e-spec.ts']],
  ['full-existing-e2e', ['--filter', 'api', 'test:e2e']],
  ['api-build', ['--filter', 'api', 'build']],
  ['web-build', ['--filter', 'web', 'build']],
];
const report = { observedAt: new Date().toISOString(), node: process.version, checks: [] };
for (const [name, args] of commands) {
  const started = Date.now();
  const result = spawnSync(process.platform === 'win32' ? 'pnpm.exe' : 'pnpm', args, { encoding: 'utf8', timeout: 180000, windowsHide: true, env: { ...process.env, NO_COLOR: '1' } });
  report.checks.push({ name, command: ['pnpm', ...args], exitCode: result.status, elapsedMs: Date.now() - started, error: result.error?.message ?? null, output: `${result.stdout ?? ''}${result.stderr ?? ''}`.replace(/\u001b\[[0-9;]*m/g, '').slice(-10000) });
  console.log(JSON.stringify({ name, exitCode: result.status }));
}
const path = `docs/evidence/verification-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
await writeFile(path, JSON.stringify(report, null, 2));
console.log(path);
process.exitCode = report.checks.some((check) => check.exitCode !== 0) ? 1 : 0;
