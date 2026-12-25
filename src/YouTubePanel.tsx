import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Play, X, ChevronRight } from "lucide-react";
import {
  looksLikeLink,
  parseYouTubeLink,
  playerURL,
  type VideoRef,
  type VideoResult,
} from "./youtube";
import { takePlaybackForVideo } from "./player";
import "./youtube.css";

import { hasVideoSearchKey, searchVideos } from "./videoSearch";
const entities: Record<string, string> = {
  "&amp;": "&",
  "&#39;": "'",
  "&quot;": '"',
  "&lt;": "<",
  "&gt;": ">",
};
function decodeTitle(text: string) {
  return text.replace(/&(?:amp|#39|quot|lt|gt);/g, (token) => entities[token]);
}

function VideoDialog({ video, close }: { video: VideoRef; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    const release = takePlaybackForVideo();
    node.showModal();
    function hide() {
      if (document.hidden) close();
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      node.close();
      release();
    };
  }, [close]);
  return (
    <dialog
      ref={dialog}
      className="video-dialog"
      onCancel={close}
      aria-label="YouTube player"
    >
      <div className="video-toolbar">
        <b>YouTube</b>
        <button aria-label="Close video" onClick={close}>
          <X />
        </button>
      </div>
      <iframe
        title="YouTube video player"
        src={playerURL(video)}
        referrerPolicy="strict-origin-when-cross-origin"
        allow="autoplay; encrypted-media; fullscreen"
        allowFullScreen
      />
      <small>
        Use the video controls to play or pause. Closing the player or switching
        tabs stops playback.
      </small>
    </dialog>
  );
}

type Props = { query: string; onShowAll?: () => void };
export function YouTubePanel({ query, onShowAll }: Props) {
  const [video, setVideo] = useState<VideoRef | null>(null);
  const close = useCallback(() => setVideo(null), []);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [results, setResults] = useState<VideoResult[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const submitNow = useRef<(() => void) | null>(null);
  const term = query.trim();
  const ref = parseYouTubeLink(term);
  const link = looksLikeLink(term);

  useEffect(() => {
    const controller = new AbortController();
    hasVideoSearchKey(controller.signal).then((ready) => {
      if (!controller.signal.aborted) setConfigured(ready);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    setStatus("");
    setResults([]);
    setBusy(false);
    if (!term || link || configured === null) return;
    if (term.length > 160) {
      setStatus("Use 160 characters or fewer.");
      return;
    }
    if (!navigator.onLine) {
      setStatus("Reconnect to search YouTube.");
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setBusy(true);
    const run = async () => {
      submitNow.current = null;
      try {
        const items = await searchVideos(term, configured, signal);
        if (signal.aborted) return;
        setResults(items);
        if (!items.length)
          setStatus(
            configured
              ? "No embeddable videos found for this title."
              : "No public video links found. Try just the song title or paste a YouTube link.",
          );
      } catch (error) {
        if (!signal.aborted)
          setStatus(
            error instanceof Error && error.name === "Error"
              ? error.message
              : "Video search timed out. Try another search.",
          );
      } finally {
        if (!signal.aborted) setBusy(false);
      }
    };
    const timer = window.setTimeout(run, 700);
    submitNow.current = () => {
      window.clearTimeout(timer);
      void run();
    };
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      submitNow.current = null;
    };
  }, [term, configured, link]);

  return (
    <section
      className={"video-panel" + (onShowAll ? " compact" : "")}
      aria-label="YouTube results"
    >
      <form
        id="youtube-actions"
        onSubmit={(e) => {
          e.preventDefault();
          if (ref) {
            if (navigator.onLine) setVideo(ref);
            else setStatus("Reconnect to use YouTube.");
          } else submitNow.current?.();
        }}
      >
        <div>
          <h2>
            {ref
              ? ref.kind === "video"
                ? "Video ready"
                : "Playlist ready"
              : "YouTube"}
          </h2>
          {link && !ref && (
            <p role="alert">Use a secure YouTube video or playlist link.</p>
          )}
          {!link && !term && (
            <p>
              Type a song name or paste a YouTube link in the search bar above.
            </p>
          )}
          {!link && configured === false && (
            <small>Public video links from Wikimedia · Limited catalog</small>
          )}
        </div>
        {ref && (
          <button className="primary" type="submit">
            <Play fill="currentColor" />
            Play here
          </button>
        )}
        {onShowAll && results.length > 3 && (
          <button className="chip" type="button" onClick={onShowAll}>
            View all {results.length} <ChevronRight />
          </button>
        )}
      </form>
      {(busy || (configured === null && term && !link)) && (
        <p role="status" className="animate-pulse">
          Searching for videos…
        </p>
      )}
      {status && <p role="status">{status}</p>}
      {results.length > 0 && (
        <div className="video-grid">
          {(onShowAll ? results.slice(0, 3) : results).map((item) => (
            <button
              type="button"
              className="video-result"
              key={item.id}
              onClick={() => setVideo({ kind: "video", id: item.id })}
            >
              <div className="video-cover">
                {item.thumbnail ? (
                  <img loading="lazy" alt="" src={item.thumbnail} />
                ) : (
                  <Play />
                )}
              </div>
              <span>
                <b>{decodeTitle(item.title)}</b>
                <small>{decodeTitle(item.channel)}</small>
              </span>
            </button>
          ))}
        </div>
      )}
      <details>
        <summary>
          By using this player or search you agree to YouTube’s terms and the
          privacy policy.
        </summary>
        <p>
          OpenWave uses YouTube API Services. In Combined and YouTube, titles go
          to the search server and Google when configured. Otherwise Wikimedia
          receives the title and YouTube receives public video IDs. Google
          receives your IP address and may use cookies or device storage when
          thumbnails or the player load. OpenWave keeps these results in memory
          and leaves YouTube out of listening history. Up to ten recent results
          can be reused for three minutes. Clear cache in Settings to discard
          them.
        </p>
        <div className="flex gap-4 flex-wrap">
          <a
            href="https://www.youtube.com/t/terms"
            target="_blank"
            rel="noreferrer"
          >
            YouTube Terms of Service
          </a>
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noreferrer"
          >
            Google Privacy Policy
          </a>
        </div>
      </details>

      {video && <VideoDialog video={video} close={close} />}
    </section>
  );
}
