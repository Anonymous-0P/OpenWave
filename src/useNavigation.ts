import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Collection } from "./providers";

export const tabs = ["Home", "Search", "Library"] as const;
export type Tab = (typeof tabs)[number];
export const initial = {
  page: "Home",
  q: "",
  source: "Audius",
  offset: 0,
  category: "Tracks",
};
type Route = typeof initial & { collection?: Collection };
type Screen = {
  route: Route;
  tab: Tab;
  y: number;
  parent?: Screen;
};

function root(tab: Tab): Screen {
  return {
    route: {
      ...initial,
      page: tab,
      source: tab === "Search" ? "Combined" : "Audius",
    },
    tab,
    y: 0,
  };
}

const mobile = () =>
  matchMedia(
    "(max-width: 700px), (max-height: 480px) and (max-width: 960px) and (pointer: coarse)",
  ).matches;

export function useNavigation() {
  const [screen, display] = useState(() => root("Home"));
  const current = useRef(screen);
  const saved = useRef(new Map<Tab, Screen>());
  // Keep private queries, artwork and local tracks out of browser history.
  const visits = useRef(new Map<number, Screen>());
  const serial = useRef<number>(history.state?.openWave ?? 0);
  const active = useRef<number | undefined>(history.state?.openWave);
  const restore = useRef<number | null>(null);

  function remember() {
    const entry = { ...current.current, y: window.scrollY };
    saved.current.set(entry.tab, entry);
    const id = active.current;
    if (id !== undefined) visits.current.set(id, entry);
  }

  function show(next: Screen) {
    restore.current = next.y;
    current.current = next;
    display(next);
  }

  function visit(next: Screen, replace = false) {
    if (mobile()) {
      if (active.current === undefined) {
        active.current = ++serial.current;
        history.replaceState({ openWave: active.current }, "");
      }
      remember();
      if (!replace) {
        const from = active.current;
        active.current = ++serial.current;
        history.pushState({ openWave: active.current, from }, "");
      }
      if (visits.current.size > 50)
        visits.current.delete(visits.current.keys().next().value!);
    }
    show(next);
  }

  useEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";
    function pop(e: PopStateEvent) {
      const entry = visits.current.get(e.state?.openWave);
      if (!entry) return;
      remember();
      active.current = e.state.openWave;
      show(entry);
    }
    window.addEventListener("popstate", pop);
    return () => {
      window.removeEventListener("popstate", pop);
      history.scrollRestoration = previous;
    };
  }, []);

  useLayoutEffect(() => {
    const y = restore.current;
    restore.current = null;
    if (y === null) return;
    window.scrollTo(0, y);
    if (window.scrollY >= y - 1) return;
    // Remote results can finish loading after the tab has become visible.
    const resize = new ResizeObserver(() => {
      window.scrollTo(0, y);
      if (window.scrollY >= y - 1) stop();
    });
    function stop() {
      resize.disconnect();
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("keydown", stop);
    }
    resize.observe(document.body);
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("keydown", stop);
    return stop;
  }, [screen]);

  function setRoute(route: Route) {
    const { page } = route;
    const tab = route.collection
      ? screen.tab
      : page === "Home"
        ? "Home"
        : page === "Search" || page === "Discover"
          ? "Search"
          : "Library";
    if (page === screen.route.page && !route.collection) {
      show({ ...screen, route, y: 0 });
      return;
    }
    const parent =
      route.collection ||
      (page !== tab &&
        (screen.route.page === tab || screen.route.page === "Home")) ||
      (page.startsWith("#") &&
        ["Search", "Playlists"].includes(screen.route.page))
        ? { ...screen, y: window.scrollY }
        : page !== tab
          ? root(tab)
          : undefined;
    visit({ tab, route, parent, y: 0 });
  }

  function returnTo(target: Screen) {
    const previous = visits.current.get(history.state?.from);
    if (mobile() && previous?.route === target.route) history.back();
    else visit(target, true);
  }

  function switchTab(tab: Tab) {
    if (tab === screen.tab) {
      if (screen.parent) {
        if (screen.parent.route.page === tab) returnTo(screen.parent);
        else visit(root(tab), true);
        return false;
      } else window.scrollTo(0, 0);
      return tab === "Search";
    }
    const target = saved.current.get(tab) ?? root(tab);
    visit(target);
    return target.route.page === "Search" && !target.route.q && target.y === 0;
  }
  return {
    route: screen.route,
    tab: screen.tab,
    setRoute,
    switchTab,
    back: screen.parent ? () => returnTo(screen.parent!) : undefined,
  };
}
