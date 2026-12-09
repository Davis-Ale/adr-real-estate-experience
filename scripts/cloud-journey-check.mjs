import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createHmac, randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { isolatedDatabaseUrl } from './test-database.mjs';

if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('Run only on a disposable GitHub cloud runner');
const databaseUrl = isolatedDatabaseUrl();
const requireApi = createRequire(new URL('../apps/api/package.json', import.meta.url));
const { PrismaPg } = await import(pathToFileURL(requireApi.resolve('@prisma/adapter-pg')).href);
const { PrismaClient } = await import('../packages/database/dist/index.js');
const { referenceProperty, readOverpassPlaces } = await import('../packages/shared/dist/index.js');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
const secret = randomBytes(32).toString('hex');
await mkdir('cloud-evidence', { recursive: true });
const processes = [];
const report = { database: new URL(databaseUrl).pathname, productionAccess: false, checks: [], errors: [] };
let browser;
function launch(args, env) {
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
  let output = '';
  child.stdout.on('data', (part) => { output = (output + part).slice(-12000); });
  child.stderr.on('data', (part) => { output = (output + part).slice(-12000); });
  child.on('exit', () => { report[args[0]] = output; });
  processes.push(child);
  return child;
}
async function ready(url) {
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(url)).ok) return; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Service unavailable: ${url}`);
}
try {
  const organization = await prisma.organization.create({ data: { name: 'ADR isolated visual validation', slug: 'adr-cloud-test' } });
  const property = await prisma.property.create({ data: { organizationId: organization.id, title: referenceProperty.title, address: referenceProperty.address, city: referenceProperty.city, state: referenceProperty.state, neighborhood: referenceProperty.neighborhood, condominiumName: referenceProperty.condominiumName, latitude: referenceProperty.position.latitude, longitude: referenceProperty.position.longitude, sourceName: referenceProperty.sourceName, sourceUrl: referenceProperty.sourceUrl, status: 'ACTIVE' } });
  const experience = await prisma.experience.create({ data: { organizationId: organization.id, propertyId: property.id, title: 'West Side II · Validação isolada', slug: 'west-side-ii', status: 'PUBLISHED' } });
  const scene = await prisma.experienceScene.create({ data: { experienceId: experience.id, type: 'NEIGHBORHOOD', position: 0 } });
  const sourcePlaces = readOverpassPlaces(JSON.parse(await readFile('apps/api/src/catalog/west-side-ii.overpass.json', 'utf8')), referenceProperty.position);
  const stop = sourcePlaces.find((place) => place.category === 'bakery') ?? sourcePlaces[0];
  const place = await prisma.place.create({ data: { experienceSceneId: scene.id, name: stop.name, provider: stop.provider, providerPlaceId: stop.providerPlaceId, category: stop.category, latitude: stop.latitude, longitude: stop.longitude } });
  launch(['apps/api/dist/main.js'], { DATABASE_URL: databaseUrl, NODE_ENV: 'test', PORT: '3101', JWT_SECRET: secret, WEB_ORIGIN: 'http://127.0.0.1:3100', VISUAL_GENERATION_ENABLED: 'false' });
  await ready('http://127.0.0.1:3101/health');
  const catalog = JSON.parse(await readFile('docs/evidence/real-media/catalog.json', 'utf8'));
  const photo = catalog.captures[0];
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const claims = Buffer.from(JSON.stringify({ sub: 'cloud-validation', organizationId: organization.id, role: 'ADMIN', iss: 'adr-real-estate', aud: 'adr-api', exp: Math.floor(Date.now()/1000)+900 })).toString('base64url');
  const token = `${header}.${claims}.${createHmac('sha256', secret).update(`${header}.${claims}`).digest('base64url')}`;
  const approval = await fetch(`http://127.0.0.1:3101/organizations/${organization.id}/experiences/west-side-ii/media`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ sceneId: 'street', commercialUseConfirmed: true, assets: [{ kind: 'image', url: photo.url, sourceName: `${catalog.attribution} · ${photo.shotAt.slice(0,10)}`, sourceUrl: photo.sourceUrl, licenseUrl: photo.licenseUrl, fidelity: 'documentary' }] }) });
  assert.equal(approval.status, 201, await approval.text());
  report.checks.push('Real registry approval and PostgreSQL persistence');
  launch(['apps/web/node_modules/next/dist/bin/next', 'start', 'apps/web', '-p', '3100', '-H', '127.0.0.1'], { NODE_ENV: 'production', API_URL: 'http://127.0.0.1:3101' });
  await ready('http://127.0.0.1:3100');
  browser = await chromium.launch({ headless: true });
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    page.on('pageerror', (error) => report.errors.push(error.message));
    const tileRequests = [];
    page.on('request', (request) => { if (request.url().includes('/tiles/')) tileRequests.push(request.url()); });
    await page.goto('http://127.0.0.1:3100/e/west-side-ii?org=adr-cloud-test');
    await page.locator('.journey-media img').waitFor();
    await page.waitForFunction(() => document.querySelector('.journey-media img')?.naturalWidth > 0);
    await page.screenshot({ path: `cloud-evidence/street-${viewport.width}.png`, fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.locator(`[data-scene="place:${place.id}"]`).waitFor({ timeout: 20000 });
    assert.match(await page.locator('.journey-availability').innerText(), /indisponível/);
    await page.screenshot({ path: `cloud-evidence/missing-interior-${viewport.width}.png`, fullPage: true });
    await page.locator(`[data-scene="property:${property.id}"]`).waitFor({ timeout: 12000 });
    await page.screenshot({ path: `cloud-evidence/arrival-missing-${viewport.width}.png`, fullPage: true });
    assert.equal(tileRequests.length, 0);
    report.checks.push(`Automatic street → uncovered real stop → property; ${viewport.width}px; no map tiles; no invented interiors`);
    await context.close();
  }
  assert.equal(report.errors.length, 0, JSON.stringify(report.errors));
  report.state = 'passed-with-documented-media-gaps';
} catch (error) { report.state = 'failed'; report.errors.push(error.stack); process.exitCode = 1; }
finally {
  await browser?.close();
  for (const child of processes) child.kill('SIGTERM');
  await prisma.$disconnect();
  await writeFile('cloud-evidence/journey.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ state: report.state, checks: report.checks, errors: report.errors }));
}
