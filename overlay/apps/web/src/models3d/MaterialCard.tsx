import { XIcon } from "lucide-react";
import { useState, type CSSProperties } from "react";

import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import type { MaterialEdit, ModelAsset } from "./engine";
import { partLabel } from "./library";
import { IconButton } from "./parts";

const SWATCHES = [
  "#dc2626",
  "#ea580c",
  "#eab308",
  "#16a34a",
  "#2563eb",
  "#7c3aed",
  "#f5f5f4",
  "#27272a",
] as const;

function SliderRow(props: {
  readonly label: string;
  readonly value: number;
  readonly onChange: (next: number) => void;
}) {
  const pct = Math.round(props.value * 100);
  return (
    <label className="flex items-center gap-3">
      <span className="w-16 text-xs text-muted-foreground">{props.label}</span>
      <input
        type="range"
        className="settings-slider min-w-0 flex-1"
        min={0}
        max={100}
        value={pct}
        style={
          {
            "--settings-slider-progress": `${pct}%`,
            "--settings-slider-fill-offset": `${0.5 - props.value}rem`,
          } as CSSProperties
        }
        onChange={(event) => props.onChange(Number(event.target.value) / 100)}
      />
      <span className="w-9 text-end font-mono text-xs tabular-nums">{pct}%</span>
    </label>
  );
}

export function MaterialCard(props: {
  readonly edit: MaterialEdit;
  readonly result: ModelAsset | null;
  readonly working: boolean;
  readonly error: string | null;
  readonly onChange: (edit: MaterialEdit) => void;
  readonly onClose: () => void;
  readonly onSave: () => Promise<void>;
}) {
  const { edit, result } = props;
  const [saving, setSaving] = useState(false);
  const targetLabel =
    edit.parts.length === 0
      ? "Whole model"
      : edit.parts.length === 1
        ? partLabel(edit.parts[0] ?? "")
        : `${edit.parts.length} parts`;
  return (
    <section
      aria-label="Live material edit"
      className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 text-sm text-card-foreground"
    >
      <div className="flex h-6 items-center gap-2">
        <h3 className="min-w-0 flex-1 truncate font-medium">Recolor · {targetLabel}</h3>
        <IconButton label="Close" onClick={props.onClose}>
          <XIcon />
        </IconButton>
      </div>
      <div className="flex items-center gap-2">
        <span className="w-16 text-xs text-muted-foreground">Color</span>
        <input
          type="color"
          aria-label="Base color"
          value={edit.color}
          onChange={(event) => props.onChange({ ...edit, color: event.target.value })}
          className="size-6 shrink-0 cursor-pointer rounded border border-border bg-transparent p-0"
        />
        <div className="flex flex-wrap items-center gap-1">
          {SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={`Color ${hex}`}
              onClick={() => props.onChange({ ...edit, color: hex })}
              className={cn(
                "size-4 cursor-pointer rounded-full border border-border transition-transform hover:scale-110",
                edit.color.toLowerCase() === hex &&
                  "ring-2 ring-ring ring-offset-1 ring-offset-card",
              )}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </div>
      <SliderRow
        label="Roughness"
        value={edit.roughness}
        onChange={(roughness) => props.onChange({ ...edit, roughness })}
      />
      <SliderRow
        label="Metallic"
        value={edit.metalness}
        onChange={(metalness) => props.onChange({ ...edit, metalness })}
      />
      <div className="mt-1 flex items-center gap-2">
        <p
          role="status"
          className={cn(
            "min-w-0 flex-1 text-xs",
            props.error ? "text-destructive-foreground" : "text-muted-foreground",
          )}
        >
          {props.error ?? "Instant preview on the turntable"}
        </p>
        <Button
          size="sm"
          disabled={!result || props.working || saving}
          onClick={() => {
            setSaving(true);
            void props.onSave().finally(() => setSaving(false));
          }}
        >
          {saving ? <Spinner /> : null}
          Save as version
        </Button>
      </div>
    </section>
  );
}
