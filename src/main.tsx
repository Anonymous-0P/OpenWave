import { localMatches } from "./providers";
import { looksLikeLink } from "./youtube";
import { YouTubePanel } from "./YouTubePanel";
import { clearVideoCache } from "./videoSearch";
import { createRoot } from "react-dom/client";
import { useState, useEffect, memo } from "react";
import {
  House,
  Compass,
  Heart,
  History,
  FolderOpen,
  Settings,
  Plus,
  Search,
  AudioLines,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  ListMusic,
  Maximize2,
  X,
  Music2,
  ChevronRight,
  ArrowDownToLine,
  Clock3,
  MoreHorizontal,
  Radio,
  ListPlus,
  ExternalLink,
  Trash2,
  Disc3,
} from "lucide-react";
import { providers, unique, clearCache, type Track } from "./providers";
import {
  usePlayer,
  update,
  play,
  pause,
  step,
  audio,
  save,
  toggle,
  importFiles,
  remove,
  frequencies,
  equalize,
  gains,
  fail,
} from "./player";
import "./style.css";
const time = (n: number) =>
  Number.isFinite(n)
    ? Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0")
    : "–:––";
const Wave = memo(function Wave() {
  return (
    <svg
      className="wave"
      viewBox="0 0 1000 300"
      preserveAspectRatio="none"
      aria-hidden
    >
      {Array.from({ length: 106 }, (_, i) => {
        const t = i / 105;
        return (
          <path
            key={i}
            fill="none"
            stroke={i % 9 === 0 ? "#c0fff3" : "#46ffcd"}
            opacity={0.24 + 0.35 * Math.cos(t * 5) ** 2}
            strokeWidth={0.8}
            d={Array.from({ length: 201 }, (_, j) => {
              const x = j * 5,
                y =
                  173 +
                  100 * t +
                  Math.sin(x * 0.012 + t * 4) * 35 -
                  149 *
                    Math.exp(-(((x - 780 + 180 * t) / 121) ** 2)) *
                    (1 - t * 0.48) +
                  33 * Math.sin(x * 0.019 - t * 5);
              return (j ? "L" : "M") + x + " " + y.toFixed(1);
            }).join("")}
          />
        );
      })}
    </svg>
  );
});
function Art({ t }: { t?: Track }) {
  return (
    <div className="art">
      <Disc3 />
      {t?.art && (
        <img
          key={t.art}
          loading="lazy"
          alt=""
          src={t.art}
          onError={(e) => (e.currentTarget.hidden = true)}
        />
      )}
    </div>
  );
}
function Seek() {
  const [, tick] = useState(0);
  useEffect(() => {
    const i = setInterval(() => tick((x) => x + 1), 400);
    return () => clearInterval(i);
  }, []);
  return (
    <div className="seek flex items-center gap-3">
      {time(audio.currentTime)}
      <input
        aria-label="Seek"
        type="range"
        step=".1"
        max={audio.duration || 0}
        value={audio.currentTime || 0}
        onChange={(e) => (audio.currentTime = +e.target.value)}
      />
      {time(audio.duration)}
    </div>
  );
}
let install: any, timer: number;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  install = e;
});
function Options() {
  const [eq, setEq] = useState(gains),
    [space, setSpace] = useState("");
  useEffect(() => {
    navigator.storage
      ?.estimate()
      .then((r) =>
        setSpace(((r.usage || 0) / 1048576).toFixed(1) + " MB used"),
      );
  }, []);
  const presets: Record<string, number[]> = {
    Flat: Array(10).fill(0),
    "Bass Boost": [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
    "Treble Boost": [0, 0, 0, 0, 0, 0, 2, 4, 5, 6],
    Rock: [4, 3, 1, -2, -1, 1, 3, 4, 4, 3],
    Pop: [-1, 0, 2, 3, 4, 3, 1, 0, -1, -1],
    Jazz: [3, 2, 1, 2, -1, -1, 0, 2, 3, 4],
    Classical: [3, 2, 2, 1, 0, 0, 0, 1, 2, 3],
    Electronic: [5, 4, 1, 0, -2, 1, 0, 2, 4, 5],
    Vocal: [-3, -2, -1, 0, 3, 4, 4, 2, 0, -1],
  };
  function change(v: number[]) {
    equalize(v);
    setEq(v);
  }
  return (
    <section className="options">
      <label>
        Appearance
        <select
          defaultValue={localStorage.theme || "dark"}
          onChange={(e) =>
            (document.documentElement.dataset.theme = localStorage.theme =
              e.target.value)
          }
        >
          <option>dark</option>
          <option>light</option>
          <option>system</option>
        </select>
      </label>
      <label>
        Accent
        <input
          type="color"
          defaultValue={localStorage.accent || "#65efc2"}
          onChange={(e) =>
            document.documentElement.style.setProperty(
              "--mint",
              (localStorage.accent = e.target.value),
            )
          }
        />
      </label>
      <label>
        Jamendo public client ID (never the secret)
        <input
          type="password"
          autoComplete="off"
          defaultValue={localStorage.jamendo || ""}
          onChange={(e) => (localStorage.jamendo = e.target.value.trim())}
        />
      </label>
      <label>
        Private listening (pause history)
        <input
          type="checkbox"
          defaultChecked={!!localStorage.privateMode}
          onChange={(e) =>
            (localStorage.privateMode = e.target.checked ? "1" : "")
          }
        />
      </label>
      <label>
        Sleep timer
        <select
          defaultValue="0"
          onChange={(e) => {
            clearTimeout(timer);
            if (+e.target.value)
              timer = window.setTimeout(
                () => audio.pause(),
                +e.target.value * 60000,
              );
          }}
        >
          {[0, 15, 30, 45, 60].map((x) => (
            <option key={x} value={x}>
              {x ? x + " minutes" : "Off"}
            </option>
          ))}
        </select>
      </label>
      <h2>Equalizer · local files</h2>
      <div className="flex flex-wrap gap-2">
        {Object.keys(presets).map((k) => (
          <button className="chip" key={k} onClick={() => change(presets[k])}>
            {k}
          </button>
        ))}
      </div>
      {frequencies.map((f, i) => (
        <label key={f}>
          {f} Hz
          <input
            aria-label={f + " Hz"}
            type="range"
            min="-12"
            max="12"
            value={eq[i]}
            onChange={(e) => change(eq.with(i, +e.target.value))}
          />
          {eq[i]} dB
        </label>
      ))}
      <h2>Storage</h2>
      <p>{space} · Browser data can be evicted. Keep originals backed up.</p>
      <button className="chip" onClick={() => save("History", [])}>
        Reset history
      </button>{" "}
      <button
        className="chip"
        onClick={() => {
          clearCache();
          clearVideoCache();
          fail("Metadata cache cleared");
        }}
      >
        Clear cache
      </button>{" "}
      {install && (
        <button className="chip" onClick={() => install.prompt()}>
          Install OpenWave
        </button>
      )}
      <p>
        OpenWave · MIT · Audio remains subject to its original license. Streams
        use provider quality. Local files play in their original format where
        supported.
      </p>
    </section>
  );
}
function App() {
  const {
      lists,
      queue,
      index,
      playing,
      shuffle,
      repeat,
      volume,
      error,
      ready,
    } = usePlayer(),
    current = queue[index];
  const [page, go] = useState("Home"),
    [q, query] = useState(""),
    [source, select] = useState("Audius"),
    [results, setResults] = useState<Track[]>([]),
    [busy, loading] = useState(true),
    [status, setStatus] = useState(""),
    [offset, setOffset] = useState(0),
    [modal, show] = useState(""),
    [target, pick] = useState<Track>(),
    [name, rename] = useState(""),
    [recent, setRecent] = useState<string[]>(
      JSON.parse(localStorage.recent || "[]"),
    );
  const custom = Object.keys(lists).filter((k) => k.startsWith("#"));
  const youtube = page === "Discover" && source === "YouTube";
  const combinedSearch =
    page === "Discover" && source === "Combined" && !!q.trim();
  const showVideos = youtube || combinedSearch;
  function nav(p: string, value = "") {
    if (p === "Home") select("Audius");
    else if (p === "Discover" && looksLikeLink(value)) select("YouTube");
    else if (p === "Discover" && page !== "Discover") select("Combined");
    go(p);
    query(value);
    setOffset(0);
    show("");
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    if (!["Home", "Discover"].includes(page)) return;
    if (source === "YouTube") {
      setResults([]);
      setStatus("");
      loading(false);
      return;
    }
    const c = new AbortController(),
      s = c.signal;
    if (
      page === "Discover" &&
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
          setResults(unique(data));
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
  }, [q, page, source, offset, lists.Local]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") show("");
      if ((e.target as HTMLElement).matches("input,select,button")) return;
      if (e.code === "Space") {
        e.preventDefault();
        pause();
      }
      if (e.key === "ArrowRight") step();
      if (e.key === "ArrowLeft") step(-1);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const tracks = youtube
    ? []
    : page === "Queue"
      ? queue
      : lists[page] || results;
  const liked = (t: Track) => lists.Liked.some((x) => x.id === t.id);
  function heart(t: Track) {
    return (
      <button
        aria-label="Like"
        className={liked(t) ? "active" : ""}
        onClick={() => toggle("Liked", t)}
      >
        <Heart fill={liked(t) ? "currentColor" : "none"} />
      </button>
    );
  }
  function rows(items: Track[]) {
    return items.map((t, i) => (
      <div
        className="row"
        key={t.id + i}
        draggable={page === "Queue"}
        onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          if (page !== "Queue") return;
          const a = Number(e.dataTransfer.getData("text/plain"));
          if (!queue[a]) return;
          const list = queue.slice();
          list.splice(i, 0, ...list.splice(a, 1));
          update({ queue: list, index: current ? list.indexOf(current) : -1 });
        }}
      >
        <button className="item" onClick={() => play(items, i)}>
          <span className="num">
            {current?.id === t.id ? (
              <AudioLines />
            ) : (
              String(i + 1).padStart(2, "0")
            )}
          </span>
          <Art t={t} />
          <span>
            <b>{t.title}</b>
            <small>{t.artist}</small>
          </span>
        </button>
        <small className="tag">
          {page === "Discover" ? t.source : t.genre || t.source}
        </small>
        {heart(t)}
        <small>{time(t.duration || NaN)}</small>
        <button
          aria-label="Track options"
          onClick={() => {
            pick(t);
            show("menu");
          }}
        >
          <MoreHorizontal />
        </button>
      </div>
    ));
  }
  function newList() {
    if (modal !== "menu") pick(undefined);
    rename("");
    show("new");
  }
  const controls = (
    <div className="controls">
      <button
        aria-label="Shuffle"
        className={shuffle ? "active" : ""}
        onClick={() => update({ shuffle: !shuffle })}
      >
        <Shuffle />
      </button>
      <button aria-label="Previous" onClick={() => step(-1)}>
        <SkipBack fill="currentColor" />
      </button>
      <button
        aria-label={playing ? "Pause" : "Play"}
        className="round"
        disabled={!current && !tracks.length && !queue.length}
        onClick={() =>
          current ? pause() : play(queue.length ? queue : tracks)
        }
      >
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </button>
      <button aria-label="Next" onClick={() => step()}>
        <SkipForward fill="currentColor" />
      </button>
      <button
        aria-label="Repeat"
        className={repeat ? "active" : ""}
        onClick={() => update({ repeat: (repeat + 1) % 3 })}
      >
        {repeat === 1 ? <Repeat1 /> : <Repeat />}
      </button>
    </div>
  );
  const home = page === "Home";
  const score = (t: Track) =>
    lists.History.concat(lists.Liked).reduce(
      (n, v) =>
        n +
        (v.artist === t.artist ? 3 : v.genre && v.genre === t.genre ? 1 : 0),
      0,
    );
  const recommendations = results.slice(5).sort((a, b) => score(b) - score(a));
  if (!ready) return <p>{error || "Opening library…"}</p>;
  return (
    <>
      <aside>
        <div className="brand">
          <AudioLines />
          OpenWave
        </div>
        {Object.entries({
          Home: House,
          Discover: Compass,
          Liked: Heart,
          History,
          Local: FolderOpen,
          Settings,
        }).map(([p, Icon], i) => (
          <div key={p}>
            {i === 2 && <h4>Library</h4>}
            <button
              className={page === p ? "selected" : ""}
              onClick={() => nav(p)}
            >
              <Icon />
              {(
                { Liked: "Liked songs", Local: "Local files" } as Record<
                  string,
                  string
                >
              )[p] || p}
            </button>
          </div>
        ))}
        <h4>
          Playlists
          <button aria-label="Create playlist" onClick={newList}>
            <Plus />
          </button>
        </h4>
        {custom.map((k) => (
          <button key={k} onClick={() => nav(k)}>
            <ListMusic />
            {k.slice(1)}
          </button>
        ))}
        <button onClick={newList}>
          <Plus />
          New playlist
        </button>
      </aside>
      <main>
        <header>
          <label className="search">
            <Search />
            <input
              placeholder={
                youtube ? "YouTube title or link" : "Search tracks and artists"
              }
              aria-label={
                youtube ? "YouTube title or link" : "Search tracks and artists"
              }
              form={showVideos ? "youtube-actions" : undefined}
              value={q}
              onChange={(e) => nav("Discover", e.target.value)}
            />
            {q && (
              <button aria-label="Clear search" onClick={() => nav("Discover")}>
                <X />
              </button>
            )}
          </label>
          <button
            aria-label="Import music"
            className="import"
            onClick={() => document.getElementById("files")?.click()}
          >
            <ArrowDownToLine /> Import music
          </button>
          <input
            hidden
            multiple
            type="file"
            id="files"
            accept="audio/*,.flac,.opus,.m4a"
            onChange={(e) => {
              void importFiles(Array.from(e.target.files || []));
              e.target.value = "";
              nav("Local");
            }}
          />
        </header>
        {home ? (
          <>
            <section className="hero">
              <Wave />
              <div>
                <h4>
                  <Radio /> OPENWAVE PICKS
                </h4>
                <h1>Weekly Rotation</h1>
                <p>Explore this week’s trending sounds.</p>
                <button
                  className="primary"
                  disabled={busy || !results.length}
                  onClick={() => play(results)}
                >
                  <Play fill="currentColor" />
                  Play mix
                </button>
              </div>
            </section>
            <h2>
              Trending now
              <button onClick={() => nav("Discover")}>
                View all <ChevronRight />
              </button>
            </h2>
          </>
        ) : (
          <h1>{page.startsWith("#") ? page.slice(1) : page}</h1>
        )}
        {page === "Discover" && (
          <>
            <div className="flex gap-2 flex-wrap">
              {["Combined", ...Object.keys(providers), "Local", "YouTube"].map(
                (k) => (
                  <button
                    key={k}
                    aria-pressed={source === k}
                    className={"chip " + (source === k ? "selected" : "")}
                    onClick={() => {
                      if (k !== "YouTube" && looksLikeLink(q)) query("");
                      select(k);
                      setOffset(0);
                    }}
                  >
                    {k}
                  </button>
                ),
              )}
            </div>
            {source === "Combined" && !q && (
              <small>
                Search YouTube, local files, Audius and configured Jamendo
                tracks
              </small>
            )}
            {!youtube && !q && (
              <div className="flex gap-2 flex-wrap my-4">
                {[
                  ...new Set([
                    ...recent,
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
                  ]),
                ].map((k) => (
                  <button
                    className="chip"
                    key={k}
                    onClick={() => nav("Discover", k)}
                  >
                    {k}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {showVideos && (
          <YouTubePanel
            query={q}
            onShowAll={
              combinedSearch
                ? () => {
                    select("YouTube");
                    setOffset(0);
                  }
                : undefined
            }
          />
        )}
        {combinedSearch && <h2>Audio tracks</h2>}
        {youtube ? null : page === "Settings" ? (
          <Options />
        ) : (
          <>
            {(home || page === "Discover") && status && (
              <p role="status">{status}</p>
            )}
            {(home || page === "Discover") && busy ? (
              <div className="cards animate-pulse">
                {Array.from({ length: 5 }, (_, i) => (
                  <div className="art" key={i} />
                ))}
              </div>
            ) : home ? (
              <>
                <div className="cards">
                  {results.slice(0, 5).map((t, i) => (
                    <button key={t.id} onClick={() => play(results, i)}>
                      <Art t={t} />
                      <b>{t.title}</b>
                      <small>{t.artist}</small>
                    </button>
                  ))}
                </div>
                {lists.History.length > 0 && (
                  <>
                    <h2>Recently played</h2>
                    {rows(unique(lists.History).slice(0, 3))}
                  </>
                )}
                {recommendations.length > 0 && (
                  <>
                    <h2>
                      {lists.History.length ? "For you" : "More to explore"}
                    </h2>
                    {rows(recommendations.slice(0, 10))}
                  </>
                )}
              </>
            ) : (
              <>
                {!tracks.length && page !== "Discover" && (
                  <p>
                    {page === "Local"
                      ? "Import music to listen offline."
                      : page.startsWith("#")
                        ? "Use track options to add music."
                        : "No tracks here yet."}
                  </p>
                )}
                {rows(tracks)}
                {page === "Discover" && (
                  <div className="flex gap-4 my-6">
                    <button
                      disabled={!offset}
                      onClick={() => setOffset(offset - 1)}
                    >
                      Previous page
                    </button>
                    <button
                      disabled={!tracks.length}
                      onClick={() => setOffset(offset + 1)}
                    >
                      Next page
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>
      <footer>
        <div className="flex items-center gap-3 min-w-0">
          <button
            className="item"
            disabled={!current}
            onClick={() => show("now")}
          >
            <Art t={current} />
            <span>
              <b>{current?.title || "Nothing playing"}</b>
              <small>{current?.artist || "Choose a track"}</small>
            </span>
          </button>
          {current && heart(current)}
        </div>
        <div>
          {controls}
          <Seek />
        </div>
        <div className="tools">
          <button aria-label="Queue" onClick={() => nav("Queue")}>
            <ListMusic />
          </button>
          <button
            aria-label="Mute"
            onClick={() =>
              update({ volume: (audio.volume = volume ? 0 : 0.8) })
            }
          >
            {volume ? <Volume2 /> : <VolumeX />}
          </button>
          <input
            aria-label="Volume"
            type="range"
            min="0"
            max="1"
            step=".01"
            value={volume}
            onChange={(e) =>
              update({ volume: (audio.volume = +e.target.value) })
            }
          />
          <button
            aria-label="Now playing"
            disabled={!current}
            onClick={() => show("now")}
          >
            <Maximize2 />
          </button>
        </div>
      </footer>
      {error && (
        <button className="toast" onClick={() => fail("")}>
          {error}
          <X />
        </button>
      )}
      {modal && (
        <div className="overlay" onClick={() => show("")}>
          <article role="dialog" onClick={(e) => e.stopPropagation()}>
            <button
              className="close"
              aria-label="Close"
              onClick={() => show("")}
            >
              <X />
            </button>
            {modal === "now" && current && (
              <>
                <Art t={current} />
                <h2>{current.title}</h2>
                <p>
                  {current.artist} · {current.source} {current.info}
                </p>
                {controls}
                <Seek />
                <button
                  className="chip"
                  onClick={() => {
                    pick(current);
                    show("menu");
                  }}
                >
                  Track options
                </button>
              </>
            )}
            {modal === "new" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const key = "#" + name.trim();
                  if (!name.trim() || lists[key]) return;
                  save(key, target ? [target] : []);
                  pick(undefined);
                  nav(key);
                }}
              >
                <h2>New playlist</h2>
                {target && <p>Includes {target.title}</p>}
                <input
                  autoFocus
                  placeholder="Playlist name"
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
                <button
                  className="primary"
                  disabled={!name.trim() || !!lists["#" + name.trim()]}
                >
                  Create
                </button>
              </form>
            )}
            {modal === "menu" && target && (
              <>
                <b>{target.title}</b>
                <p>
                  {target.source} {target.info}
                </p>
                <button
                  onClick={() => {
                    update({ queue: queue.toSpliced(index + 1, 0, target) });
                    show("");
                  }}
                >
                  <Clock3 />
                  Play next
                </button>
                <button
                  onClick={() => {
                    update({ queue: [...queue, target] });
                    show("");
                  }}
                >
                  <ListPlus />
                  Add to queue
                </button>
                <button onClick={() => nav("Discover", target.artist)}>
                  <Music2 />
                  Search artist
                </button>
                {target.link && (
                  <a href={target.link} target="_blank" rel="noreferrer">
                    <ExternalLink />
                    View on {target.source}
                  </a>
                )}
                {page === "Local" && (
                  <button
                    onClick={() => {
                      if (confirm("Delete this file from OpenWave?"))
                        void remove(target);
                      show("");
                    }}
                  >
                    <Trash2 />
                    Delete local copy
                  </button>
                )}
                <h4>Playlists</h4>
                {custom.map((k) => (
                  <button
                    key={k}
                    onClick={() => {
                      toggle(k, target);
                      show("");
                    }}
                  >
                    {lists[k].some((x) => x.id === target.id)
                      ? "Remove from "
                      : "Add to "}
                    {k.slice(1)}
                  </button>
                ))}
                <button onClick={newList}>
                  <Plus />
                  New playlist
                </button>
              </>
            )}
          </article>
        </div>
      )}
    </>
  );
}
document.documentElement.dataset.theme = localStorage.theme || "dark";
if (localStorage.accent)
  document.documentElement.style.setProperty("--mint", localStorage.accent);
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  void navigator.serviceWorker.register("./sw.js").then((reg) => {
    const notify = () =>
      fail("Update available. Close all OpenWave tabs and reopen.");
    if (reg.waiting) notify();
    reg.onupdatefound = () => {
      const w = reg.installing;
      if (w)
        w.onstatechange = () => {
          if (w.state === "installed" && navigator.serviceWorker.controller)
            notify();
        };
    };
  });
