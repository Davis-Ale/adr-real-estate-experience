import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const directory = 'docs/evidence/real-media';
await mkdir(directory, { recursive: true });
const historical = JSON.parse(execFileSync('git', ['show', '750a8d9:apps/api/src/catalog/west-side-ii.captures.json'], { encoding: 'utf8' }));
const selected = [0, 1, 2, 3, 9, 16].map((index) => historical.captures[index]);
const report = { observedAt: new Date().toISOString(), attribution: '© Grab and KartaView Contributors', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', termsUrl: 'https://kartaview.org/terms', historicalCommit: '750a8d9948fb6b7f747566b8273ea0ea799d9cce', captures: [], gaps: ['No licensed property interior or condominium arrival footage established', 'Historical 2019 coverage; current conditions are not verified', 'Images are not automatically published or approved'] };
for (const item of selected) {
  const metadataUrl = `https://api.kartaview.org/2.0/photo/?id=${item.id}`;
  const response = await fetch(metadataUrl, { signal: AbortSignal.timeout(15000), redirect: 'error' });
  const metadata = await response.json();
  const photo = metadata.result?.data?.[0];
  if (metadata.status?.httpCode !== 200 || photo?.id !== item.id || photo.visibility !== 'public' || photo.autoImgProcessingResult !== 'BLURRED' || Math.abs(Number(photo.lat) - item.latitude) > .00001 || Math.abs(Number(photo.lng) - item.longitude) > .00001) throw new Error('Photo provenance could not be verified');
  const image = await fetch(photo.imageProcUrl, { signal: AbortSignal.timeout(15000), redirect: 'error' });
  if (!image.ok || !image.headers.get('content-type')?.startsWith('image/jpeg')) throw new Error('Image unavailable');
  const bytes = Buffer.from(await image.arrayBuffer());
  if (bytes.length > 8 * 1024 * 1024 || bytes[0] !== 255 || bytes[1] !== 216) throw new Error('Invalid processed image');
  const file = `kartaview-${item.id}.jpg`;
  await writeFile(`${directory}/${file}`, bytes);
  report.captures.push({ id: item.id, sequenceId: photo.sequenceId, sequenceIndex: Number(photo.sequenceIndex), latitude: Number(photo.lat), longitude: Number(photo.lng), heading: Number(photo.heading), shotAt: photo.shotDate, gpsAccuracyMeters: Number(photo.gpsAccuracy), width: Number(photo.width), height: Number(photo.height), url: photo.imageProcUrl, sourceUrl: `https://kartaview.org/details/${photo.sequenceId}/${photo.sequenceIndex}`, metadataUrl, attribution: report.attribution, licenseUrl: report.licenseUrl, file, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, processing: photo.autoImgProcessingResult });
}
await writeFile(`${directory}/catalog.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.captures.map(({ id, bytes, latitude, longitude }) => ({ id, bytes, latitude, longitude }))));
