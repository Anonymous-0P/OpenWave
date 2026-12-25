import { useState, useEffect, useRef, type CSSProperties } from "react";
import {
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
  ChevronDown,
  X,
  MessageSquareQuote,
  Info,
  MoreHorizontal,
  GripVertical,
  AudioLines,
  ExternalLink,
  ChevronUp,
} from "lucide-react";
import { audio, usePlayer, update, pause, play, step } from "./player";
import type { Track } from "./providers";
import {
  GlassSurface,
  Tooltip,
  Modal,
  Art,
  time,
  Like,
  useDismiss,
} from "./ui";
type Menu = (t: Track) => void;
type Panel = "Queue" | "Lyrics" | "Info" | "";
export const fillStyle = (percent: number) =>
  ({ "--fill": percent + "%" }) as CSSProperties;
function PlaybackSlider({ track, live }: { track?: Track; live: boolean }) {
  const [, tick] = useState(0);
  const media = audio;
  useEffect(() => {
    if (!live) return;
    const refresh = () => tick((x) => x + 1);
    const events = [
      "timeupdate",
      "durationchange",
      "loadedmetadata",
      "emptied",
    ];
    events.forEach((evt) => media.addEventListener(evt, refresh));
    refresh();
    return () =>
      events.forEach((evt) => media.removeEventListener(evt, refresh));
  }, [media, track, live]);
  const duration =
    live && Number.isFinite(media.duration)
      ? media.duration
      : track?.duration || 0;
  const current = live ? media.currentTime || 0 : 0;
  return (
    <div
      className="seek"
      style={fillStyle(duration ? (100 * current) / duration : 0)}
    >
      <span>{time(current)}</span>
      <input
        aria-label="Seek"
        type="range"
        aria-valuetext={time(current) + " of " + time(duration || NaN)}
        step=".1"
        disabled={!live || !duration}
        max={duration}
        value={current}
        style={fillStyle(duration ? (100 * current) / duration : 0)}
        onChange={(e) => {
          media.currentTime = +e.target.value;
          tick((x) => x + 1);
        }}
      />
      <span>{time(duration || NaN)}</span>
    </div>
  );
}
function VolumeSlider() {
  const volume = usePlayer((s) => s.volume);
  const prior = useRef(0.8);
  function set(v: number) {
    if (v) prior.current = v;
    update({ volume: (audio.volume = v) });
  }
  return (
    <div className="volume">
      <Tooltip
        label={volume ? "Mute" : "Unmute"}
        onClick={() => set(volume ? 0 : prior.current)}
      >
        {volume ? <Volume2 /> : <VolumeX />}
      </Tooltip>
      <input
        aria-label="Volume"
        type="range"
        min="0"
        max="1"
        step=".01"
        style={fillStyle(volume * 100)}
        value={volume}
        onChange={(e) => set(+e.target.value)}
      />
    </div>
  );
}
function Controls({ items }: { items: Track[] }) {
  const { shuffle, repeat, playing, index } = usePlayer();
  const cycle = ["off", "one", "all"][repeat];
  return (
    <div className="controls">
      <Tooltip
        label="Shuffle"
        aria-pressed={shuffle}
        className={"icon mode" + (shuffle ? " active" : "")}
        onClick={() => update({ shuffle: !shuffle })}
      >
        <Shuffle />
      </Tooltip>
      <Tooltip
        label="Previous"
        disabled={!items.length}
        onClick={() => (index < 0 ? play(items, items.length - 1) : step(-1))}
      >
        <SkipBack fill="currentColor" />
      </Tooltip>
      <Tooltip
        label={playing ? "Pause" : "Play"}
        className="round"
        disabled={!items.length}
        onClick={() => (index >= 0 ? pause() : play(items))}
      >
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </Tooltip>
      <Tooltip
        label="Next"
        disabled={!items.length}
        onClick={() => (index < 0 ? play(items, 1 % items.length) : step())}
      >
        <SkipForward fill="currentColor" />
      </Tooltip>
      <Tooltip
        label="Repeat"
        title={"Repeat " + cycle}
        aria-description={cycle}
        aria-pressed={!!repeat}
        className={"icon mode" + (repeat ? " active" : "")}
        onClick={() => update({ repeat: (repeat + 1) % 3 })}
      >
        {repeat === 1 ? <Repeat1 /> : <Repeat />}
      </Tooltip>
    </div>
  );
}
function Quality({ track, open }: { track: Track; open: () => void }) {
  const detail = track.info?.split(" · ");
  const label =
    detail?.find((s) => s.includes("kbps")) || detail?.[0] || "Auto";
  return (
    <button
      className="quality"
      title={track.info || "Automatic · Provider does not report bitrate"}
      aria-label="Audio quality"
      onClick={open}
    >
      <AudioLines />
      <span className="ellipsis">{label}</span>
    </button>
  );
}
function QueueList({ menu }: { menu: Menu }) {
  const { queue, index } = usePlayer();
  function move(from: number, to: number) {
    if (!queue[from] || !queue[to]) return;
    const order = queue.map((_, i) => i);
    order.splice(to, 0, ...order.splice(from, 1));
    update({ queue: order.map((i) => queue[i]), index: order.indexOf(index) });
  }
  if (!queue.length)
    return (
      <p className="meta">
        Play a track or add one from its options to start a queue.
      </p>
    );
  return queue.map((t, i) => (
    <div
      key={t.id + i}
      className={"queue-item " + (i === index ? "current" : "row")}
      draggable
      onDragStart={(e) =>
        e.dataTransfer.setData("application/x-openwave-index", String(i))
      }
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const v = e.dataTransfer.getData("application/x-openwave-index");
        if (v) move(+v, i);
      }}
    >
      <GripVertical />
      <button
        className="item"
        aria-current={i === index}
        onClick={() => play(queue, i)}
      >
        <Art t={t} />
        <span className="track-copy">
          <b>{t.title}</b>
          <small>{t.artist}</small>
        </span>
      </button>
      <Tooltip label="Track options" onClick={() => menu(t)}>
        <MoreHorizontal />
      </Tooltip>
      <div className="reorder">
        <Tooltip
          label={"Move " + t.title + " up"}
          disabled={!i}
          onClick={() => move(i, i - 1)}
        >
          <ChevronUp />
        </Tooltip>
        <Tooltip
          label={"Move " + t.title + " down"}
          disabled={i === queue.length - 1}
          onClick={() => move(i, i + 1)}
        >
          <ChevronDown />
        </Tooltip>
      </div>
    </div>
  ));
}
function Details({
  panel,
  track,
  close,
  menu,
}: {
  panel: Panel;
  track?: Track;
  close: () => void;
  menu: Menu;
}) {
  const swipe = useDismiss(close);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panelRef.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [panel]);
  return (
    <GlassSurface
      variant="thick"
      className="details"
      role="region"
      aria-label={panel + " panel"}
    >
      <div ref={panelRef} className="between" {...swipe}>
        <h2>{panel === "Info" ? "Track information" : panel}</h2>
        <Tooltip label="Close panel" onClick={close}>
          <X />
        </Tooltip>
      </div>
      {panel === "Queue" ? (
        <QueueList menu={menu} />
      ) : (
        track && (
          <>
            <Art t={track} />
            <h3>{track.title}</h3>
            <p>{track.artist}</p>
            {panel === "Lyrics" ? (
              <div className="lyrics">
                {track.lyrics || (
                  <small>Lyrics are unavailable for this track.</small>
                )}
              </div>
            ) : (
              <>
                <dl>
                  {Object.entries({
                    Album: track.album,
                    Genre: track.genre,
                    Source: track.source,
                    Duration: track.duration ? time(track.duration) : null,
                    Quality: track.info || "Automatic · Bitrate unavailable",
                  }).map(
                    ([key, val]) =>
                      val && (
                        <div key={key}>
                          <dt>{key}</dt>
                          <dd>{val}</dd>
                        </div>
                      ),
                  )}
                </dl>
                {track.link && (
                  <a href={track.link} target="_blank" rel="noreferrer">
                    <ExternalLink />
                    View on {track.source}
                  </a>
                )}
              </>
            )}
          </>
        )
      )}
    </GlassSurface>
  );
}
type ViewProps = {
  items: Track[];
  track: Track;
  menu: Menu;
  close: () => void;
  live: boolean;
};
function NowPlayingView({ items, track, menu, close, live }: ViewProps) {
  const [panel, set] = useState<Panel>("");
  const [color, tint] = useState("");
  const swipe = useDismiss(close);
  // A small local sample avoids full-size canvas work. CORS-restricted covers stay neutral.
  useEffect(() => {
    tint("");
    if (!track.art) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = c.height = 12;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(img, 0, 0, 12, 12);
        const pixels = ctx.getImageData(0, 0, 12, 12).data;
        const buckets = new Map<number, number[]>();
        for (let i = 0; i < pixels.length; i += 4) {
          const r = pixels[i],
            g = pixels[i + 1],
            b = pixels[i + 2];
          if (pixels[i + 3] < 128 || Math.max(r, g, b) - Math.min(r, g, b) < 24)
            continue;
          const key = (r >> 6) * 16 + (g >> 6) * 4 + (b >> 6);
          const [n, x, y, z] = buckets.get(key) || [0, 0, 0, 0];
          buckets.set(key, [n + 1, x + r, y + g, z + b]);
        }
        const best = [...buckets.values()].sort((a, b) => b[0] - a[0])[0];
        if (best)
          tint(
            "rgb(" +
              best
                .slice(1)
                .map((v) => Math.round((v / Math.max(...best.slice(1))) * 220))
                .join(" ") +
              ")",
          );
      } catch {
        tint("");
      }
    };
    img.src = track.art;
    return () => {
      img.onload = null;
    };
  }, [track.art]);
  const show = (p: Panel) => set(p === panel ? "" : p);
  return (
    <Modal
      label="Now playing"
      className="now"
      close={() => (panel ? set("") : close())}
    >
      <div className="ambient" style={{ backgroundColor: color }} />
      <div className="between now-top" {...swipe}>
        <Tooltip label="Close now playing" onClick={close}>
          <ChevronDown />
        </Tooltip>
        <b>{live ? "Now playing" : "Ready to play"}</b>
        <Tooltip label="Track options" onClick={() => menu(track)}>
          <MoreHorizontal />
        </Tooltip>
      </div>
      <div className="stage">
        <div className="cover" {...swipe}>
          <Art t={track} eager upgrade={track.largeArt} />
        </div>
        <div className="deck">
          <div className="between">
            <div>
              <h2>{track.title}</h2>
              <p>{track.artist}</p>
            </div>
            <Like track={track} />
          </div>
          <PlaybackSlider track={track} live={live} />
          <Controls items={items} />
          <VolumeSlider />
          <div className="between extras">
            <Tooltip
              label="Lyrics"
              aria-pressed={panel === "Lyrics"}
              onClick={() => show("Lyrics")}
            >
              <MessageSquareQuote />
            </Tooltip>
            <Quality track={track} open={() => show("Info")} />
            <Tooltip
              label="Track information"
              aria-pressed={panel === "Info"}
              onClick={() => show("Info")}
            >
              <Info />
            </Tooltip>
            <Tooltip
              label="Queue"
              aria-pressed={panel === "Queue"}
              onClick={() => show("Queue")}
            >
              <ListMusic />
            </Tooltip>
          </div>
        </div>
      </div>
      {panel && (
        <Details
          panel={panel}
          track={track}
          close={() => set("")}
          menu={menu}
        />
      )}
    </Modal>
  );
}
export function FloatingPlayer({
  fallback,
  menu,
}: {
  fallback: Track[];
  menu: Menu;
}) {
  const { queue, index } = usePlayer();
  const items = queue.length ? queue : fallback;
  const track = items[Math.max(0, index)];
  const [expanded, expand] = useState(false);
  const [panel, set] = useState<Panel>("");
  const open = () => {
    set("");
    expand(true);
  };
  const show = (p: Panel) => set(panel === p ? "" : p);
  useEffect(() => {
    if (!panel) return;
    function dismiss(e: Event) {
      if (document.querySelector("dialog[open]")) return;
      if (
        e instanceof KeyboardEvent
          ? e.key === "Escape"
          : !(e.target as HTMLElement).closest(".details,.player")
      )
        set("");
    }
    window.addEventListener("keydown", dismiss);
    window.addEventListener("pointerdown", dismiss);
    return () => {
      window.removeEventListener("keydown", dismiss);
      window.removeEventListener("pointerdown", dismiss);
    };
  }, [panel]);
  return (
    <>
      <GlassSurface
        role="region"
        aria-label="Music player"
        variant="floating"
        className="player"
      >
        <div className="player-track">
          <button className="item" disabled={!track} onClick={open}>
            <Art t={track} eager />
            <span className="track-copy">
              <b>{track?.title || "Nothing playing"}</b>
              <small>{track?.artist || "Choose a track"}</small>
            </span>
          </button>
          {track && <Like track={track} />}
        </div>
        <div className="transport">
          <Controls items={items} />
          <PlaybackSlider track={track} live={index >= 0} />
        </div>
        <div className="tools">
          {track && <Quality track={track} open={() => show("Info")} />}
          <VolumeSlider />
          <Tooltip
            label="Lyrics"
            aria-pressed={panel === "Lyrics"}
            disabled={!track}
            onClick={() => show("Lyrics")}
          >
            <MessageSquareQuote />
          </Tooltip>
          <Tooltip
            label="Queue"
            aria-pressed={panel === "Queue"}
            onClick={() => show("Queue")}
          >
            <ListMusic />
          </Tooltip>
          <Tooltip label="Now playing" disabled={!track} onClick={open}>
            <Maximize2 />
          </Tooltip>
        </div>
      </GlassSurface>
      {panel && (
        <Details
          track={track}
          panel={panel}
          close={() => set("")}
          menu={menu}
        />
      )}
      {expanded && track && (
        <NowPlayingView
          track={track}
          items={items}
          close={() => expand(false)}
          menu={(t) => {
            expand(false);
            menu(t);
          }}
          live={index >= 0}
        />
      )}
    </>
  );
}
