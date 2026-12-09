import { mkdir, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { WanAdapter, LtxAdapter, visualProviders } from '../apps/api/src/visual/visual-adapters.ts';

const directory = new URL(`../docs/evidence/visual-${new Date().toISOString().replace(/[:.]/g, '-')}/`, import.meta.url);
await mkdir(directory, { recursive: true });
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, bytes) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(bytes.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, bytes])));
  return Buffer.concat([length, name, bytes, checksum]);
}
const width = 640;
const height = 384;
const pixels = Buffer.alloc((width * 3 + 1) * height);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const offset = y * (width * 3 + 1) + 1 + x * 3;
    const frame = (x > 235 && x < 405 && y > 70 && y < 310);
    const grid = x % 64 < 2 || y % 48 < 2;
    pixels.set(frame ? [217, 199, 166] : grid ? [90, 110, 100] : [18, 26, 22], offset);
  }
}
const header = Buffer.alloc(13);
header.writeUInt32BE(width);
header.writeUInt32BE(height, 4);
header[8] = 8;
header[9] = 2;
const image = Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
await writeFile(new URL('calibration.png', directory), image);
const report = { observedAt: new Date().toISOString(), node: process.version, authentication: 'anonymous; no token, credit or paid endpoint', input: { file: 'calibration.png', rights: 'Original procedural calibration pattern authored for this test; authorized for processing and redistribution.', fidelity: 'synthetic calibration; does not depict West Side II or any real place', sha256: createHash('sha256').update(image).digest('hex') }, providers: [], attempts: [] };
for (const [id, provider] of Object.entries(visualProviders)) {
  const row = { id, ...provider };
  try {
    const response = await fetch(`https://huggingface.co/api/spaces/${provider.space}`, { signal: AbortSignal.timeout(15000), redirect: 'error' });
    row.status = response.status;
    const info = await response.json();
    row.revision = info.sha;
    row.runtime = info.runtime;
    const api = await fetch(`${provider.host}/gradio_api/info`, { signal: AbortSignal.timeout(15000), redirect: 'error' });
    row.apiStatus = api.status;
    if (api.ok) {
      const body = await api.json();
      row.endpoints = Object.fromEntries(Object.entries(body.named_endpoints ?? {}).map(([name, value]) => [name, value.parameters.map((parameter) => ({ name: parameter.parameter_name, default: parameter.parameter_default }))]));
    }
  } catch (error) { row.error = String(error); row.cause = String(error.cause ?? ''); }
  report.providers.push(row);
}
await writeFile(new URL('probe.json', directory), JSON.stringify(report, null, 2));
if (process.argv.includes('--generate')) {
  for (const adapter of [new WanAdapter(), new LtxAdapter()]) {
    const started = Date.now();
    const attempt = { provider: adapter.provider, startedAt: new Date(started).toISOString(), seed: 42, seconds: 1, state: 'started', inputSha256: report.input.sha256 };
    try {
      const output = await adapter.generate({ bytes: image, mime: 'image/png', prompt: 'Technical synthetic calibration pattern. Fixed camera. Subtle light variation. Preserve the grid and central rectangle. Not a real property.', seed: 42, seconds: 1 }, AbortSignal.timeout(90000));
      await writeFile(new URL(`${adapter.provider}-calibration.mp4`, directory), output.bytes);
      Object.assign(attempt, { state: 'generated_unreviewed', sha256: output.sha256, bytes: output.bytes.length, containerValidation: { width: output.width, height: output.height, durationSeconds: output.durationSeconds } });
    } catch (error) { Object.assign(attempt, { state: 'failed', error: error.message, cause: error.cause ?? null }); }
    attempt.elapsedMs = Date.now() - started;
    report.attempts.push(attempt);
    await writeFile(new URL('probe.json', directory), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(attempt));
  }
}
console.log(JSON.stringify({ providers: report.providers.map(({ id, status, apiStatus, error }) => ({ id, status, apiStatus, error })), attempts: report.attempts.length }));
