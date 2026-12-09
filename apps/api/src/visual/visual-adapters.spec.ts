import { afterEach, describe, expect, it, vi } from 'vitest';
import { boundedBody, gradioCall } from './visual-adapters.js';
import { publicAddress, readAuthorizedImage } from './visual-storage.js';
import { validateVideo, verifyFreeSpace, visualRevisions } from './visual-adapters.js';
import { readFile } from 'node:fs/promises';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('external visual transport', () => {
  it('validates the actual generated containers and rejects a forged MP4 header', async () => {
    for (const provider of ['wan', 'ltx']) {
      const bytes = await readFile(new URL(`../../../../docs/evidence/visual-2026-12-09/${provider}-calibration.mp4`, import.meta.url));
      const video = validateVideo(bytes);
      expect(video.width).toBeGreaterThanOrEqual(640);
      expect(video.durationSeconds).toBeGreaterThan(1);
      expect(video.durationSeconds).toBeLessThan(2);
    }
    const forged = Buffer.alloc(32);
    forged.writeUInt32BE(32);
    forged.write('ftyp', 4);
    expect(() => validateVideo(forged)).toThrow('invalid_mp4_structure');
  });
  it('requires the reviewed Space revision and ZeroGPU hardware', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ sha: 'changed' })).mockResolvedValueOnce(Response.json({ sha: visualRevisions.wan, runtime: { stage: 'RUNNING', hardware: { current: 'a10g-small' } } })));
    await expect(verifyFreeSpace('wan', AbortSignal.timeout(1000))).rejects.toThrow('provider_revision_changed_review_required');
    await expect(verifyFreeSpace('wan', AbortSignal.timeout(1000))).rejects.toThrow('free_gpu_unavailable');
  });
  it('parses chunked SSE and ignores heartbeats', async () => {
    const chunks = ['event: heartbeat\ndata: null\n\nevent: comp', 'lete\ndata: [{"video":"ok"}]\n\n'];
    const stream = new ReadableStream({ start(controller) { for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk)); controller.close(); } });
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ event_id: 'abc123' })).mockResolvedValueOnce(new Response(stream));
    vi.stubGlobal('fetch', fetcher);
    expect(await gradioCall('https://test.hf.space', 'generate', [], AbortSignal.timeout(1000))).toEqual([{ video: 'ok' }]);
    expect(fetcher.mock.calls.every(([, init]) => init.redirect === 'error' && !init.headers?.Authorization)).toBe(true);
  });
  it('records provider quota failure without automatic retry', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ event_id: 'abc123' })).mockResolvedValueOnce(new Response('event: error\ndata: "GPU quota exceeded"\n\n'));
    vi.stubGlobal('fetch', fetcher);
    await expect(gradioCall('https://test.hf.space', 'generate', [], AbortSignal.timeout(1000))).rejects.toMatchObject({ message: 'provider_quota_or_gpu_unavailable', cause: '"GPU quota exceeded"' });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('rejects truncated streams and oversized responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ event_id: 'abc123' })).mockResolvedValueOnce(new Response('event: heartbeat\ndata: null\n\n')));
    await expect(gradioCall('https://test.hf.space', 'generate', [], AbortSignal.timeout(1000))).rejects.toThrow('incomplete_stream');
    await expect(boundedBody(new Response('12345'), 4)).rejects.toThrow('response_too_large');
  });
  it('blocks unlisted input hosts and private network destinations', async () => {
    vi.stubEnv('VISUAL_INPUT_HOSTS', 'owner.example');
    await expect(readAuthorizedImage('https://127.0.0.1/a.png', AbortSignal.timeout(1000))).rejects.toThrow('input_host_not_allowed');
    for (const ip of ['127.0.0.1', '10.0.0.1', '172.16.0.1', '169.254.169.254', '192.168.1.1', '100.64.0.1', '::1', '0.0.0.0', '224.0.0.1']) expect(publicAddress(ip)).toBe(false);
    expect(publicAddress('8.8.8.8')).toBe(true);
  });
});
