export type VideoRef = { kind: "video" | "playlist"; id: string };
export type VideoResult = {
  id: string;
  title: string;
  channel: string;
  thumbnail?: string;
};

const hosts = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "www.youtube-nocookie.com",
  "youtube-nocookie.com",
  "youtu.be",
]);
const videoId = /^[\w-]{11}$/;
const playlistId = /^(PL|OLAK5uy|UU|FL)[\w-]{10,90}$/;

export function looksLikeLink(query: string) {
  return /^(?:[a-z][a-z\d+.-]*:\/\/|(?:[\w-]+\.)*(?:youtube(?:-nocookie)?\.com|youtu\.be)(?:[/?#]|$))/i.test(
    query.trim(),
  );
}

// Only the media identifier crosses into the player. Never forward tracking,
// redirect, autoplay or other query parameters from a shared URL.
export function parseYouTubeLink(query: string): VideoRef | null {
  const text = query.trim();
  if (!looksLikeLink(text)) return null;
  let url: URL;
  try {
    url = new URL(text.includes("://") ? text : "https://" + text);
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    !hosts.has(url.hostname) ||
    url.username ||
    url.password ||
    url.port
  )
    return null;
  const path = url.pathname.replace(/\/$/, "");
  if (url.hostname === "youtu.be") {
    const id = path.slice(1);
    return videoId.test(id) ? { kind: "video", id } : null;
  }
  if (path === "/playlist") {
    const id = url.searchParams.get("list") || "";
    return playlistId.test(id) ? { kind: "playlist", id } : null;
  }
  const id =
    path === "/watch"
      ? url.searchParams.get("v")
      : path.match(/^\/(?:embed|shorts|live)\/([\w-]+)$/)?.[1];
  return id && videoId.test(id) ? { kind: "video", id } : null;
}

export function playerURL(ref: VideoRef) {
  const list = ref.kind === "playlist";
  if (!(list ? playlistId : videoId).test(ref.id))
    throw Error("Invalid YouTube ID");
  const url = new URL(
    "https://www.youtube-nocookie.com/embed/" + (list ? "" : ref.id),
  );
  if (list) {
    url.searchParams.set("listType", "playlist");
    url.searchParams.set("list", ref.id);
  }
  url.searchParams.set("playsinline", "1");
  url.searchParams.set("autoplay", "1");
  return url.href;
}

export function isVideoResult(value: unknown): value is VideoResult {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<VideoResult>;
  return (
    typeof v.id === "string" &&
    videoId.test(v.id) &&
    typeof v.title === "string" &&
    !!v.title.trim() &&
    typeof v.channel === "string" &&
    (v.thumbnail === undefined ||
      (typeof v.thumbnail === "string" &&
        /^https:\/\/i\.ytimg\.com\//.test(v.thumbnail)))
  );
}
