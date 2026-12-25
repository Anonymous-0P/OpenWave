import { isVideoResult, parseYouTubeLink, type VideoResult } from "./youtube";

const endpoint = "./api/youtube";
const wiki = "https://www.wikidata.org/w/api.php";
const wikipedia = "https://en.wikipedia.org/w/api.php";
const embed = "https://www.youtube.com/oembed";
const cache = new Map<string, { until: number; items: VideoResult[] }>();
export function clearVideoCache() {
  cache.clear();
}

export async function hasVideoSearchKey(signal: AbortSignal) {
  try {
    const response = await fetch(endpoint, {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
    });
    return response.status === 204;
  } catch {
    return false;
  }
}

async function dataApi(term: string, signal: AbortSignal) {
  const response = await fetch(
    endpoint + "?" + new URLSearchParams({ q: term }),
    {
      headers: { "x-openwave-search": "1" },
      cache: "no-store",
      signal,
    },
  );
  if (response.status === 429)
    throw Error("Too many searches. Try again in a minute.");
  if (response.status === 403)
    throw Error(
      "YouTube rejected this search. Check the server key and quota.",
    );
  if (!response.ok)
    throw Error("YouTube search is unavailable. Try again later.");
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw Error("Unexpected search response.");
  return data.filter(isVideoResult);
}

// On installations without Google credentials, use only published links from
// Wikimedia's public APIs. Never guess video IDs or query YouTube search HTML.
async function wikimedia<T extends object>(
  site: string,
  params: Record<string, string>,
  signal: AbortSignal,
) {
  const url =
    site +
    "?" +
    new URLSearchParams({
      format: "json",
      formatversion: "2",
      origin: "*",
      ...params,
    });
  const res = await fetch(url, {
    signal,
    credentials: "omit",
    headers: { "Api-User-Agent": "OpenWave/1.0 (" + location.origin + "/)" },
  });
  if (!res.ok) throw Error("Video index unavailable. Try again later.");
  const data = (await res.json()) as T & { error?: unknown };
  if (data.error) throw Error("Video index unavailable. Try again later.");
  return data;
}

function normalize(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
}

type Article = { title: string; index: number; extlinks?: { url?: string }[] };
async function articleLinks(term: string, signal: AbortSignal) {
  const result = await wikimedia<{ query?: { pages?: Article[] } }>(
    wikipedia,
    {
      action: "query",
      generator: "prefixsearch",
      gpssearch: term,
      gpslimit: "10",
      prop: "extlinks",
      elprotocol: "https",
      elquery: "www.youtube.com",
      ellimit: "50",
    },
    signal,
  );
  const title = normalize(term);
  const pages = (result.query?.pages || []).filter((page) =>
    normalize(page.title).startsWith(title),
  );
  // Prioritize the song entry over a similarly named film or artist.
  const rank = (page: Article) =>
    /\((?:[^)]* )?(song|single|music video)\)$/i.test(page.title)
      ? 0
      : page.index;
  return pages
    .sort((a, b) => rank(a) - rank(b))
    .flatMap((page) =>
      (page.extlinks || []).flatMap((link) => {
        const video =
          typeof link.url === "string" && parseYouTubeLink(link.url);
        return video && video.kind === "video" ? [video.id] : [];
      }),
    );
}

async function recordingLinks(term: string, signal: AbortSignal) {
  // P175 = performer, P1651 = YouTube video ID.
  const data = await wikimedia<{ query?: { search?: { title: string }[] } }>(
    wiki,
    {
      action: "query",
      list: "search",
      srsearch: normalize(term) + " haswbstatement:P1651 haswbstatement:P175",
      srprop: "",
      srlimit: "4",
    },
    signal,
  );
  const ids = (data.query?.search || [])
    .map((item) => item.title)
    .filter((id) => /^Q\d+$/.test(id));
  if (!ids.length) return [];
  type Entity = {
    claims?: {
      P1651?: {
        rank: string;
        mainsnak?: { datavalue?: { value?: unknown } };
      }[];
    };
  };
  const entities = await wikimedia<{ entities: Record<string, Entity> }>(
    wiki,
    {
      action: "wbgetentities",
      ids: ids.join("|"),
      props: "claims",
    },
    signal,
  );
  return ids.flatMap((id) =>
    (entities.entities[id]?.claims?.P1651 || []).flatMap((claim) => {
      const value = claim.mainsnak?.datavalue?.value;
      return claim.rank !== "deprecated" &&
        typeof value === "string" &&
        /^[\w-]{11}$/.test(value)
        ? [value]
        : [];
    }),
  );
}

async function linkedVideos(term: string, signal: AbortSignal) {
  const words = normalize(term).split(" ");
  const ids = new Set<string>();
  const matches: VideoResult[] = [];
  let indexAvailable = false;
  let lookupFailed = false;
  for (const find of [articleLinks, recordingLinks]) {
    let links: string[];
    try {
      links = await find(term, signal);
      indexAvailable = true;
    } catch {
      signal.throwIfAborted();
      continue;
    }
    const candidates = links.filter((id) => !ids.has(id));
    for (const id of candidates) ids.add(id);
    const unique = [...new Set(candidates)].slice(0, 6);
    // Validate every candidate against YouTube's oEmbed metadata. Never render
    // remote HTML or load the player before a listener chooses a result.
    for (let i = 0; i < unique.length; i += 3) {
      const group = await Promise.all(
        unique.slice(i, i + 3).map(async (id) => {
          const params = new URLSearchParams({
            url: "https://www.youtube.com/watch?v=" + id,
            format: "json",
          });
          try {
            const res = await fetch(embed + "?" + params, {
              credentials: "omit",
              signal,
            });
            if (!res.ok) {
              if (res.status === 429 || res.status >= 500) lookupFailed = true;
              return;
            }
            const meta = await res.json();
            const item = {
              id,
              title: meta.title,
              channel: meta.author_name,
              thumbnail: meta.thumbnail_url,
            };
            if (!isVideoResult(item)) return;
            const title = normalize(item.title + " " + item.channel);
            if (words.every((word) => title.includes(word))) return item;
          } catch {
            signal.throwIfAborted();
            lookupFailed = true;
          }
        }),
      );
      for (const item of group) if (item) matches.push(item);
    }
    if (matches.length >= 2) break;
  }
  if (!matches.length && (!indexAvailable || lookupFailed))
    throw Error("Video search is temporarily unavailable. Try again later.");
  return matches;
}

export async function searchVideos(
  term: string,
  configured: boolean,
  signal: AbortSignal,
) {
  const key = JSON.stringify([configured, term.toLowerCase()]);
  const hit = cache.get(key);
  if (!localStorage.privateMode && hit && hit.until > Date.now())
    return hit.items;
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
  const items = await (configured ? dataApi : linkedVideos)(term, deadline);
  deadline.throwIfAborted();
  if (!localStorage.privateMode && items.length) {
    if (cache.size >= 10) cache.delete([...cache.keys()][0]);
    cache.set(key, { until: Date.now() + 180000, items });
  }
  return items;
}
