import { createHash } from 'node:crypto';

export const visualProviders = {
  wan: { host: 'https://prithivmlmods-wan2-2-fast.hf.space', space: 'prithivMLmods/Wan2.2-Fast', model: 'Wan-AI/Wan2.2-I2V-A14B-Diffusers', licenseUrl: 'https://huggingface.co/Wan-AI/Wan2.2-I2V-A14B-Diffusers', commercial: 'review-required', quotaSeconds: 120 },
  ltx: { host: 'https://lightricks-ltx-video-distilled.hf.space', space: 'Lightricks/ltx-video-distilled', model: 'Lightricks/LTX-Video-0.9.8-13B-distilled', licenseUrl: 'https://huggingface.co/Lightricks/LTX-Video/blob/main/LTX-Video-Open-Weights-License-0.X.txt', commercial: 'conditional', quotaSeconds: 120 },
  vggt: { host: 'https://facebook-vggt.hf.space', space: 'facebook/vggt', model: 'facebook/VGGT-1B', licenseUrl: 'https://huggingface.co/facebook/VGGT-1B', commercial: 'blocked', quotaSeconds: 120 },
  splatanything: { host: 'https://ritianyu-splatanything.hf.space', space: 'ritianyu/SplatAnything', model: 'ritianyu/SplatAnything', licenseUrl: 'https://huggingface.co/spaces/ritianyu/SplatAnything/blob/main/License.txt', commercial: 'blocked-pending-review', quotaSeconds: 120 },
} as const;

export type VisualInput = { bytes: Uint8Array; mime: string; prompt: string; seed: number; seconds: number };
export type VisualOutput = { bytes: Buffer; sha256: string; mime: 'video/mp4'; width: number; height: number; durationSeconds: number };
export interface VisualAdapter {
  readonly provider: 'wan' | 'ltx';
  generate(input: VisualInput, signal: AbortSignal): Promise<VisualOutput>;
}

export const VISUAL_ADAPTERS = Symbol('VISUAL_ADAPTERS');
export const VISUAL_ARTIFACT_STORE = Symbol('VISUAL_ARTIFACT_STORE');

export const visualRevisions = { wan: '6b9a3444d2aa8dd2d1e130370bbd22471114759b', ltx: '8a42e93469c66b62d794b83a4233f5fc8439e2b5' } as const;

export async function verifyFreeSpace(provider: 'wan' | 'ltx', signal: AbortSignal) {
  const response = await fetch(`https://huggingface.co/api/spaces/${visualProviders[provider].space}`, { redirect: 'error', signal });
  const info = JSON.parse((await boundedBody(response, 64000)).toString()) as { sha?: string; runtime?: { stage?: string; hardware?: { current?: string } } };
  if (info.sha !== visualRevisions[provider]) throw new Error('provider_revision_changed_review_required');
  if (info.runtime?.stage !== 'RUNNING' || !info.runtime.hardware?.current?.startsWith('zero-')) throw new Error('free_gpu_unavailable');
}

export async function boundedBody(response: Response, max: number): Promise<Buffer> {
  if (!response.ok) throw new Error(`http_${response.status}`);
  if (!response.body) throw new Error('empty_response');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) return Buffer.concat(chunks);
      size += part.value.byteLength;
      if (size > max) throw new Error('response_too_large');
      chunks.push(part.value);
    }
  } finally { await reader.cancel(); }
}

export function validateVideo(bytes: Buffer): VisualOutput {
  if (bytes.length < 32 || bytes.length > 24 * 1024 * 1024 || bytes.toString('ascii', 4, 8) !== 'ftyp') throw new Error('invalid_mp4');
  function boxes(start: number, end: number) {
    const result: Array<{ type: string; start: number; end: number; payload: number }> = [];
    while (start < end) {
      if (end - start < 8) throw new Error('invalid_mp4_box');
      let size = bytes.readUInt32BE(start);
      let header = 8;
      if (size === 1) { if (end - start < 16) throw new Error('invalid_mp4_box'); size = Number(bytes.readBigUInt64BE(start + 8)); header = 16; }
      if (size === 0) size = end - start;
      if (size < header || !Number.isSafeInteger(size) || start + size > end) throw new Error('invalid_mp4_box');
      result.push({ type: bytes.toString('ascii', start + 4, start + 8), start, end: start + size, payload: start + header });
      start += size;
    }
    return result;
  }
  const top = boxes(0, bytes.length);
  const moov = top.find((box) => box.type === 'moov');
  if (!moov || !top.some((box) => box.type === 'mdat' && box.end > box.payload)) throw new Error('invalid_mp4_structure');
  const children = boxes(moov.payload, moov.end);
  const mvhd = children.find((box) => box.type === 'mvhd');
  if (!mvhd || mvhd.end - mvhd.payload < 32) throw new Error('invalid_mp4_duration');
  const version = bytes[mvhd.payload];
  if (version !== 0 && version !== 1) throw new Error('invalid_mp4_duration');
  const timescale = bytes.readUInt32BE(mvhd.payload + (version === 0 ? 12 : 20));
  const duration = version === 0 ? bytes.readUInt32BE(mvhd.payload + 16) : Number(bytes.readBigUInt64BE(mvhd.payload + 24));
  const durationSeconds = duration / timescale;
  let width = 0;
  let height = 0;
  for (const track of children.filter((box) => box.type === 'trak')) {
    const header = boxes(track.payload, track.end).find((box) => box.type === 'tkhd');
    if (!header || header.end - header.payload < 84) continue;
    width = Math.max(width, bytes.readUInt32BE(header.end - 8) / 65536);
    height = Math.max(height, bytes.readUInt32BE(header.end - 4) / 65536);
  }
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || durationSeconds > 10 || width < 16 || height < 16 || width > 4096 || height > 4096) throw new Error('invalid_mp4_dimensions_or_duration');
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex'), mime: 'video/mp4', width, height, durationSeconds };
}

export async function gradioCall(host: string, endpoint: string, data: unknown[], signal: AbortSignal, sessionHash?: string): Promise<unknown[]> {
  const submitted = await fetch(`${host}/gradio_api/call/${endpoint}`, { method: 'POST', redirect: 'error', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data, ...(sessionHash ? { session_hash: sessionHash } : {}) }) });
  const job = JSON.parse((await boundedBody(submitted, 8192)).toString()) as { event_id?: string };
  if (!job.event_id || !/^[a-zA-Z0-9_-]{1,128}$/.test(job.event_id)) throw new Error('invalid_event_id');
  const response = await fetch(`${host}/gradio_api/call/${endpoint}/${job.event_id}`, { redirect: 'error', signal });
  if (!response.ok || !response.body) throw new Error(`stream_http_${response.status}`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) throw new Error('incomplete_stream');
      size += chunk.value.byteLength;
      if (size > 36 * 1024 * 1024) throw new Error('response_too_large');
      buffer += decoder.decode(chunk.value, { stream: true }).replace(/\r/g, '');
      let boundary: number;
      while ((boundary = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const event = frame.split('\n').find((line) => line.startsWith('event:'))?.slice(6).trim();
        const value = frame.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n');
        if (event === 'error') throw new Error(/quota|exceeded|GPU/i.test(value) ? 'provider_quota_or_gpu_unavailable' : 'provider_error', { cause: value.slice(0, 1500) });
        if (event === 'complete') {
          const result: unknown = JSON.parse(value);
          if (!Array.isArray(result)) throw new Error('invalid_result');
          return result;
        }
      }
    }
  } finally { await reader.cancel(); }
}

export class WanAdapter implements VisualAdapter {
  readonly provider = 'wan' as const;
  async generate(input: VisualInput, signal: AbortSignal) {
    await verifyFreeSpace('wan', signal);
    const data = await gradioCall(visualProviders.wan.host, 'generate_video', [`data:${input.mime};base64,${Buffer.from(input.bytes).toString('base64')}`, input.prompt, 4, 'distortion, invented structures, altered geometry, people, text', input.seconds, 1, 1, input.seed, false], signal);
    const output = data[0] as { video?: unknown } | undefined;
    if (typeof output?.video !== 'string' || !output.video.startsWith('data:video/mp4;base64,')) throw new Error('invalid_video_result');
    return validateVideo(Buffer.from(output.video.slice(22), 'base64'));
  }
}

export class LtxAdapter implements VisualAdapter {
  readonly provider = 'ltx' as const;
  async generate(input: VisualInput, signal: AbortSignal) {
    await verifyFreeSpace('ltx', signal);
    const host = visualProviders.ltx.host;
    const form = new FormData();
    form.append('files', new Blob([new Uint8Array(input.bytes)], { type: input.mime }), 'authorized-input.png');
    const uploaded = await fetch(`${host}/gradio_api/upload`, { method: 'POST', redirect: 'error', signal, body: form });
    const paths: unknown = JSON.parse((await boundedBody(uploaded, 8192)).toString());
    if (!Array.isArray(paths) || typeof paths[0] !== 'string' || !paths[0].startsWith('/')) throw new Error('invalid_upload');
    const data = await gradioCall(host, 'image_to_video', [input.prompt, 'distortion, invented structures, altered geometry, people, text', { path: paths[0], meta: { _type: 'gradio.FileData' } }, null, 384, 640, 'image-to-video', input.seconds, 9, input.seed, false, 1, false], signal);
    const output = data[0] as { video?: { url?: string } } | undefined;
    const url = output?.video?.url;
    if (!url || new URL(url).origin !== host || !new URL(url).pathname.startsWith('/gradio_api/file=')) throw new Error('invalid_video_result');
    return validateVideo(await boundedBody(await fetch(url, { redirect: 'error', signal }), 24 * 1024 * 1024));
  }
}
