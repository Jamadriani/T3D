import { TriangleAlertIcon } from "lucide-react";
import { useEffect, useRef } from "react";

import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { runningVersion, type Model, type Version } from "./library";
import { count } from "./parts";
import { versionKey } from "./store";

export function versionTitle(version: Version): string {
  switch (version.kind) {
    case "new":
      return "First version";
    case "example":
      return "Example";
    case "fork":
      return version.prompt || "Forked version";
    case "recolor":
      return version.prompt || "Recolored";
    case "slim":
      return `Slimmed to ${count(version.stats?.triangles ?? 0)} triangles`;
    case "change":
      return version.prompt;
  }
}

/** Every version as a picture. In a comparison, a click picks the other side instead. */
export function VersionStrip(props: {
  readonly model: Model;
  readonly pictures: Readonly<Record<string, string>>;
  readonly comparing: boolean;
  readonly compared: number | null;
  readonly onShow: (number: number) => void;
}) {
  const { model, compared } = props;
  const listRef = useRef<HTMLOListElement>(null);
  const target = runningVersion(model)?.number ?? model.current;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- scrolls a new version into sight
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-version="${target}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [target]);
  return (
    <ol ref={listRef} aria-label="Versions" className="flex gap-2 overflow-x-auto px-3 pt-3 pb-1">
      {model.versions.map((version) => {
        const { number, status } = version;
        const current = number === model.current;
        const picture = props.pictures[versionKey(model.id, number)];
        const state =
          status === "failed" ? "Did not finish" : status === "stopped" ? "Stopped" : null;
        return (
          <li key={number} data-version={number} className="shrink-0">
            <SharedTooltipTrigger
              render={
                <button
                  type="button"
                  aria-label={`Version ${number}: ${versionTitle(version)}`}
                  aria-current={current || undefined}
                  aria-pressed={props.comparing && !current ? number === compared : undefined}
                  disabled={status !== "ready"}
                  onClick={() => props.onShow(number)}
                  className={cn(
                    "group flex cursor-pointer flex-col items-center gap-1 outline-none",
                    "disabled:cursor-default",
                  )}
                />
              }
              label={
                <span className="block max-w-56">
                  {versionTitle(version)}
                  {state ? <span className="block text-muted-foreground">{state}</span> : null}
                </span>
              }
            >
              <span
                className={cn(
                  "flex size-12 items-center justify-center rounded-md border bg-muted/40 transition-colors group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-inset",
                  current
                    ? "border-primary"
                    : number === compared
                      ? "border-foreground/50"
                      : "border-border group-enabled:group-hover:border-foreground/30",
                )}
              >
                {status === "running" ? (
                  <Spinner size="sm" tone="muted" />
                ) : state ? (
                  <TriangleAlertIcon className="size-3.5 text-muted-foreground" />
                ) : picture ? (
                  <img src={picture} alt="" className="size-full object-contain" />
                ) : null}
              </span>
              <span
                className={cn(
                  "font-mono text-2xs tabular-nums",
                  current ? "text-foreground" : "text-muted-foreground",
                )}
              >
                v{number}
              </span>
            </SharedTooltipTrigger>
          </li>
        );
      })}
    </ol>
  );
}
