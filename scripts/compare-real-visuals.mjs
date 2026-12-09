import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { WanAdapter, LtxAdapter, gradioCall, boundedBody } from '../apps/api/src/visual/visual-adapters.ts';

const directory = 'docs/evidence/real-media';
const catalog = JSON.parse(await readFile(`${directory}/catalog.json`, 'utf8'));
const report = process.argv.includes('--splat-only') ? JSON.parse(await readFile(`${directory}/comparison.json`, 'utf8')) : { observedAt: new Date().toISOString(), authentication: 'anonymous; no token or credits', inputs: catalog.captures.map(({ id, sha256, metadataUrl, licenseUrl }) => ({ id, sha256, metadataUrl, licenseUrl })), results: [], productionApproved: false };
const first = catalog.captures[0];
const bytes = await readFile(`${directory}/${first.file}`);
for (const adapter of process.argv.includes('--splat-only') ? [] : [new WanAdapter(), new LtxAdapter()]) {
  const started = Date.now();
  const row = { provider: adapter.provider, inputSha256: first.sha256, state: 'started' };
  try {
    const output = await adapter.generate({ bytes, mime: 'image/jpeg', seed: 42, seconds: 3, prompt: 'First-person dashcam view from this exact supplied street photograph. Very slow and steady forward movement. Preserve the street layout, buildings, road signs and privacy blurring. No new buildings, no invented shops, no interior transitions. Illustrative AI motion derived from a historical photograph.' }, AbortSignal.timeout(150000));
    await writeFile(`${directory}/${adapter.provider}-street.mp4`, output.bytes);
    Object.assign(row, { state: 'generated_unreviewed', sha256: output.sha256, width: output.width, height: output.height, durationSeconds: output.durationSeconds, bytes: output.bytes.length, license: 'CC BY-SA input; derivative attribution and provider conditions apply' });
  } catch (error) { Object.assign(row, { state: 'failed', error: error.message, cause: error.cause ?? null }); }
  row.elapsedMs = Date.now() - started;
  report.results.push(row);
  await writeFile(`${directory}/comparison.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(row));
}
const host = 'https://ritianyu-splatanything.hf.space';
const started = Date.now();
const row = { provider: 'splatanything', state: 'started', redistribution: 'quarantined; no automatic publication or model training' };
try {
  const licenseUrls = ['https://huggingface.co/spaces/ritianyu/SplatAnything/raw/bcb83eb8e25b3fafbe52ca319b5c6a050796610a/License.txt', 'https://raw.githubusercontent.com/zju3dv/SplatAnything/4daa26e090968709e63fe47f4b5c59c76fda213e/License.txt'];
  const licenses = await Promise.all(licenseUrls.map(async (url) => ({ url, bytes: await boundedBody(await fetch(url), 64000) })));
  row.licenses = licenses.map(({ url, bytes }) => ({ url, sha256: createHash('sha256').update(bytes).digest('hex'), title: bytes.toString().split('\n')[0] }));
  if (!licenses.every(({ bytes }) => bytes.toString().startsWith('TENCENT HUNYUANWORLD-MIRROR'))) throw new Error('license_changed_review_required');
  const info = await (await fetch('https://huggingface.co/api/spaces/ritianyu/SplatAnything')).json();
  if (info.sha !== 'bcb83eb8e25b3fafbe52ca319b5c6a050796610a' || !info.runtime?.hardware?.current?.startsWith('zero-')) throw new Error('space_changed_or_not_free');
  const form = new FormData();
  for (const input of catalog.captures.slice(0, 4)) form.append('files', new Blob([await readFile(`${directory}/${input.file}`)], { type: 'image/jpeg' }), input.file);
  const signal = AbortSignal.timeout(180000);
  const paths = JSON.parse((await boundedBody(await fetch(`${host}/gradio_api/upload`, { method: 'POST', body: form, signal, redirect: 'error' }), 16000)).toString());
  const session = randomUUID().replaceAll('-', '');
  row.stage = 'preview_inputs';
  await gradioCall(host, 'preview_inputs', [paths.map((path) => ({ path, meta: { _type: 'gradio.FileData' } }))], signal, session);
  row.stage = 'reconstruct';
  const output = await gradioCall(host, 'reconstruct', [null, 'RGB-only', null, 504, 504, .05, false, true, 4, .0018, 99.5, false], signal, session);
  const html = output.filter((part) => typeof part === 'string').join('\n');
  const token = /\/viewer\/([A-Za-z0-9_-]+)/.exec(html)?.[1] ?? /\/download\/([A-Za-z0-9_-]+)/.exec(html)?.[1];
  if (!token) throw new Error('missing_reconstruction_result');
  await mkdir('visual-artifacts/research', { recursive: true });
  const ply = await boundedBody(await fetch(`${host}/download/${token}/gaussians.ply`, { signal, redirect: 'error' }), 128 * 1024 * 1024);
  if (!ply.subarray(0, 4).equals(Buffer.from('ply\n'))) throw new Error('invalid_ply');
  await writeFile('visual-artifacts/research/street-gaussians.ply', ply);
  Object.assign(row, { state: 'reconstructed_unreviewed', bytes: ply.length, sha256: createHash('sha256').update(ply).digest('hex'), header: ply.subarray(0, ply.indexOf(Buffer.from('end_header')) + 10).toString().slice(0,2500), viewerUrl: `${host}/viewer/${token}`, downloadUrl: `${host}/download/${token}/scene.html`, exports: ['gaussians.ply', 'scene.html', 'cameras.json', 'result.zip'], inputCount: 4, resolution: 504 });
} catch (error) { Object.assign(row, { state: 'failed', error: error.message, cause: error.cause ?? null }); }
row.elapsedMs = Date.now() - started;
report.results.push(row);
await writeFile(`${directory}/comparison.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(row));
