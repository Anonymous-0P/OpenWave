import { test, expect, vi, afterEach } from "vitest";
import { localMatches, safe, unique } from "../src/providers";
import { parseYouTubeLink, playerURL } from "../src/youtube";
import { onRequest } from "../functions/api/youtube";
test("reject unsafe media URLs", () => {
  for (const x of [
    "javascript:alert(1)",
    "http://test.com/a",
    "data:text/html,",
    "//test.com",
  ])
    expect(safe(x)).toBeUndefined();
});
test("deduplicate across catalogs without merging artists", () => {
  const t = { id: "1", artist: "A", title: "B", source: "Local", url: "" };
  expect(
    unique([t, { ...t, title: "b", source: "Archive" }, { ...t, artist: "C" }]),
  ).toHaveLength(2);
});
test("search Indic scripts and genre together", () => {
  const t = {
    id: "1",
    title: "संगीत",
    artist: "A",
    genre: "Bollywood",
    source: "Local",
    url: "",
  };
  expect(localMatches([t], "bollywood संगीत", 0)).toEqual([t]);
  expect(localMatches([t], "rock", 0)).toEqual([]);
});
test.each([
  "https://www.youtube.com/watch?v=jNQXAC9IVRw&list=unrelated",
  "https://music.youtube.com/watch?v=jNQXAC9IVRw&si=tracking",
  "youtu.be/jNQXAC9IVRw?t=3",
  "https://m.youtube.com/shorts/jNQXAC9IVRw",
  "https://www.youtube-nocookie.com/embed/jNQXAC9IVRw",
])("only forwards the ID from %s", (link) => {
  const ref = parseYouTubeLink(link);
  expect(ref).toEqual({ kind: "video", id: "jNQXAC9IVRw" });
  expect(playerURL(ref!)).toBe(
    "https://www.youtube-nocookie.com/embed/jNQXAC9IVRw?playsinline=1&autoplay=1",
  );
});
test.each([
  "https://youtube.com.invalid/watch?v=jNQXAC9IVRw",
  "https://youtube.com@untrusted.invalid/watch?v=jNQXAC9IVRw",
  "http://www.youtube.com/watch?v=jNQXAC9IVRw",
  "https://youtu.be/invalid",
  "https://youtu.be/jNQXAC9IVRw/anything",
  "https://youtube.com/watch?v=jNQXAC9IVRw%26origin=x",
  "javascript:alert(1)",
])("rejects invalid link %s", (link) => {
  expect(parseYouTubeLink(link)).toBeNull();
});
test("builds a fixed-domain playlist embed", () => {
  const ref = parseYouTubeLink(
    "https://music.youtube.com/playlist?list=PL1234567890123&si=foo",
  );
  expect(playerURL(ref!)).toBe(
    "https://www.youtube-nocookie.com/embed/?listType=playlist&list=PL1234567890123&playsinline=1&autoplay=1",
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});
const searchRequest = (term: string) =>
  new Request(
    "https://openwave.test/api/youtube?q=" + encodeURIComponent(term),
    { headers: { "x-openwave-search": "1" } },
  );
test("search validates input and configuration before contacting Google", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const env = { YOUTUBE_API_KEY: "test-only" };
  expect(
    (await onRequest({ request: searchRequest("film"), env: {} })).status,
  ).toBe(503);
  expect((await onRequest({ request: searchRequest(" "), env })).status).toBe(
    400,
  );
  const request = searchRequest("film");
  request.headers.set("sec-fetch-site", "cross-site");
  expect((await onRequest({ request, env })).status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});
test("forwards an embeddable search to a fixed endpoint and strips invalid results and secrets", async () => {
  const term = "हिंदी & pop";
  const key = "test-only-key";
  const fetch = vi.fn(async (url: URL, init: RequestInit) => {
    expect(url.origin + url.pathname).toBe(
      "https://www.googleapis.com/youtube/v3/search",
    );
    expect(url.searchParams.get("q")).toBe(term);
    expect(url.searchParams.get("videoEmbeddable")).toBe("true");
    expect(url.searchParams.get("videoSyndicated")).toBe("true");
    expect(url.href).not.toContain(key);
    expect(new Headers(init.headers).get("x-goog-api-key")).toBe(key);
    return Response.json({
      items: [
        {
          id: { videoId: "jNQXAC9IVRw" },
          snippet: { title: "Video", channelTitle: "Test", description: key },
        },
        {
          id: { videoId: "invalid" },
          snippet: { title: "Invalid", channelTitle: "Test" },
        },
      ],
    });
  });
  vi.stubGlobal("fetch", fetch);
  const result = await onRequest({
    request: searchRequest(term),
    env: { YOUTUBE_API_KEY: key },
  });
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual([
    { id: "jNQXAC9IVRw", title: "Video", channel: "Test" },
  ]);
});
