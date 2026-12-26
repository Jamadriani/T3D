import { useGT } from "gt-react";
import { useEffect, useEffectEvent, useRef, useState, type PointerEvent } from "react";

import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";
import {
  loadEngine,
  type Anchors,
  type CollisionPreview,
  type Light,
  type ModelAsset,
  type ModelViewer,
  type Shading,
} from "./engine";
import { partLabel } from "./library";
import { footprintText, lengthText, useUnit } from "./parts";

const NEAREST = 0.05;
const between = (value: number) => Math.min(1 - NEAREST, Math.max(NEAREST, value));

/** The turntable: one model, or two behind a divider. */
export function Stage(props: {
  readonly main: ModelAsset | null;
  readonly beside: ModelAsset | null;
  readonly labels: readonly [string, string] | null;
  /** How far a build is, from 0 to 1. Null outside a build. */
  readonly progress: number | null;
  readonly picked: ReadonlyArray<string>;
  readonly shading: Shading;
  readonly light: Light;
  readonly avatar?: boolean;
  readonly studGrid?: boolean;
  readonly collision?: CollisionPreview;
  /** Raise it to see the model from the front again. */
  readonly resets: number;
  readonly onPick: (part: string | null) => void;
  readonly onViewerReady?: (viewer: ModelViewer | null) => void;
}) {
  const {
    main,
    beside,
    progress,
    picked,
    shading,
    light,
    avatar = false,
    studGrid = false,
    collision = "off",
    resets,
  } = props;
  const gt = useGT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const heightRef = useRef<HTMLButtonElement>(null);
  const baseRef = useRef<HTMLButtonElement>(null);
  const hoverRef = useRef<HTMLSpanElement>(null);
  const [viewer, setViewer] = useState<ModelViewer | null>(null);
  const [error, setError] = useState<"draw" | "load" | null>(null);
  const [split, setSplit] = useState(0.5);
  const [hovered, setHovered] = useState<string | null>(null);
  const [unit, setUnit] = useUnit();

  const pick = useEffectEvent((part: string | null) => props.onPick(part));
  const reportViewer = useEffectEvent((next: ModelViewer | null) => props.onViewerReady?.(next));
  // Moved by hand: the labels follow every frame of a drag, which React should not render.
  const follow = useEffectEvent((anchors: Anchors | null) => {
    for (const [label, point] of [
      [heightRef.current, anchors?.height],
      [baseRef.current, anchors?.base],
    ] as const) {
      if (!label) continue;
      label.style.visibility = point ? "visible" : "hidden";
      if (!point) continue;
      const width = label.offsetWidth;
      const edge = (label.parentElement?.clientWidth ?? 0) - 4;
      let x = point.x - width / 2;
      if (label === heightRef.current) {
        // Keep a gap on either side of the ruler, even when switching to longer units.
        x = point.x + 4 + width <= edge ? point.x + 4 : point.x - 4 - width;
      }
      x = Math.max(4, Math.min(x, edge - width));
      label.style.translate = `${Math.round(x)}px ${Math.round(point.y)}px`;
    }
  });

  /* oxlint-disable t3code/no-unreasoned-state-sync -- the WebGL viewer lives outside React and is told about each change */
  useEffect(() => {
    let stale = false;
    let created: ModelViewer | null = null;
    let lastFrame: Anchors | null = null;
    const labels = [heightRef.current, baseRef.current].filter((label) => label !== null);
    const stopFollowing = observeResize(labels, () => follow(lastFrame));
    loadEngine().then(
      (engine) => {
        const canvas = canvasRef.current;
        if (stale || !canvas) return;
        try {
          created = engine.createViewer(canvas, {
            pick: (part) => pick(part),
            hover: setHovered,
            frame: (anchors) => {
              lastFrame = anchors;
              follow(anchors);
            },
          });
          created.setColors(themeColors(canvas));
          setViewer(created);
          reportViewer(created);
        } catch {
          setError("draw");
        }
      },
      () => setError("load"),
    );
    return () => {
      stale = true;
      reportViewer(null);
      stopFollowing();
      created?.dispose();
      setViewer(null);
    };
  }, []);
  useEffect(() => {
    if (!viewer) return;
    const update = () => {
      if (canvasRef.current) viewer.setColors(themeColors(canvasRef.current));
    };
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributeFilter: ["class", "style", "data-theme-id"],
    });
    return () => observer.disconnect();
  }, [viewer]);
  useEffect(() => viewer?.setShading(shading), [viewer, shading]);
  useEffect(() => viewer?.setLight(light), [viewer, light]);
  useEffect(() => viewer?.setAvatar(avatar), [viewer, avatar]);
  useEffect(() => viewer?.setStudGrid(studGrid), [viewer, studGrid]);
  useEffect(() => viewer?.setCollision(collision), [viewer, collision]);
  useEffect(() => viewer?.setSplit(split), [viewer, split]);
  useEffect(() => viewer?.setAssets(main, beside), [viewer, main, beside]);
  useEffect(() => viewer?.setPicked(picked), [viewer, picked]);
  useEffect(() => viewer?.setProgress(progress), [viewer, progress]);
  useEffect(() => {
    if (resets > 0) viewer?.resetView();
  }, [viewer, resets]);
  /* oxlint-enable t3code/no-unreasoned-state-sync */

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.parentElement?.getBoundingClientRect();
    if (box) setSplit(between((event.clientX - box.left) / box.width));
  };

  if (error)
    return (
      <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
        {error === "draw"
          ? gt`This window cannot draw 3D. Check that hardware acceleration is on.`
          : gt`The 3D view could not load. Reload T3 Code and try again.`}
      </p>
    );
  const [width, height, depth] = main?.stats.size ?? [0, 0, 0];
  const sizeLabel =
    "group invisible absolute top-0 left-0 cursor-pointer whitespace-nowrap font-mono text-2xs text-muted-foreground tabular-nums outline-none";
  const sizeText =
    "block rounded-sm px-2 py-1 group-hover:bg-accent group-hover:text-foreground group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-inset";
  const sizeButton = {
    type: "button",
    className: sizeLabel,
    title: unit === "metric" ? gt`Show Roblox studs` : gt`Show metres and centimetres`,
    onClick: () => setUnit(unit === "metric" ? "studs" : "metric"),
  } as const;
  const sideLabel =
    "pointer-events-none absolute top-3 max-w-[45%] truncate rounded-sm border border-border bg-popover px-2 py-0.5 text-xs text-popover-foreground";
  return (
    <div
      className="absolute inset-0 overflow-hidden select-none"
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        if (hoverRef.current)
          hoverRef.current.style.translate = `${event.clientX - box.left + 14}px ${event.clientY - box.top + 14}px`;
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={gt`3D view. Drag to turn the model, scroll to zoom, right-drag to move it, click a part to pick it.`}
        data-models3d-ready={viewer !== null && main !== null}
        className={cn(
          "block h-[calc(100%-3.25rem)] w-full touch-none outline-none active:cursor-grabbing",
          hovered ? "cursor-pointer" : "cursor-grab",
        )}
      />
      <button ref={heightRef} {...sizeButton}>
        <span className={cn(sizeText, "-translate-y-1/2 px-1")}>
          {main ? lengthText(height, unit) : ""}
        </span>
      </button>
      <button ref={baseRef} {...sizeButton}>
        <span className={sizeText}>{main ? footprintText(width, depth, unit) : ""}</span>
      </button>
      <span
        ref={hoverRef}
        hidden={!hovered}
        className="pointer-events-none absolute top-0 left-0 rounded-sm border border-border bg-popover px-2 py-0.5 text-xs whitespace-nowrap text-popover-foreground"
      >
        {hovered ? partLabel(hovered) : null}
      </span>
      {beside && props.labels ? (
        <>
          <span className={cn(sideLabel, "left-3")}>{props.labels[0]}</span>
          <span className={cn(sideLabel, "right-3")}>{props.labels[1]}</span>
          <div
            role="slider"
            aria-label={gt`Divider between the two versions`}
            aria-valuenow={Math.round(split * 100)}
            aria-valuemin={NEAREST * 100}
            aria-valuemax={100 - NEAREST * 100}
            tabIndex={0}
            className="group absolute inset-y-0 w-4 -translate-x-1/2 cursor-col-resize touch-none outline-none"
            style={{ left: `${split * 100}%` }}
            onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
            onPointerMove={drag}
            onKeyDown={(event) => {
              const step = { ArrowLeft: -0.05, ArrowRight: 0.05 }[event.key];
              if (step === undefined) return;
              event.preventDefault();
              setSplit((current) => between(current + step));
            }}
          >
            <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-foreground/40" />
            <span className="absolute top-1/2 left-1/2 h-8 w-2 -translate-1/2 rounded-sm border border-border bg-popover shadow-sm transition-colors group-hover:bg-accent group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-inset" />
          </div>
        </>
      ) : null}
    </div>
  );
}

/** three.js reads plain colours only, while themes use oklch and color-mix. */
export function themeColors(element: HTMLElement) {
  const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const style = getComputedStyle(element);
  const plain = (color: string, fallback: string) => {
    if (!context) return fallback;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = fallback;
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
    return `rgb(${r}, ${g}, ${b})`;
  };
  return {
    ink: plain(style.color, "#808080"),
    accent: plain(style.getPropertyValue("--primary").trim(), "#3b82f6"),
    paper: plain(style.getPropertyValue("--background").trim(), "#ffffff"),
  };
}
