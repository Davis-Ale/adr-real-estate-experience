import { httpUserAgent, orthophoto } from "@adr/shared";

function digits(value: string): boolean {
  return /^\d{1,8}$/.test(value);
}

export async function GET(_request: Request, context: { params: Promise<{ z: string; y: string; x: string }> }) {
  const { z, y, x } = await context.params;
  if (!digits(z) || !digits(y) || !digits(x)) {
    return new Response(null, { status: 400 });
  }

  const upstream = orthophoto.upstream.replace("{z}", z).replace("{y}", y).replace("{x}", x);
  const response = await fetch(upstream, { headers: { "User-Agent": httpUserAgent } });
  if (!response.ok) {
    return new Response(null, { status: response.status });
  }

  return new Response(await response.arrayBuffer(), {
    headers: {
      "Content-Type": response.headers.get("content-type") ?? "image/jpeg",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
