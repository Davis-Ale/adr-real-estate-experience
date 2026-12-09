import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { get } from 'node:https';
import { isIP } from 'node:net';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export function publicAddress(address: string) {
  if (isIP(address) !== 4) return false;
  const [a, b] = address.split('.').map(Number) as [number, number];
  return a !== 0 && a !== 10 && a !== 127 && a < 224 && !(a === 169 && b === 254) && !(a === 172 && b >= 16 && b <= 31) && !(a === 192 && (b === 168 || b === 0)) && !(a === 100 && b >= 64 && b <= 127) && !(a === 198 && (b === 18 || b === 19));
}

export async function readAuthorizedImage(url: string, signal: AbortSignal) {
  const parsed = new URL(url);
  const hosts = (process.env.VISUAL_INPUT_HOSTS ?? '').split(',').map((host) => host.trim()).filter(Boolean);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || (parsed.port && parsed.port !== '443') || !hosts.includes(parsed.hostname)) throw new Error('input_host_not_allowed');
  const addresses = await lookup(parsed.hostname, { all: true, family: 4 });
  if (!addresses.length || addresses.some((item) => !publicAddress(item.address))) throw new Error('private_input_address');
  const address = addresses[0]!.address;
  return new Promise<{ bytes: Buffer; mime: string }>((accept, reject) => {
    const request = get(parsed, { signal, family: 4, lookup: (_hostname, _options, callback) => callback(null, address, 4) }, (response) => {
      const mime = response.headers['content-type']?.split(';')[0] ?? '';
      if (response.statusCode !== 200 || !['image/png', 'image/jpeg', 'image/webp'].includes(mime)) { response.destroy(); reject(new Error('invalid_input_response')); return; }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 8 * 1024 * 1024) response.destroy(new Error('input_too_large'));
        else chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () => {
        const bytes = Buffer.concat(chunks);
        const valid = mime === 'image/png' ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) : mime === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
        if (!valid) reject(new Error('invalid_input_image'));
        else accept({ bytes, mime });
      });
    });
    request.on('error', reject);
  });
}

export interface VisualArtifactStore {
  put(organizationId: string, sha256: string, bytes: Buffer): Promise<void>;
  read(organizationId: string, sha256: string): Promise<Buffer>;
}

export class FileVisualArtifactStore implements VisualArtifactStore {
  private path(organizationId: string, sha256: string) {
    if (!/^[a-f0-9]{64}$/.test(sha256) || !process.env.VISUAL_ARTIFACT_DIR) throw new Error('artifact_store_unconfigured');
    return join(resolve(process.env.VISUAL_ARTIFACT_DIR), createHash('sha256').update(organizationId).digest('hex'), `${sha256}.mp4`);
  }
  async put(organizationId: string, sha256: string, bytes: Buffer) {
    const file = this.path(organizationId, sha256);
    await mkdir(resolve(file, '..'), { recursive: true });
    try { await writeFile(file, bytes, { flag: 'wx', mode: 0o600 }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
    const stored = await readFile(file);
    if (createHash('sha256').update(stored).digest('hex') !== sha256) throw new Error('artifact_integrity_error');
  }
  async read(organizationId: string, sha256: string) {
    const bytes = await readFile(this.path(organizationId, sha256));
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw new Error('artifact_integrity_error');
    return bytes;
  }
}
