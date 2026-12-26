// Small pieces several views share.
import * as Schema from "effect/Schema";
import { TriangleAlertIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { METRES_PER_STUD } from "./library";

export const count = (value: number) => Math.round(value).toLocaleString("en-US");

const Unit = Schema.Literals(["metric", "studs"]);
export type Unit = typeof Unit.Type;
export const useUnit = () => useLocalStorage("t3code:models3d:unit", "metric", Unit);

/** 0.192 m reads as 19 cm or 0.69 studs. */
export function lengthText(metres: number, unit: Unit): string {
  if (unit === "studs") {
    const studs = metres / METRES_PER_STUD;
    const value = Number(studs.toFixed(studs >= 100 ? 0 : studs >= 10 ? 1 : 2));
    return `${value} ${value === 1 ? "stud" : "studs"}`;
  }
  if (metres >= 1) return `${Number(metres.toFixed(metres >= 10 ? 0 : 2))} m`;
  if (metres >= 0.01) return `${Number((metres * 100).toFixed(metres >= 0.1 ? 0 : 1))} cm`;
  return `${Number((metres * 1000).toFixed(1))} mm`;
}

/** "9.2 × 16 cm", or "80 cm × 1.2 m" when the units differ. */
export function footprintText(width: number, depth: number, unit: Unit): string {
  const [first, second] = [lengthText(width, unit), lengthText(depth, unit)];
  if (unit === "studs") return `${first.split(" ")[0]} × ${second.split(" ")[0]} studs`;
  const ending = second.slice(second.indexOf(" "));
  return `${first.endsWith(ending) ? first.slice(0, -ending.length) : first} × ${second}`;
}

export function IconButton(props: {
  readonly label: string;
  readonly onClick: () => void;
  readonly pressed?: boolean;
  readonly disabled?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <SharedTooltipTrigger
      render={
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={props.label}
          aria-pressed={props.pressed}
          data-pressed={props.pressed ? "" : undefined}
          disabled={props.disabled}
          onClick={props.onClick}
        />
      }
      label={props.label}
    >
      {props.children}
    </SharedTooltipTrigger>
  );
}

export function Notice(props: {
  readonly children: ReactNode;
  readonly actions?: ReactNode;
  readonly onClose?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-border bg-card p-3 text-sm text-card-foreground"
    >
      <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
      <div className="min-w-0 flex-1">
        <p className="wrap-anywhere">{props.children}</p>
        {props.actions ? (
          <div className="-ms-2 mt-2 flex flex-wrap gap-1">{props.actions}</div>
        ) : null}
      </div>
      {props.onClose ? (
        <IconButton label="Dismiss" onClick={props.onClose}>
          <XIcon />
        </IconButton>
      ) : null}
    </div>
  );
}
