"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { type KeyboardEvent, type ReactNode, type TouchEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { HeroScene } from "./scene";

/** Long enough to read a slide twice. */
const slideTime = 10_000;
const stills = ["/hero/dust.webp", "/hero/star.webp", "/hero/galaxy.webp"] as const;

const reducedMotion = "(prefers-reduced-motion: reduce)";
function watchMotion(changed: () => void) {
  const query = window.matchMedia(reducedMotion);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}
type Connection = { saveData?: boolean };
const wantsStill = () =>
  window.matchMedia(reducedMotion).matches ||
  Boolean((navigator as Navigator & { connection?: Connection }).connection?.saveData);

type Props = { label: string; slides: ReactNode[]; children?: ReactNode };

/**
 * Slides of real HTML over one moving scene. The text and a still image are in
 * the page itself. The scene is fetched after the page has loaded, and if it
 * cannot run, nothing is missing: the still image and the slides stay.
 */
export function HeroSlides({ label, slides, children }: Props) {
  const count = slides.length;
  const [now, setNow] = useState(0);
  /** Slides change by themselves until someone uses them. */
  const [auto, setAuto] = useState(true);
  /** The pause button stops everything that moves. */
  const [moving, setMoving] = useState(true);
  const [held, setHeld] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const still = useSyncExternalStore(watchMotion, wantsStill, () => true);

  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<HeroScene | null>(null);
  const latest = useRef({ now, moving });
  const touch = useRef<{ x: number; y: number } | null>(null);
  const plays = auto && moving && !held && !still && count > 1;

  useEffect(() => {
    latest.current = { now, moving };
    scene.current?.show(now, moving);
  }, [now, moving]);

  useEffect(() => {
    if (!plays) return;
    const timer = setInterval(() => {
      if (!document.hidden) setNow((slide) => (slide + 1) % count);
    }, slideTime);
    return () => clearInterval(timer);
  }, [plays, count, now]);

  useEffect(() => {
    const [box, surface] = [frame.current, canvas.current];
    if (still || !box || !surface) return;
    let isOver = false;
    let isSeen = false;
    let made: HeroScene | null = null;
    let waiting = 0;

    const end = () => {
      made?.dispose();
      made = null;
      scene.current = null;
      setDrawn(false);
    };
    const start = async () => {
      try {
        const { createScene } = await import("./scene");
        if (isOver) return;
        made = createScene(surface, {
          slide: latest.current.now,
          small: window.matchMedia("(max-width: 47.99rem)").matches,
          onLost: end,
        });
        scene.current = made;
        made.show(latest.current.now, latest.current.moving);
        if (isSeen) made.run();
        setDrawn(true);
      } catch {
        // No WebGL, or the code did not arrive. The still image is there.
        end();
      }
    };
    // After everything else, so that it never delays the page.
    const later = () => {
      waiting = window.setTimeout(() => {
        if ("requestIdleCallback" in window) requestIdleCallback(() => void start(), { timeout: 2000 });
        else void start();
      }, 300);
    };
    if (document.readyState === "complete") later();
    else window.addEventListener("load", later, { once: true });

    const seen = new IntersectionObserver(([entry]) => {
      isSeen = entry?.isIntersecting ?? false;
      if (isSeen) made?.run();
      else made?.pause();
    });
    seen.observe(box);
    const sized = new ResizeObserver(() => made?.resize());
    sized.observe(box);
    return () => {
      isOver = true;
      clearTimeout(waiting);
      window.removeEventListener("load", later);
      seen.disconnect();
      sized.disconnect();
      end();
    };
  }, [still]);

  function go(to: number) {
    setAuto(false);
    setNow((to + count) % count);
  }
  function onKeyDown(event: KeyboardEvent) {
    if (count < 2 || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowLeft") go(now - 1);
    if (event.key === "ArrowRight") go(now + 1);
  }
  function onTouchEnd(event: TouchEvent) {
    const [start, finish] = [touch.current, event.changedTouches[0]];
    touch.current = null;
    if (!start || !finish || count < 2) return;
    const [x, y] = [finish.clientX - start.x, finish.clientY - start.y];
    // Clearly sideways. Otherwise the reader is only scrolling.
    if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) go(now + (x < 0 ? 1 : -1));
  }

  const control =
    "inline-flex size-11 cursor-pointer items-center justify-center rounded-full border border-control bg-black/60 hover:bg-white hover:text-black";
  return (
    <div
      ref={frame}
      role="group"
      aria-roledescription="carousel"
      aria-label={label}
      data-scene={drawn ? "moving" : "still"}
      className="relative isolate grid min-h-[min(44rem,calc(100svh-5.5rem))] overflow-hidden"
      onKeyDown={onKeyDown}
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse") return;
        const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
        scene.current?.point(((event.clientX - left) / width) * 2 - 1, ((event.clientY - top) / height) * 2 - 1);
      }}
      onPointerEnter={(event) => event.pointerType === "mouse" && setHeld(true)}
      onPointerLeave={(event) => event.pointerType === "mouse" && setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false);
      }}
      onTouchStart={(event) => {
        const first = event.touches[0];
        touch.current = first ? { x: first.clientX, y: first.clientY } : null;
      }}
      onTouchEnd={onTouchEnd}
    >
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        {/* The first one is in the page. The others are fetched when they are needed. */}
        {stills.map((source, index) =>
          index === 0 || (still && index === now) || (!drawn && index === now) ? (
            // eslint-disable-next-line @next/next/no-img-element -- a small file of our own, always this size
            <img
              key={source}
              src={source}
              alt=""
              width={1600}
              height={900}
              fetchPriority={index === 0 ? "high" : "auto"}
              className={`absolute inset-0 size-full object-cover ${index === now ? "" : "opacity-0"}`}
            />
          ) : null,
        )}
        <canvas
          ref={canvas}
          className={`absolute inset-0 size-full transition-opacity duration-1000 ${drawn ? "opacity-100" : "opacity-0"}`}
        />
        {/* Keeps the text readable, whatever is behind it. */}
        <div className="hero-shade absolute inset-0" />
      </div>

      <div className="col-start-1 row-start-1 grid" aria-live={plays ? "off" : "polite"}>
        {slides.map((slide, index) => (
          <div
            key={index}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${count}`}
            data-slide={index === now ? "shown" : "waiting"}
            // All lie on top of each other, so the height never changes.
            className={`col-start-1 row-start-1 flex items-center justify-center px-gutter pt-16 pb-32 transition-[opacity,visibility] duration-1000 motion-reduce:transition-none md:px-28 ${
              index === now ? "visible opacity-100" : "invisible opacity-0"
            }`}
          >
            {slide}
          </div>
        ))}
      </div>

      {children}

      {count > 1 ? (
        <div className="absolute inset-x-0 bottom-8 flex items-center justify-center gap-2">
          <button type="button" aria-label="Previous slide" className={control} onClick={() => go(now - 1)}>
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>
          {slides.map((_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Slide ${index + 1}`}
              aria-current={index === now ? "true" : undefined}
              className="group inline-flex size-9 cursor-pointer items-center justify-center"
              onClick={() => go(index)}
            >
              <span
                className={`h-2.5 rounded-full border border-white transition-[width] motion-reduce:transition-none ${
                  index === now ? "w-6 bg-white" : "w-2.5 bg-black/60 group-hover:bg-white"
                }`}
              />
            </button>
          ))}
          <button type="button" aria-label="Next slide" className={control} onClick={() => go(now + 1)}>
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
          {still ? null : (
            <button
              type="button"
              aria-label={moving ? "Pause the movement" : "Start the movement"}
              className={control}
              onClick={() => {
                setMoving(!moving);
                setAuto(!moving);
              }}
            >
              {moving ? (
                <Pause aria-hidden="true" className="size-4" />
              ) : (
                <Play aria-hidden="true" className="size-4" />
              )}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
