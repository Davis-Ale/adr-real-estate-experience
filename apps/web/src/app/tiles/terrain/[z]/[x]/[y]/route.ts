import { httpUserAgent, terrain } from "@adr/shared";

function digits(value: string): boolean {
  return /^\d{1,8}$/.test(value);
}

export async function GET(_request: Request, context: { params: Promise<{ z: string; x: string; y: string }> }) {
  const { z, x, y } = await context.params;
  if (!digits(z) || !digits(x) || !digits(y)) {
    return new Response(null, { status: 400 });
  }

  const upstream = terrain.upstream.replace("{z}", z).replace("{x}", x).replace("{y}", y);
  const response = await fetch(upstream, { headers: { "User-Agent": httpUserAgent } });
  if (!response.ok) {
    return new Response(null, { status: response.status });
  }

  return new Response(await response.arrayBuffer(), {
    headers: {
      "Content-Type": response.headers.get("content-type") ?? "image/png",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
