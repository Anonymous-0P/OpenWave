export type Track = {
  id: string;
  title: string;
  artist: string;
  art?: string;
  url: string;
  source: string;
  genre?: string;
  duration?: number;
  info?: string;
  link?: string;
  lyrics?: string;
  album?: string;
  portrait?: string;
  largeArt?: string;
  mirrors?: string[];
};
const cache = new Map<string, { until: number; data: any }>();
export function clearCache() {
  cache.clear();
}
async function request(url: string, signal: AbortSignal) {
  const hit = cache.get(url);
  if (hit && hit.until > Date.now()) return hit.data;
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(14000)]),
    }).catch(() => null);
    if (r?.ok) {
      const data = await r.json();
      if (cache.size >= 60) cache.delete([...cache.keys()][0]);
      cache.set(url, { until: Date.now() + 300000, data });
      return data;
    }
    signal.throwIfAborted();
    if (r && r.status < 500 && r.status !== 429) break;
    const wait = Number(r?.headers.get("Retry-After")) || 0.6 * 2 ** i;
    if (wait > 6 || i === 2) break;
    await new Promise((resolve) => setTimeout(resolve, wait * 1000));
  }
  throw Error("Source unavailable or rate limited. Try again later.");
}
const enc = encodeURIComponent;
const api = "https://api.audius.co/v1/tracks";
export const safe = (s: unknown) =>
  typeof s === "string" && /^https:\/\/[^/]+\//.test(s) ? s : undefined;
export function unique(list: Track[]) {
  const seen = new Set();
  return list.filter((t) => {
    const k = JSON.stringify([t.artist, t.title]).toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
type Search = (q: string, s: AbortSignal, page: number) => Promise<Track[]>;
export const providers: Record<string, Search> = {
  Audius: async (q, s, p) => {
    const { data } = await request(
      api +
        (q ? "/search?query=" + enc(q) : "/trending?time=week") +
        "&limit=30&offset=" +
        p * 30,
      s,
    );
    return mapAudius(data);
  },
  Jamendo: async (q, s, p) => {
    const id = localStorage.jamendo;
    if (!id) throw Error("Enter a public Jamendo client ID in Settings.");
    const { results, headers } = await request(
      "https://api.jamendo.com/v3.0/tracks/?format=json&limit=30&offset=" +
        p * 30 +
        "&client_id=" +
        enc(id) +
        "&search=" +
        enc(q) +
        "&order=popularity_total",
      s,
    );
    if (headers?.status !== "success" || !Array.isArray(results)) {
      if (Number(headers?.code) === 5)
        throw Error(
          "Jamendo rejected this client ID. Check the public Client ID in Settings.",
        );
      throw Error("Jamendo is unavailable. Check the app quota and try again.");
    }
    return results
      .filter(
        (t: any) =>
          safe(t?.audio) &&
          typeof t.name === "string" &&
          typeof t.artist_name === "string",
      )
      .map((t: any) => ({
        id: "j" + t.id,
        title: t.name,
        artist: t.artist_name,
        url: t.audio,
        art: safe(t.image),
        album: typeof t.album_name === "string" ? t.album_name : undefined,
        duration: Number(t.duration),
        link: safe(t.shareurl),
        source: "Jamendo",
      }));
  },
  Archive: async (q, s, p) => {
    const query =
      'mediatype:audio AND licenseurl:"https://creativecommons.org/publicdomain/zero/1.0/" AND (' +
      (q.replace(/[^\p{L}\p{M}\p{N} ]/gu, " ").trim() || "music") +
      ")";
    const { response } = await request(
      "https://archive.org/advancedsearch.php?output=json&fl[]=identifier&rows=6&page=" +
        (p + 1) +
        "&q=" +
        enc(query),
      s,
    );
    const items = await Promise.all(
      response.docs.map(async ({ identifier: id }: { identifier: string }) => {
        if (!/^[\w.-]+$/.test(id)) return [];
        const { metadata: m, files } = await request(
          "https://archive.org/metadata/" + id,
          s,
        );
        if (
          !/^https?:\/\/creativecommons.org\/publicdomain\/zero\/1\.0\/?$/.test(
            m.licenseurl,
          ) ||
          m["access-restricted"]
        )
          return [];
        return files
          .filter(
            (f: any) =>
              !f.private &&
              f.source === "original" &&
              /\.(mp3|flac|ogg|wav|opus|m4a)$/i.test(f.name),
          )
          .slice(0, 20)
          .map((f: any) => ({
            source: "Archive",
            id: id + "/" + f.name,
            artist: String(m.creator || m.title),
            title: String(f.title || f.name),
            album: typeof f.album === "string" ? f.album : undefined,
            art: "https://archive.org/services/img/" + id,
            url: "https://archive.org/download/" + id + "/" + enc(f.name),
            link: "https://archive.org/details/" + id,
            info: String(f.format || "Original"),
          }));
      }),
    );
    return items.flat();
  },
};

export function localMatches(list: Track[], query: string, page: number) {
  const words = query.normalize().toLowerCase().trim().split(/\s+/);
  return list
    .filter((t) => {
      const field = [t.title, t.artist, t.genre, t.album]
        .join(" ")
        .normalize()
        .toLowerCase();
      return words.every((w) => field.includes(w));
    })
    .slice(page * 30, page * 30 + 30);
}

function mapAudius(data: unknown[]): Track[] {
  return data
    .filter(
      (t: any) =>
        t?.is_streamable &&
        !t.is_stream_gated &&
        !t.is_unlisted &&
        /^[a-zA-Z0-9]+$/.test(t.id) &&
        typeof t.title === "string" &&
        typeof t.user?.name === "string",
    )
    .map((t: any) => ({
      id: "a" + t.id,
      title: t.title,
      artist: t.user.name,
      genre: String(t.genre || ""),
      duration: Number(t.duration),
      ...audiusArt(t.artwork),
      largeArt: safe(t.artwork?.["1000x1000"]),
      portrait: safe(t.user.profile_picture?.["480x480"]),
      album:
        typeof t.album_backlink?.playlist_name === "string"
          ? t.album_backlink.playlist_name
          : undefined,
      url: api + "/" + t.id + "/stream",
      source: "Audius",
      link: "https://audius.co" + t.permalink,
    }));
}

function audiusArt(artwork: any) {
  const art = safe(artwork?.["480x480"]) || safe(artwork?.["150x150"]);
  const mirrors: string[] = [];
  if (art && URL.canParse(art) && Array.isArray(artwork?.mirrors)) {
    for (const origin of artwork.mirrors.slice(0, 3)) {
      if (typeof origin === "string" && /^https:\/\/[\w.-]+$/.test(origin))
        mirrors.push(origin + new URL(art).pathname);
    }
  }
  return { art, mirrors };
}

export type Collection = {
  name: string;
  artist: string;
  art?: string;
  mirrors?: string[];
  kind: "Albums" | "Artists" | "Playlists";
  remoteId?: string;
  tracks: Track[];
};
export async function searchCollections(
  term: string,
  signal: AbortSignal,
): Promise<Collection[]> {
  const { data } = await request(
    "https://api.audius.co/v1/search/full?query=" + enc(term),
    signal,
  );
  return (["albums", "playlists"] as const).flatMap((key) =>
    (data?.[key] || [])
      .filter(
        (p: any) =>
          p &&
          /^[a-zA-Z0-9]+$/.test(p.id) &&
          !p.is_private &&
          !p.is_stream_gated &&
          typeof p.playlist_name === "string" &&
          typeof p.user?.name === "string" &&
          p.track_count > 0,
      )
      .map((p: any) => ({
        kind: key === "albums" ? "Albums" : "Playlists",
        name: p.playlist_name,
        artist: p.user.name,
        remoteId: p.id,
        tracks: [],
        ...audiusArt(p.artwork),
      })),
  );
}
export async function collectionTracks(
  collection: Collection,
  signal: AbortSignal,
) {
  const { data } = await request(
    "https://api.audius.co/v1/playlists/" +
      enc(collection.remoteId!) +
      "/tracks",
    signal,
  );
  return mapAudius(data).map((t) =>
    collection.kind === "Albums" ? { ...t, album: collection.name } : t,
  );
}
