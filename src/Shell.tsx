import { useRef, useState, type RefObject } from "react";
import { tabs, type Tab } from "./useNavigation";
import {
  House,
  Compass,
  Heart,
  History,
  FolderOpen,
  Settings,
  Plus,
  Search,
  ListMusic,
  PanelLeft,
  Disc3,
  Users,
  Library,
  ChevronRight,
  ArrowDownToLine,
  X,
  Sun,
  Moon,
  ChevronLeft,
} from "lucide-react";
import { GlassSurface, Tooltip, BottomSheet, Art } from "./ui";
import { importFiles, remove, save, toggle, update, usePlayer } from "./player";
import { Clock3, Music2, ListPlus, ExternalLink, Trash2 } from "lucide-react";
import type { Track } from "./providers";
const destinations = {
  Home: House,
  Search,
  Discover: Compass,
  History,
  Liked: Heart,
  Albums: Disc3,
  Artists: Users,
  Playlists: ListMusic,
  Local: FolderOpen,
  Settings,
  Library,
};
const labels: Record<string, string> = {
  History: "Recently played",
  Liked: "Liked songs",
  Local: "Local files",
};
export const pageTitle = (key: string) =>
  key.startsWith("#") ? key.slice(1) : labels[key] || key;
export type Nav = (p: string, q?: string) => void;
type NavProps = {
  page: string;
  nav: Nav;
  custom: string[];
  create: () => void;
};
function Destination({
  id,
  page,
  nav,
}: {
  id: string;
  page: string;
  nav: Nav;
}) {
  const Icon = destinations[id as keyof typeof destinations] || ListMusic;
  return (
    <button
      title={pageTitle(id)}
      aria-label={pageTitle(id)}
      aria-current={page === id ? "page" : undefined}
      onClick={() => nav(id)}
    >
      <Icon />
      <span className="ellipsis">{pageTitle(id)}</span>
    </button>
  );
}
const library = ["History", "Liked", "Albums", "Artists", "Playlists", "Local"];
export function GlassSidebar({
  page,
  nav,
  custom,
  create,
  collapsed,
  collapse,
}: NavProps & { collapsed: boolean; collapse: () => void }) {
  const link = (id: string) => (
    <Destination key={id} id={id} page={page} nav={nav} />
  );
  return (
    <GlassSurface
      role="navigation"
      aria-label="Main"
      className="sidebar"
      variant="thin"
    >
      <div className="branding">
        <button
          className="brand"
          aria-label="OpenWave"
          onClick={() => nav("Home")}
        >
          <svg
            viewBox="0 0 36 36"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
            aria-hidden
          >
            <path d="M3 15v6m7.5-13v20M18 3v30m7.5-23v16M33 15v6" />
          </svg>
          <span>OpenWave</span>
        </button>
        <Tooltip
          label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          onClick={collapse}
        >
          <PanelLeft />
        </Tooltip>
      </div>
      <nav className="links">
        {["Home", "Search", "Discover"].map(link)}
        <h3>Library</h3>
        {library.map(link)}
        <div className="playlists-heading">
          <h3>Your playlists</h3>
          <Tooltip label="Create playlist" onClick={create}>
            <Plus />
          </Tooltip>
        </div>
        {custom.map(link)}
        {!custom.length && (
          <button className="add" onClick={create} title="New playlist">
            <Plus />
            <span>New playlist</span>
          </button>
        )}
      </nav>
      <div className="links settings-link">{link("Settings")}</div>
    </GlassSurface>
  );
}
export function GlassTabBar({
  tab,
  select,
}: {
  tab: Tab;
  select: (tab: Tab) => void;
}) {
  return (
    <GlassSurface
      role="navigation"
      aria-label="Tabs"
      className="tabs"
      variant="floating"
    >
      <span
        className="tab-selection"
        aria-hidden
        style={{ transform: "translateX(" + tabs.indexOf(tab) * 100 + "%)" }}
      />
      {tabs.map((id) => (
        <Destination key={id} page={tab} id={id} nav={() => select(id)} />
      ))}
    </GlassSurface>
  );
}
export function LibraryView({ nav, page, custom, create }: NavProps) {
  return (
    <div className="library-view">
      {library.map((id) => (
        <div key={id}>
          <Destination id={id} page={page} nav={nav} />
          <ChevronRight />
        </div>
      ))}
      <div className="section-head">
        <h2>Your playlists</h2>
        <Tooltip label="New playlist" onClick={create}>
          <Plus />
        </Tooltip>
      </div>
      {custom.map((id) => (
        <Destination key={id} id={id} nav={nav} page={page} />
      ))}
    </div>
  );
}
type SearchProps = {
  query: string;
  change: (q: string) => void;
  youtube: boolean;
  videos: boolean;
  input: RefObject<HTMLInputElement | null>;
};
export function SearchField({
  query,
  change,
  youtube,
  videos,
  input,
}: SearchProps) {
  const label = youtube ? "YouTube title or link" : "Search tracks and artists";
  return (
    <GlassSurface className="search-field" role="search">
      <Search />
      <input
        type="text"
        enterKeyHint="search"
        ref={input}
        aria-keyshortcuts="Control+k Meta+k"
        placeholder={label}
        aria-label={label}
        form={videos ? "youtube-actions" : undefined}
        value={query}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            if (query) change("");
            else e.currentTarget.blur();
          }
        }}
      />
      {query ? (
        <Tooltip
          label="Clear search"
          onClick={() => {
            change("");
            input.current?.focus();
          }}
        >
          <X />
        </Tooltip>
      ) : (
        <kbd>{/Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>
      )}
    </GlassSurface>
  );
}
export function Toolbar({
  title,
  page,
  back,
  nav,
  theme,
  ...search
}: SearchProps & {
  title: string;
  page: string;
  back?: () => void;
  nav: Nav;
  theme: () => void;
}) {
  const files = useRef<HTMLInputElement>(null);
  const light = document.documentElement.dataset.theme === "light";
  return (
    <header className="toolbar" data-page={page} data-nested={!!back}>
      <div className="page-title">
        {back && (
          <Tooltip
            label="Back"
            className={page === "Collection" ? "circle" : "circle mobile-only"}
            onClick={back}
          >
            <ChevronLeft />
          </Tooltip>
        )}
        <h1 title={title} className="ellipsis">
          {title}
        </h1>
      </div>
      <SearchField {...search} />
      {page === "Library" && (
        <Tooltip
          className="circle mobile-only"
          label="Settings"
          onClick={() => nav("Settings")}
        >
          <Settings />
        </Tooltip>
      )}
      {page === "Search" && (
        <button
          className="mobile-only discover-link"
          onClick={() => nav("Discover")}
        >
          <Compass />
          Discover
        </button>
      )}
      <button
        className="chip import"
        aria-label="Import music"
        onClick={() => files.current?.click()}
      >
        <ArrowDownToLine />
        <span>Import music</span>
      </button>
      <input
        hidden
        multiple
        type="file"
        id="files"
        ref={files}
        accept="audio/*,.flac,.opus,.m4a"
        onChange={(e) => {
          void importFiles(Array.from(e.target.files || []));
          e.target.value = "";
          nav("Local");
        }}
      />
      <Tooltip
        className="circle"
        label={light ? "Use dark theme" : "Use light theme"}
        onClick={theme}
      >
        {light ? <Moon /> : <Sun />}
      </Tooltip>
    </header>
  );
}
function usePlaylistWrite() {
  const [status, setStatus] = useState<"idle" | "saving" | "failed">("idle");
  async function commit(write: Promise<boolean>, done: () => void) {
    setStatus("saving");
    if (await write) done();
    else setStatus("failed");
  }
  return {
    commit,
    saving: status === "saving",
    error: status === "failed" && (
      <small role="alert">
        Playlist not saved. Check device space and retry.
      </small>
    ),
  };
}

export function NewPlaylist({
  target,
  nav,
  close,
}: {
  target?: Track;
  nav: Nav;
  close: () => void;
}) {
  const [name, set] = useState("");
  const { commit, saving, error } = usePlaylistWrite();
  const lists = usePlayer((s) => s.lists);
  const key = "#" + name.trim();
  return (
    <BottomSheet
      label="New playlist"
      close={() => {
        if (!saving) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (saving || !name.trim() || lists[key]) return;
          void commit(save(key, target ? [target] : []), () => nav(key));
        }}
      >
        {target && <p className="ellipsis">Includes {target.title}</p>}
        <input
          data-focus
          className="field"
          aria-label="Playlist name"
          placeholder="Playlist name"
          disabled={saving}
          value={name}
          onChange={(e) => set(e.target.value)}
        />
        {error}
        {!saving && lists[key] && (
          <small role="alert">This playlist already exists.</small>
        )}
        <button
          className="primary"
          disabled={saving || !name.trim() || !!lists[key]}
        >
          {saving ? "Saving…" : "Create"}
        </button>
      </form>
    </BottomSheet>
  );
}
export function ContextMenu({
  target: t,
  page,
  nav,
  custom,
  create,
  close,
}: NavProps & { target: Track; close: () => void }) {
  const { lists, queue, index } = usePlayer();
  const { commit, saving, error } = usePlaylistWrite();
  return (
    <BottomSheet
      close={() => {
        if (!saving) close();
      }}
      label="Track options"
      className="menu"
      heading={
        <div className="summary">
          <Art t={t} />
          <span className="track-copy">
            <b>{t.title}</b>
            <small>{t.artist}</small>
          </span>
        </div>
      }
    >
      <p className="meta">
        {[t.source, t.album, t.info].filter(Boolean).join(" · ")}
      </p>
      {error}
      {saving && <small role="status">Saving playlist…</small>}
      <div className="menu-actions" inert={saving}>
        <button
          onClick={() => {
            update({ queue: queue.toSpliced(index + 1, 0, t) });
            close();
          }}
        >
          <Clock3 />
          Play next
        </button>
        <button
          onClick={() => {
            update({ queue: [...queue, t] });
            close();
          }}
        >
          <ListPlus />
          Add to queue
        </button>
        <button onClick={() => nav("Search", t.artist)}>
          <Music2 />
          Search artist
        </button>
        {t.link && (
          <a href={t.link} target="_blank" rel="noreferrer">
            <ExternalLink />
            View on {t.source}
          </a>
        )}
        {page === "Local" && t.source === "Local" && (
          <button
            onClick={() => {
              if (confirm("Delete this file from OpenWave?")) void remove(t);
              close();
            }}
          >
            <Trash2 />
            Delete local copy
          </button>
        )}
        <h3>Playlists</h3>
        {custom.map((k) => (
          <button key={k} onClick={() => void commit(toggle(k, t), close)}>
            <ListMusic />
            {lists[k].some((x) => x.id === t.id) ? "Remove from " : "Add to "}
            {k.slice(1)}
          </button>
        ))}
        <button onClick={create}>
          <Plus />
          New playlist
        </button>
      </div>
    </BottomSheet>
  );
}
