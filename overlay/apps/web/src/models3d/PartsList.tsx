import { XIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { partLabel, ROBLOX_PART_LIMIT } from "./library";
import type { ModelAsset } from "./engine";
import { count, IconButton } from "./parts";

/** The same choice as clicking the model, for parts that are small or hidden. */
export function PartsList(props: {
  readonly asset: ModelAsset;
  readonly picked: ReadonlyArray<string>;
  readonly onToggle: (part: string) => void;
  readonly onClose: () => void;
}) {
  const parts = props.asset.stats.parts;
  const heavy = parts.some(({ triangles }) => triangles > ROBLOX_PART_LIMIT);
  return (
    <section
      aria-label="Parts"
      className="absolute top-3 left-3 flex max-h-[calc(100%-5rem)] w-52 max-w-[calc(100%-1.5rem)] flex-col rounded-lg border border-border bg-popover text-popover-foreground shadow-sm"
    >
      <div className="flex items-center gap-2 py-1 ps-3 pe-1">
        <h3 className="text-xs font-medium">Parts</h3>
        <span className="flex-1 text-xs text-muted-foreground tabular-nums">{parts.length}</span>
        <IconButton label="Close" onClick={props.onClose}>
          <XIcon />
        </IconButton>
      </div>
      <ul className="min-h-0 overflow-y-auto px-1 pb-1">
        {parts.map(({ name, triangles }) => {
          const picked = props.picked.includes(name);
          return (
            <li key={name}>
              <button
                type="button"
                aria-pressed={picked}
                onClick={() => props.onToggle(name)}
                className={cn(
                  "flex h-7 w-full cursor-pointer items-center gap-2 rounded-sm px-2 text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  picked && "bg-accent",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    picked ? "bg-primary" : "bg-foreground/15",
                  )}
                />
                <span className="min-w-0 flex-1 truncate text-start">{partLabel(name)}</span>
                <span
                  className={cn(
                    "font-mono text-2xs tabular-nums",
                    triangles > ROBLOX_PART_LIMIT
                      ? "text-warning-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {count(triangles)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {heavy ? (
        <p className="border-t border-border px-3 py-2 text-xs text-warning-foreground">
          Roblox takes up to {count(ROBLOX_PART_LIMIT)} triangles per part
        </p>
      ) : null}
    </section>
  );
}
