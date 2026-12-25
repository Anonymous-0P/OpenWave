import { useState, useRef, useEffect, useMemo, type ReactNode } from "react";
import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Play,
  LayoutGrid,
  List,
  Plus,
  History,
  ArrowUpRight,
} from "lucide-react";
import { play, usePlayer } from "./player";
import { unique, type Collection, type Track } from "./providers";
import { Art, Like, SegmentedControl, Tooltip, time } from "./ui";
import { genres, groupTracks, useCollections } from "./useCatalog";
import type { Nav } from "./Shell";
type Actions = {
  menu: (t: Track) => void;
  open: (item: Collection) => void;
  nav: Nav;
};
type TrackProps = { items: Track[]; i: number; menu: Actions["menu"] };
export function TrackRow({
  items,
  i,
  menu,
  source = false,
  compact = false,
}: TrackProps & { source?: boolean; compact?: boolean }) {
  const t = items[i];
  const current = usePlayer((s) => s.queue[s.index]?.id === t.id);
  return (
    <div
      className={"row track" + (current ? " current" : "")}
      onContextMenu={(e) => {
        e.preventDefault();
        menu(t);
      }}
    >
      <button
        className="item"
        aria-current={current}
        title={t.title + " · " + t.artist}
        onClick={() => play(items, i)}
      >
        {!compact && (
          <span className="number">
            {current ? <AudioLines /> : String(i + 1).padStart(2, "0")}
          </span>
        )}
        <Art t={t} />
        <span className="track-copy">
          <b>{t.title}</b>
          <small>{t.artist}</small>
        </span>
      </button>
      {!compact && (
        <small className="tag ellipsis">
          {source ? t.source : t.album || t.genre || t.source}
        </small>
      )}
      <small className="duration">{time(t.duration || NaN)}</small>
      <Like track={t} />
      <Tooltip label="Track options" onClick={() => menu(t)}>
        <MoreHorizontal />
      </Tooltip>
    </div>
  );
}
export function AlbumTile({ items, i, menu }: TrackProps) {
  const t = items[i];
  return (
    <div
      className="tile"
      onContextMenu={(e) => {
        e.preventDefault();
        menu(t);
      }}
    >
      <button
        className="tile-play"
        title={t.title + " · " + t.artist}
        onClick={() => play(items, i)}
      >
        <Art t={t} />
        <span className="tile-copy">
          <b>{t.title}</b>
          <small>{t.artist}</small>
        </span>
        <span className="play-cue">
          <Play fill="currentColor" />
        </span>
      </button>
      <Tooltip
        label="Track options"
        className="tile-menu icon"
        onClick={() => menu(t)}
      >
        <MoreHorizontal />
      </Tooltip>
    </div>
  );
}
function ArtistTile({
  item,
  open,
}: {
  item: Collection;
  open: Actions["open"];
}) {
  return (
    <button
      className="tile artist"
      onClick={() => open(item)}
      title={item.name}
    >
      <Art t={item} />
      <b>{item.name}</b>
    </button>
  );
}
function GroupTile({
  item,
  open,
}: {
  item: Collection;
  open: Actions["open"];
}) {
  if (item.kind === "Artists") return <ArtistTile item={item} open={open} />;
  return (
    <button
      className="tile group-tile"
      title={item.name}
      onClick={() => open(item)}
    >
      <Art t={item} />
      <span className="tile-copy">
        <b>{item.name}</b>
        <small>{item.artist}</small>
      </span>
    </button>
  );
}
function Rail({
  title,
  children,
  artist = false,
  action,
}: {
  title: string;
  children: ReactNode;
  artist?: boolean;
  action?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [ends, set] = useState([true, false]);
  useEffect(() => {
    const el = ref.current!;
    function check() {
      const left = el.scrollLeft < 2,
        right = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
      set((old) => (old[0] === left && old[1] === right ? old : [left, right]));
    }
    const observer = new ResizeObserver(check);
    observer.observe(el);
    check();
    el.addEventListener("scroll", check, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", check);
    };
  }, [children]);
  function slide(d: number) {
    const el = ref.current!;
    el.scrollBy({ left: d * el.clientWidth });
  }
  return (
    <section className="shelf">
      <div className="section-head">
        <h2>{title}</h2>
        <div className="inline">
          {action}
          {!(ends[0] && ends[1]) && (
            <div className="arrows">
              <Tooltip
                label={"Previous " + title}
                disabled={ends[0]}
                onClick={() => slide(-1)}
              >
                <ChevronLeft />
              </Tooltip>
              <Tooltip
                label={"Next " + title}
                disabled={ends[1]}
                onClick={() => slide(1)}
              >
                <ChevronRight />
              </Tooltip>
            </div>
          )}
        </div>
      </div>
      <div ref={ref} className={"cards rail" + (artist ? " artists" : "")}>
        {children}
      </div>
    </section>
  );
}
export function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading music"
      className="cards rail loading"
    >
      {Array.from({ length: 7 }, (_, i) => (
        <span className="art" key={i} />
      ))}
    </div>
  );
}
export function Home({
  items,
  nav,
  menu,
  open,
  busy,
  status,
  viewAll,
}: {
  viewAll: () => void;
  items: Track[];
  busy: boolean;
  status: string;
} & Actions) {
  const lists = usePlayer((s) => s.lists);
  const recent = unique(lists.History).slice(0, 12);
  const { personal, explore, artists, byGenre } = useMemo(() => {
    const interests = lists.History.concat(lists.Liked);
    const ranked = items
      .slice(5)
      .map((t) => ({
        t,
        score: interests.reduce(
          (n, v) =>
            n +
            (v.artist === t.artist
              ? 3
              : v.genre && v.genre === t.genre
                ? 1
                : 0),
          0,
        ),
      }))
      .sort((a, b) => b.score - a.score);
    const personal = ranked.filter((r) => r.score > 0).map((r) => r.t);
    const byGenre = new Map<string, Track[]>();
    for (const t of items)
      if (t.genre) byGenre.set(t.genre, [...(byGenre.get(t.genre) || []), t]);
    return {
      personal,
      explore: ranked.map((r) => r.t),
      artists: groupTracks(items, "Artists"),
      byGenre: [...byGenre].sort((a, b) => b[1].length - a[1].length),
    };
  }, [items, lists]);
  const { items: groups } = useCollections(
    byGenre[0]?.[0] || "",
    items[0]?.source === "Audius" && !busy,
  );
  const albums = groups.filter((g) => g.kind === "Albums");
  const more = personal.length ? personal : explore;
  const trending = items[0]?.source !== "Archive";
  return (
    <>
      {status && <p role="status">{status}</p>}
      {(busy || items.length > 0) && (
        <Rail
          title={trending ? "Trending now" : "From the Archive"}
          action={
            !busy && (
              <button className="text-action" onClick={viewAll}>
                View all
              </button>
            )
          }
        >
          {busy
            ? Array.from({ length: 7 }, (_, i) => (
                <span key={i} className="art loading" />
              ))
            : items
                .slice(0, 10)
                .map((t, i) => (
                  <AlbumTile key={t.id} items={items} i={i} menu={menu} />
                ))}
        </Rail>
      )}
      {recent.length > 0 && (
        <Rail
          title="Recently played"
          action={
            <button className="text-action" onClick={() => nav("History")}>
              View all
            </button>
          }
        >
          {recent.map((t, i) => (
            <AlbumTile key={t.id} items={recent} i={i} menu={menu} />
          ))}
        </Rail>
      )}
      {!busy && more.length > 0 && (
        <section className="shelf">
          <div className="section-head">
            <h2>{personal.length ? "Made for you" : "More to explore"}</h2>
            <button className="text-action" onClick={() => play(more)}>
              <Play fill="currentColor" />
              Play all
            </button>
          </div>
          <div className="picks">
            {more.slice(0, 8).map((t, i) => (
              <TrackRow key={t.id} items={more} i={i} compact menu={menu} />
            ))}
          </div>
        </section>
      )}
      {!busy && artists.length > 0 && (
        <Rail title="Discover artists" artist>
          {artists.slice(0, 14).map((a) => (
            <ArtistTile key={a.name} item={a} open={open} />
          ))}
        </Rail>
      )}
      {albums.length > 0 && (
        <Rail title="Recommended albums">
          {albums.map((a) => (
            <GroupTile item={a} key={a.remoteId} open={open} />
          ))}
        </Rail>
      )}
      {!busy && byGenre.length > 0 && (
        <section className="shelf">
          <h2>Browse by genre</h2>
          <div className="genres">
            {byGenre.slice(0, 10).map(([name, tracks]) => (
              <button key={name} onClick={() => nav("Discover", name)}>
                <Art t={tracks[0]} />
                <span className="ellipsis">{name}</span>
                <ChevronRight />
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
export function Browse({
  recent,
  search,
}: {
  recent: string[];
  search: (q: string) => void;
}) {
  return (
    <>
      {recent.length > 0 && (
        <section className="shelf">
          <h2>Recent searches</h2>
          <div className="recent">
            {recent.map((k) => (
              <button key={k} onClick={() => search(k)}>
                <History />
                <span className="ellipsis">{k}</span>
                <ArrowUpRight />
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="shelf">
        <h2>Browse genres and languages</h2>
        <div className="keywords">
          {genres.map((k) => (
            <button key={k} onClick={() => search(k)}>
              {k}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
type ResultsProps = {
  items: Track[];
  groups?: Collection[];
  page: string;
  create: () => void;
  empty: string;
  source?: boolean;
  title?: string;
  menu: Actions["menu"];
  open: Actions["open"];
};
export function Results({
  items,
  groups,
  page,
  create,
  empty,
  source,
  title,
  menu,
  open,
}: ResultsProps) {
  const key = groups ? "groupView" : "trackView";
  const [mode, set] = useState(localStorage[key] || (groups ? "Grid" : "List"));
  const [sort, by] = useState("Default");
  const ordered = useMemo(() => {
    if (sort === "Default") return items;
    return [...items].sort((a, b) =>
      sort === "Duration"
        ? (a.duration || 0) - (b.duration || 0)
        : sort === "Artist"
          ? a.artist.localeCompare(b.artist)
          : a.title.localeCompare(b.title),
    );
  }, [items, sort]);
  const collections =
    groups && sort !== "Default"
      ? [...groups].sort((a, b) =>
          sort === "Artist"
            ? a.artist.localeCompare(b.artist)
            : a.name.localeCompare(b.name),
        )
      : groups;
  const count = groups?.length ?? items.length;
  return (
    <section className="results">
      <div className="section-head">
        {title ? (
          <h2>{title}</h2>
        ) : (
          <div className="inline">
            {page === "Playlists" && (
              <button className="primary" onClick={create}>
                <Plus />
                New playlist
              </button>
            )}
            {!groups && !!count && (
              <button className="primary" onClick={() => play(ordered)}>
                <Play fill="currentColor" />
                Play all
              </button>
            )}
          </div>
        )}
        {!!count && (
          <div className="inline">
            <select
              aria-label="Sort by"
              value={sort}
              onChange={(e) => by(e.target.value)}
            >
              <option value="Default">Default order</option>
              <option>Title</option>
              <option>Artist</option>
              {!groups && <option>Duration</option>}
            </select>
            <SegmentedControl
              label="View"
              options={["Grid", "List"]}
              icons={[<LayoutGrid />, <List />]}
              value={mode}
              change={(v) => {
                localStorage[key] = v;
                set(v);
              }}
            />
          </div>
        )}
      </div>
      {!count && empty && (
        <p className="empty" role="status">
          {empty}
        </p>
      )}
      <div className={mode === "Grid" ? "cards grid-view" : "list-view"}>
        {collections
          ? collections.map((c, i) => (
              <GroupTile key={i + c.name} item={c} open={open} />
            ))
          : ordered.map((t, i) =>
              mode === "Grid" ? (
                <AlbumTile key={t.id + i} items={ordered} i={i} menu={menu} />
              ) : (
                <TrackRow
                  key={t.id + i}
                  items={ordered}
                  i={i}
                  menu={menu}
                  source={source}
                />
              ),
            )}
      </div>
    </section>
  );
}
