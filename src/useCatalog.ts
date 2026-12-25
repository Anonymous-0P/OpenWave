import { useEffect, useState } from "react";
import {
  localMatches,
  providers,
  unique,
  collectionTracks,
  searchCollections,
  type Track,
  type Collection,
} from "./providers";
import { usePlayer } from "./player";
export const categories = ["Tracks", "Artists", "Albums", "Playlists"];
export const genres = [
  "Bollywood",
  "Hindi",
  "Punjabi",
  "Tamil",
  "Telugu",
  "Malayalam",
  "Kannada",
  "Bengali",
  "Marathi",
  "Ghazal",
  "Indian classical",
  "Bhangra",
  "K-pop",
  "Afrobeats",
  "Latin",
  "Country",
  "R&B",
  "Metal",
  "Reggae",
  "Folk",
  "Electronic",
  "Hip-Hop",
  "Jazz",
  "Ambient",
  "Rock",
  "Pop",
];
export function groupTracks(tracks: Track[], kind: string): Collection[] {
  const map = new Map<string, Collection>();
  if (kind !== "Albums" && kind !== "Artists") return [];
  for (const t of tracks) {
    const portrait = kind === "Artists";
    const name = portrait ? t.artist : t.album;
    if (!name) continue;
    const key = JSON.stringify([name, t.artist]).toLowerCase();
    if (!map.has(key))
      map.set(key, {
        name,
        artist: t.artist,
        kind,
        art: (portrait && t.portrait) || t.art,
        mirrors:
          portrait && t.portrait && t.art
            ? [t.art, ...(t.mirrors || [])]
            : t.mirrors,
        tracks: [],
      });
    map.get(key)!.tracks.push(t);
  }
  return [...map.values()];
}
export function playlistGroups(
  keys: string[],
  lists: Record<string, Track[]>,
  term = "",
): Collection[] {
  return keys
    .filter((k) => k.toLowerCase().includes(term.toLowerCase().trim()))
    .map((k) => ({
      name: k.slice(1),
      kind: "Playlists",
      artist: lists[k].length === 1 ? "1 track" : lists[k].length + " tracks",
      art: lists[k][0]?.art,
      tracks: lists[k],
    }));
}
export function useCollections(term: string, enabled: boolean) {
  const [items, set] = useState<Collection[]>([]);
  const [status, message] = useState("");
  useEffect(() => {
    set([]);
    message("");
    if (!enabled || !term.trim() || !navigator.onLine) return;
    const c = new AbortController();
    message("Looking for collections…");
    const id = setTimeout(
      () =>
        searchCollections(term, c.signal)
          .then((result) => {
            if (!c.signal.aborted) {
              set(result);
              message("");
            }
          })
          .catch(() => {
            if (!c.signal.aborted)
              message("Audius collections are unavailable.");
          }),
      300,
    );
    return () => {
      clearTimeout(id);
      c.abort();
    };
  }, [term, enabled]);
  return { items, status };
}
export function useCatalog(
  page: string,
  source: string,
  q: string,
  offset: number,
  collection?: Collection,
) {
  const lists = usePlayer((s) => s.lists);
  const [homeTracks, setHome] = useState<Track[]>([]);
  const [results, setResults] = useState<Track[]>([]),
    [busy, loading] = useState(true),
    [status, setStatus] = useState(""),
    [recent, setRecent] = useState<string[]>(
      JSON.parse(localStorage.recent || "[]"),
    );
  useEffect(() => {
    setStatus("");
    setResults([]);
    loading(false);
    if (collection) {
      if (!collection.remoteId) {
        setResults(collection.tracks);
        return;
      }
      const controller = new AbortController();
      loading(true);
      collectionTracks(collection, controller.signal)
        .then((items) => {
          if (controller.signal.aborted) return;
          setResults(unique(items));
          loading(false);
          if (!items.length)
            setStatus("This collection has no streamable tracks.");
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setStatus("Could not load this collection.");
            loading(false);
          }
        });
      return () => controller.abort();
    }
    if (
      !["Home", "Search", "Discover"].includes(page) ||
      source === "YouTube" ||
      (page === "Search" && !q.trim())
    )
      return;
    const c = new AbortController(),
      s = c.signal;
    if (
      page !== "Home" &&
      (source === "Local" || (!navigator.onLine && source === "Combined"))
    ) {
      loading(false);
      setStatus(navigator.onLine ? "" : "Offline · Searching local files");
      setResults(localMatches(lists.Local, q, offset));
      return;
    }
    if (!navigator.onLine) {
      loading(false);
      setResults([]);
      setStatus("Offline · Open Local files to listen.");
      return;
    }
    loading(true);
    setStatus("");
    const id = setTimeout(
      async () => {
        try {
          let data: Track[];
          if (source === "Combined") {
            const names = [
              "Audius",
              ...(localStorage.jamendo ? ["Jamendo"] : []),
            ];
            const local = localMatches(lists.Local, q, offset);
            const remote = await Promise.allSettled(
              names.map((k) => providers[k](q, s, offset)),
            );
            if (s.aborted) return;
            const groups = remote.map((r) =>
              r.status === "fulfilled" ? r.value : [],
            );
            data = [
              ...local,
              ...Array.from({ length: 30 }, (_, i) =>
                groups.flatMap((g) => (g[i] ? [g[i]] : [])),
              ).flat(),
            ];
            const errors = remote.flatMap((r, i) =>
              r.status === "rejected"
                ? [names[i] + ": " + String(r.reason)]
                : [],
            );
            if (errors.length) setStatus(errors.join(" · "));
            if (!data.length && errors.length) {
              data = await providers.Archive(q, s, offset);
              if (!s.aborted)
                setStatus(errors.join(" · ") + " · Archive fallback");
            }
          } else
            try {
              data = await providers[source](q, s, offset);
            } catch (e) {
              if (source !== "Audius" || s.aborted) throw e;
              setStatus("Audius unavailable · Trying Archive");
              data = await providers.Archive(q, s, offset);
              if (!s.aborted)
                setStatus("Audius unavailable · Showing Archive results");
            }
          if (s.aborted) return;
          const tracks = unique(data);
          setResults(tracks);
          if (page === "Home") setHome(tracks);
          if (!data.length)
            setStatus("No audio tracks found. Try another source or search.");
          if (q && !localStorage.privateMode) {
            const r = [q, ...recent.filter((x) => x !== q)].slice(0, 5);
            localStorage.recent = JSON.stringify(r);
            setRecent(r);
          }
        } catch (e) {
          if (!s.aborted) {
            setResults([]);
            setStatus(String(e));
          }
        } finally {
          if (!s.aborted) loading(false);
        }
      },
      q ? 380 : 0,
    );
    return () => {
      clearTimeout(id);
      c.abort();
    };
  }, [q, page, source, offset, lists.Local, collection]);
  return { results, busy, status, recent, homeTracks };
}
