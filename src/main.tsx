import "./style.css";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { useState, useRef, useEffect, useMemo } from "react";
import { X } from "lucide-react";
import { looksLikeLink } from "./youtube";
import { YouTubePanel } from "./YouTubePanel";
import { providers, type Track, type Collection } from "./providers";
import { fail, pause, play, state, step, usePlayer } from "./player";
import {
  useCatalog,
  categories,
  groupTracks,
  playlistGroups,
  useCollections,
} from "./useCatalog";
import { SettingsView, applyTheme, applyAccent } from "./Settings";
import {
  GlassSidebar,
  GlassTabBar,
  Toolbar,
  ContextMenu,
  NewPlaylist,
  LibraryView,
  pageTitle,
  type Nav,
} from "./Shell";
import { FloatingPlayer } from "./Playback";
import { Home, Results, Browse, Loading } from "./Catalog";
import { GlassSurface, Tooltip, SegmentedControl, Art } from "./ui";
import { initial, useNavigation } from "./useNavigation";

function App() {
  const ready = usePlayer((s) => s.ready),
    lists = usePlayer((s) => s.lists),
    error = usePlayer((s) => s.error);
  const { route, setRoute, tab, switchTab, back } = useNavigation();
  const { page, q, source, offset, category, collection } = route;
  const [theme, appearance] = useState(localStorage.theme || "dark");
  const [, refresh] = useState(0);
  const [collapsed, collapse] = useState(localStorage.sidebar === "collapsed");
  const [modal, show] = useState<"menu" | "new" | "">("");
  const [target, pick] = useState<Track>();
  const input = useRef<HTMLInputElement>(null);
  const searching = page === "Discover" || page === "Search";
  const youtube = searching && source === "YouTube";
  const combined =
    searching && source === "Combined" && !!q.trim() && category === "Tracks";
  const { results, busy, status, recent, homeTracks } = useCatalog(
    page,
    source,
    q,
    offset,
    collection,
  );
  const remote = useCollections(
    q,
    searching &&
      ["Combined", "Audius"].includes(source) &&
      ["Albums", "Playlists"].includes(category),
  );
  const custom = Object.keys(lists).filter((k) => k.startsWith("#"));
  const library = useMemo(
    () => [
      ...new Map(
        [
          ...lists.Local,
          ...lists.Liked,
          ...Object.entries(lists)
            .filter(([k]) => k.startsWith("#"))
            .flatMap(([, tracks]) => tracks),
          ...lists.History,
        ].map((t) => [t.id, t]),
      ).values(),
    ],
    [lists],
  );

  const start = homeTracks.length
    ? homeTracks
    : lists[page]?.length
      ? lists[page]
      : results.length
        ? results
        : library;
  const close = () => show("");
  function changeTheme(value: string) {
    applyTheme(value);
    appearance((localStorage.theme = value));
  }
  function menu(t: Track) {
    pick(t);
    show("menu");
  }
  function create() {
    if (modal !== "menu") pick(undefined);
    show("new");
  }
  const nav: Nav = (p, value = "") => {
    const search = p === "Search" || p === "Discover";
    const provider = !search
      ? "Audius"
      : looksLikeLink(value)
        ? "YouTube"
        : searching
          ? source
          : "Combined";
    setRoute({ ...initial, page: p, q: value, source: provider });
    if (p === "Search" && !value) input.current?.focus();
    close();
  };
  function open(item: Collection) {
    if (item.kind === "Playlists" && !item.remoteId) {
      nav("#" + item.name);
      return;
    }
    setRoute({ ...initial, page: "Collection", collection: item });
  }
  useEffect(() => {
    const match = matchMedia("(prefers-color-scheme: light)");
    function sync() {
      if (theme === "system") {
        applyTheme("system");
        refresh((n) => n + 1);
      }
    }
    match.addEventListener("change", sync);
    return () => match.removeEventListener("change", sync);
  }, [theme]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector("dialog[open]")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (page !== "Search") flushSync(() => nav("Search"));
        input.current?.focus();
        input.current?.select();
        window.scrollTo(0, 0);
        return;
      }
      const el = e.target as HTMLElement;
      if (searching && ["ArrowDown", "ArrowUp"].includes(e.key)) {
        const matches = Array.from(
          document.querySelectorAll<HTMLElement>(
            "main .video-result, main .item, main .tile-play, main button.tile, main .recent button, main .keywords button",
          ),
        );
        const i = matches.indexOf(el);
        if ((el === input.current || i !== -1) && matches.length) {
          e.preventDefault();
          const next =
            e.key === "ArrowDown"
              ? matches[(i + 1) % matches.length]
              : matches[i - 1] || input.current;
          next?.focus();
          next?.scrollIntoView({ block: "nearest" });
          return;
        }
      }
      if (
        el.closest("button,input,select,summary,a,textarea") ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey
      )
        return;
      if (e.code === "Space") {
        e.preventDefault();
        if (state().index >= 0) pause();
        else void play(state().queue.length ? state().queue : start);
      }
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  if (!ready) return <p role="status">{error || "Opening library…"}</p>;
  const props = { page, nav, custom, create };
  function select(provider: string) {
    setRoute({
      ...route,
      source: provider,
      q: provider !== "YouTube" && looksLikeLink(q) ? "" : q,
      category: "Tracks",
      offset: 0,
    });
  }
  const browse = searching && !q.trim() && !youtube;
  const kind = searching ? category : page;
  const grouped = ["Albums", "Playlists", "Artists"].includes(kind);
  const tracks = searching || collection ? results : lists[page] || [];
  const groups = grouped
    ? [
        ...remote.items.filter((item) => item.kind === kind),
        ...(kind === "Playlists"
          ? playlistGroups(custom, lists, q)
          : groupTracks(searching ? tracks : library, kind)),
      ]
    : undefined;
  const title = collection
    ? { Albums: "Album", Artists: "Artist", Playlists: "Playlist" }[
        collection.kind
      ]
    : page === "Local"
      ? "Local music"
      : pageTitle(page);
  const empty =
    page === "Local"
      ? "Import music to listen offline."
      : page.startsWith("#")
        ? "Use track options to add music."
        : searching
          ? "No matching " + category.toLowerCase() + "."
          : page === "Albums"
            ? "Albums appear here when library tracks have album tags."
            : page === "Playlists"
              ? "Create a playlist to collect tracks."
              : page === "Artists"
                ? "Like a song or import music to add artists."
                : "No tracks here yet.";
  return (
    <div className={"app" + (collapsed ? " collapsed" : "")}>
      <GlassSidebar
        {...props}
        collapsed={collapsed}
        collapse={() => {
          localStorage.sidebar = collapsed ? "open" : "collapsed";
          collapse(!collapsed);
        }}
      />
      <main>
        <Toolbar
          nav={nav}
          page={page}
          title={title}
          back={back}
          query={q}
          input={input}
          youtube={youtube}
          videos={combined || youtube}
          change={(v) => nav("Search", v)}
          theme={() =>
            changeTheme(
              document.documentElement.dataset.theme === "light"
                ? "dark"
                : "light",
            )
          }
        />
        <div className="content" key={page}>
          {page === "Home" ? (
            <Home
              viewAll={() => {
                setRoute({
                  ...initial,
                  page: "Discover",
                  source: results[0]?.source || "Audius",
                });
              }}
              items={results}
              status={status}
              busy={busy}
              nav={nav}
              menu={menu}
              open={open}
            />
          ) : page === "Settings" ? (
            <SettingsView theme={theme} setTheme={changeTheme} />
          ) : page === "Library" ? (
            <LibraryView {...props} />
          ) : (
            <>
              {collection && (
                <div className="detail-heading">
                  <Art t={collection} />
                  <div>
                    <h2>{collection.name}</h2>
                    <p>
                      {collection.artist}
                      {collection.remoteId ? " · Audius" : ""}
                    </p>
                  </div>
                </div>
              )}
              {searching && (
                <>
                  <div className="filters">
                    <SegmentedControl
                      label="Music provider"
                      options={[
                        "Combined",
                        ...Object.keys(providers),
                        "Local",
                        "YouTube",
                      ]}
                      value={source}
                      change={select}
                    />
                  </div>
                  {browse && (
                    <Browse recent={recent} search={(v) => nav(page, v)} />
                  )}
                  {!browse && !youtube && (
                    <div
                      role="group"
                      aria-label="Search categories"
                      className="category"
                    >
                      {categories.map((k) => (
                        <button
                          key={k}
                          aria-pressed={k === category}
                          onClick={() =>
                            setRoute({ ...route, category: k, offset: 0 })
                          }
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                  )}
                  {(combined || youtube) && (
                    <YouTubePanel
                      query={q}
                      onShowAll={combined ? () => select("YouTube") : undefined}
                    />
                  )}
                </>
              )}
              {!youtube && !(page === "Search" && browse) && (
                <>
                  {(searching || collection) && status && (
                    <p role="status">{status}</p>
                  )}
                  {remote.status && <p role="status">{remote.status}</p>}
                  {(searching || collection) && busy ? (
                    <>
                      {combined && <h2>Audio tracks</h2>}
                      <Loading />
                    </>
                  ) : (
                    <Results
                      key={kind}
                      page={page}
                      create={create}
                      title={
                        combined
                          ? "Audio tracks"
                          : browse
                            ? "Tracks"
                            : undefined
                      }
                      source={searching}
                      empty={(status && !grouped) || remote.status ? "" : empty}
                      items={tracks}
                      groups={groups}
                      menu={menu}
                      open={open}
                    />
                  )}
                  {searching && !busy && !grouped && (
                    <div className="pages">
                      {[-1, 1].map((n) => (
                        <button
                          className="chip"
                          key={n}
                          disabled={n < 0 ? !offset : !tracks.length}
                          onClick={() => {
                            setRoute({ ...route, offset: offset + n });
                          }}
                        >
                          {n < 0 ? "Previous page" : "Next page"}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </main>
      <FloatingPlayer fallback={start} menu={menu} />
      <GlassTabBar
        tab={tab}
        select={(next) => {
          // The search field can be hidden on the outgoing mobile screen.
          let focusSearch = false;
          flushSync(() => {
            focusSearch = switchTab(next);
          });
          if (focusSearch) {
            input.current?.focus({ preventScroll: true });
            input.current?.select();
          }
        }}
      />
      {error && (
        <GlassSurface variant="floating" className="toast" role="alert">
          {error}
          <Tooltip label="Dismiss" onClick={() => fail("")}>
            <X />
          </Tooltip>
        </GlassSurface>
      )}
      {modal === "new" && (
        <NewPlaylist target={target} nav={nav} close={close} />
      )}
      {modal === "menu" && target && (
        <ContextMenu {...props} target={target} close={close} />
      )}
    </div>
  );
}
applyTheme(localStorage.theme || "dark");
applyAccent(localStorage.accent || "mono");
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
