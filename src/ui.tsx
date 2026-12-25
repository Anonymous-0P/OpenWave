import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type ComponentProps,
  type TouchEvent,
} from "react";
import { Disc3, Heart, X } from "lucide-react";
import { toggle, usePlayer } from "./player";
import type { Track } from "./providers";

export const time = (n: number) =>
  Number.isFinite(n)
    ? Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0")
    : "–:––";
export function GlassSurface({
  variant = "regular",
  className = "",
  ...rest
}: ComponentProps<"div"> & {
  variant?: "thin" | "regular" | "thick" | "floating";
}) {
  return <div className={"glass " + variant + " " + className} {...rest} />;
}
export function Tooltip({
  label,
  children,
  ...props
}: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      className="icon"
      title={label}
      aria-label={label}
      {...props}
    >
      {children}
    </button>
  );
}
export function SegmentedControl({
  label,
  options,
  value,
  change,
  icons,
}: {
  label: string;
  options: string[];
  value: string;
  change: (v: string) => void;
  icons?: ReactNode[];
}) {
  return (
    <div role="group" aria-label={label} className="segments">
      {options.map((k, i) => (
        <button
          type="button"
          key={k}
          title={k}
          aria-label={k}
          aria-pressed={value === k}
          onClick={() => change(k)}
        >
          {icons?.[i] ?? k}
        </button>
      ))}
    </div>
  );
}
type Cover = { art?: string; mirrors?: string[]; portrait?: string };
export function Art({
  t,
  eager = false,
  upgrade,
}: {
  t?: Cover;
  eager?: boolean;
  upgrade?: string;
}) {
  const [loaded, set] = useState<string>();
  const [prior, keep] = useState<string>();
  const src = t?.art || t?.portrait;
  return (
    <span className="art">
      <Disc3 aria-hidden />
      {src && (loaded !== src ? loaded : prior) && (
        <img
          alt=""
          src={loaded !== src ? loaded : prior}
          onError={(e) => (e.currentTarget.hidden = true)}
        />
      )}
      {src && (
        <img
          key={src}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          src={src}
          onLoad={(e) => {
            e.currentTarget.classList.add("loaded");
            if (loaded !== src) {
              keep(loaded);
              set(src);
            }
          }}
          onAnimationEnd={() => keep(undefined)}
          onError={(e) => {
            const img = e.currentTarget;
            const i = Number(img.dataset.attempt || 0);
            const next = t?.mirrors?.[i];
            if (next) {
              img.dataset.attempt = String(i + 1);
              img.src = next;
            } else if (
              t?.portrait &&
              img.src !== t.portrait &&
              !img.dataset.portrait
            ) {
              img.dataset.portrait = "true";
              img.src = t.portrait;
            } else {
              img.hidden = true;
              set(undefined);
              keep(undefined);
            }
          }}
        />
      )}
      {upgrade && (
        <img
          key={upgrade}
          alt=""
          src={upgrade}
          decoding="async"
          className="upgrade"
          onLoad={(e) => e.currentTarget.classList.add("loaded")}
          onError={(e) => (e.currentTarget.hidden = true)}
        />
      )}
    </span>
  );
}
export function Like({ track }: { track: Track }) {
  const liked = usePlayer((s) => s.lists.Liked.some((t) => t.id === track.id));
  return (
    <Tooltip
      label="Like"
      title={liked ? "Unlike" : "Like"}
      aria-pressed={liked}
      className={"icon like" + (liked ? " active" : "")}
      onClick={() => toggle("Liked", track)}
    >
      <Heart fill={liked ? "currentColor" : "none"} />
    </Tooltip>
  );
}
export function useDismiss(close: () => void) {
  const start = useRef(0);
  return {
    onTouchStart: (e: TouchEvent) => {
      start.current = e.touches[0].clientY;
    },
    onTouchEnd: (e: TouchEvent) => {
      if (e.changedTouches[0].clientY - start.current > 70) close();
    },
  };
}
type DialogProps = {
  label: string;
  close: () => void;
  children: ReactNode;
  className?: string;
};
export function Modal({ label, close, children, className = "" }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current!;
    d.showModal();
    d.querySelector<HTMLElement>("[data-focus]")?.focus();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={"glass thick modal " + className}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        )
          close();
      }}
    >
      {children}
    </dialog>
  );
}
export function BottomSheet({
  children,
  heading,
  ...props
}: DialogProps & { heading?: ReactNode }) {
  const swipe = useDismiss(props.close);
  return (
    <Modal {...props} className={"sheet " + (props.className || "")}>
      <div {...swipe}>
        <div className="grab" />
        <div className="modal-head">
          {heading || <h2>{props.label}</h2>}
          <Tooltip label="Close" onClick={props.close}>
            <X />
          </Tooltip>
        </div>
      </div>
      {children}
    </Modal>
  );
}
