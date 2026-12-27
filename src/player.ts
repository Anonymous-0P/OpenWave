import { create } from "zustand";
import { get, set, del } from "idb-keyval";
import type { Track } from "./providers";
type Lists = Record<string, Track[]>;
export const usePlayer = create(() => ({
  lists: { Liked: [], History: [], Local: [] } as Lists,
  queue: [] as Track[],
  index: -1,
  playing: false,
  repeat: 0,
  shuffle: false,
  error: "",
  volume: 0.8,
  ready: false,
}));
export const state = usePlayer.getState,
  update = usePlayer.setState;
export const fail = (error: string) => update({ error });
get<Lists>("library")
  .then((lists) => update({ lists: lists || state().lists, ready: true }))
  .catch(() => fail("Browser storage unavailable"));
const saveError = "Cannot save library. Check device space.";
export async function save(name: string, tracks: Track[]) {
  const previous = state().lists;
  const lists = { ...previous, [name]: tracks };
  update({ lists });
  try {
    // idb-keyval resolves set() on transaction completion, after the optimistic update.
    await set("library", lists);
    if (state().error === saveError) fail("");
    return true;
  } catch {
    // A newer save may already have superseded this whole-library snapshot.
    if (state().lists === lists) update({ lists: previous });
    fail(saveError);
    return false;
  }
}
export const toggle = (name: string, t: Track) => {
  const list = state().lists[name];
  return save(
    name,
    list.some((x) => x.id === t.id)
      ? list.filter((x) => x.id !== t.id)
      : [t, ...list],
  );
};
const remote = new Audio(),
  local = new Audio();
export let audio = remote;
let context: AudioContext | undefined;
const filters: BiquadFilterNode[] = [];
export const frequencies = [
  31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000,
];
export let gains: number[] = JSON.parse(
  localStorage.eq || "[0,0,0,0,0,0,0,0,0,0]",
);
export function equalize(values: number[]) {
  gains = values;
  localStorage.eq = JSON.stringify(values);
  filters.forEach((f, i) => (f.gain.value = values[i]));
}
function setup() {
  if (!context) {
    context = new AudioContext();
    let prev: AudioNode = context.createMediaElementSource(local);
    for (const frequency of frequencies) {
      const f = context.createBiquadFilter();
      f.type = "peaking";
      f.frequency.value = frequency;
      prev.connect(f);
      prev = f;
      filters.push(f);
    }
    prev.connect(context.destination);
    equalize(gains);
  }
  void context.resume();
}
let generation = 0;
let videoActive = false;
// A visible YouTube embed owns playback until it closes. Invalidate pending
// IndexedDB reads as well as pausing the currently playing source.
export function takePlaybackForVideo() {
  videoActive = true;
  ++generation;
  audio.pause();
  update({ playing: false, error: "" });
  return () => {
    videoActive = false;
  };
}
export async function play(queue: Track[], index = 0) {
  const t = queue[index];
  if (!t || videoActive) return;
  const token = ++generation;
  audio.pause();
  if (audio.src.startsWith("blob:")) URL.revokeObjectURL(audio.src);
  update({ queue, index, error: "", playing: false });
  audio = t.source === "Local" ? local : remote;
  audio.volume = state().volume;
  try {
    if (audio === local) {
      setup();
      const file = await get<File>(t.id);
      if (token !== generation) return;
      if (!file) throw Error();
      audio.src = URL.createObjectURL(file);
    } else audio.src = t.url;
    await audio.play();
    if (token !== generation) return;
    if (!localStorage.privateMode)
      save("History", [t, ...state().lists.History].slice(0, 150));
    if ("mediaSession" in navigator)
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title,
        artist: t.artist,
      });
  } catch {
    if (token === generation)
      fail(
        "Playback unavailable. Check connectivity, source permissions or codec support.",
      );
  }
}
export function pause() {
  if (!audio.src || videoActive) return;
  if (audio.paused) {
    fail("");
    void audio.play().catch(() => fail("Cannot resume this track"));
  } else audio.pause();
}
export function step(direction = 1, ended = false) {
  const { queue, index, shuffle, repeat } = state(),
    n = queue.length;
  if (!n) return;
  if (ended && repeat === 1) return void play(queue, index);
  if (ended && !shuffle && !repeat && index === n - 1) return;
  const d =
    shuffle && n > 1 ? 1 + Math.floor(Math.random() * (n - 1)) : direction;
  void play(queue, (index + n + d) % n);
}
for (const a of [remote, local]) {
  a.onended = () => {
    if (a === audio) step(1, true);
  };
  a.onplaying = a.onpause = () => {
    if (a === audio) update({ playing: !a.paused });
  };
  a.onerror = () => {
    if (a === audio) fail("This audio could not be loaded.");
  };
}
if ("mediaSession" in navigator)
  for (const [name, fn] of Object.entries({
    play: () => {
      if (!videoActive && audio.src)
        void audio.play().catch(() => fail("Cannot resume this track"));
    },
    pause: () => audio.pause(),
    nexttrack: () => step(),
    previoustrack: () => step(-1),
    seekto: (d: MediaSessionActionDetails) =>
      (audio.currentTime = d.seekTime || 0),
  }))
    try {
      navigator.mediaSession.setActionHandler(name as MediaSessionAction, fn);
    } catch {
      /* unsupported platform */
    }
export async function importFiles(files: File[]) {
  for (const file of files) {
    const id = "file:" + crypto.randomUUID();
    try {
      const { parseBlob, selectCover } = await import("music-metadata");
      const meta = await parseBlob(file).catch(() => null),
        f = meta?.format,
        c = meta?.common;
      const pic = selectCover(c?.picture);
      const art =
        pic && pic.data.length < 2000000
          ? await new Promise<string | undefined>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => resolve(undefined);
              reader.readAsDataURL(
                new Blob([new Uint8Array(pic.data)], { type: pic.format }),
              );
            })
          : undefined;
      await set(id, file);
      save("Local", [
        {
          id,
          art,
          source: "Local",
          url: "",
          title: c?.title || file.name,
          artist: c?.artist || "Local artist",
          genre: c?.genres?.[0],
          album: c?.album,
          lyrics:
            c?.lyrics?.[0]?.text ||
            c?.lyrics?.[0]?.syncText?.map((line) => line.text).join("\n"),
          duration: f?.duration,
          info: [
            f?.codec || file.type,
            f?.bitrate && Math.round(f.bitrate / 1000) + " kbps",
            f?.sampleRate && f.sampleRate + " Hz",
            f?.bitsPerSample && f.bitsPerSample + " bit",
            f?.lossless && "Lossless",
          ]
            .filter(Boolean)
            .join(" · "),
        },
        ...state().lists.Local,
      ]);
    } catch {
      fail("Import failed. Check storage and file format.");
    }
  }
}
export async function remove(t: Track) {
  await del(t.id);
  const { queue, index } = state();
  if (queue[index]?.id === t.id) {
    audio.pause();
    URL.revokeObjectURL(audio.src);
    audio.removeAttribute("src");
    update({ index: -1 });
  } else if (index >= 0)
    update({
      index: index - queue.slice(0, index).filter((x) => x.id === t.id).length,
    });
  update({ queue: queue.filter((x) => x.id !== t.id) });
  for (const [k, list] of Object.entries(state().lists))
    save(
      k,
      list.filter((x) => x.id !== t.id),
    );
}
