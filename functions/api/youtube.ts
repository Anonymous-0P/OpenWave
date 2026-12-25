// Cloudflare Pages entry point, also used by the local dev and preview servers.
import { isVideoResult, type VideoResult } from "../../src/youtube.ts";

type Context = { request: Request; env: { YOUTUBE_API_KEY?: string } };
type Item = {
  id?: { videoId?: unknown };
  snippet?: {
    title?: unknown;
    channelTitle?: unknown;
    thumbnails?: { medium?: { url?: unknown } };
  };
};

const requests: number[] = [];
function response(status: number, data?: VideoResult[]) {
  return new Response(data ? JSON.stringify(data) : null, {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function onRequest({ request, env }: Context) {
  const key = env.YOUTUBE_API_KEY?.trim();
  if (request.method === "HEAD") return response(key ? 204 : 200);
  if (request.method !== "GET") return response(405);
  if (!key) return response(503);
  const site = request.headers.get("sec-fetch-site");
  if (
    (site && site !== "same-origin") ||
    request.headers.get("x-openwave-search") !== "1"
  )
    return response(403);
  const q = new URL(request.url).searchParams.get("q")?.trim();
  if (!q || q.length > 160) return response(400);
  // Best-effort per-instance burst limit. Also set a project quota for public deployments.
  const now = Date.now();
  while (requests.length && requests[0] < now - 60000) requests.shift();
  if (requests.length >= 12) return response(429);
  requests.push(now);
  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.search = new URLSearchParams({
    part: "snippet",
    q,
    type: "video",
    videoEmbeddable: "true",
    videoSyndicated: "true",
    maxResults: "12",
    fields:
      "items(id/videoId,snippet(title,channelTitle,thumbnails/medium/url))",
  }).toString();
  try {
    const upstream = await fetch(url, {
      headers: { "x-goog-api-key": key },
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    });
    if (!upstream.ok)
      return response(
        [400, 401, 403].includes(upstream.status)
          ? 403
          : upstream.status === 429
            ? 429
            : 502,
      );
    const data = (await upstream.json()) as { items?: Item[] };
    if (!Array.isArray(data.items)) return response(502);
    const results = data.items
      .slice(0, 12)
      .map<unknown>((item) => ({
        id: item?.id?.videoId,
        title: item?.snippet?.title,
        channel: item?.snippet?.channelTitle,
        thumbnail: item?.snippet?.thumbnails?.medium?.url,
      }))
      .filter(isVideoResult);
    return response(200, results);
  } catch {
    return response(502);
  }
}
