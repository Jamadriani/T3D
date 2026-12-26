import { XIcon } from "lucide-react";
import { useState, type CSSProperties } from "react";

import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { cn } from "~/lib/utils";
import type { ModelAsset } from "./engine";
import { heavyParts, partLabel, type Slimming } from "./library";
import { count, IconButton } from "./parts";

const TEXTURES = [2048, 1024, 512, 256, 128];
const LEAST = 0.02;

export function SlimCard(props: {
  readonly source: ModelAsset;
  readonly result: ModelAsset | null;
  readonly working: boolean;
  readonly error: string | null;
  readonly slimming: Slimming;
  readonly onChange: (slimming: Slimming) => void;
  readonly onClose: () => void;
  readonly onSave: () => Promise<void>;
}) {
  const { source, result, slimming } = props;
  const [saving, setSaving] = useState(false);
  const filled = (slimming.share - LEAST) / (1 - LEAST);
  const textures = TEXTURES.filter((size) => size <= source.stats.texture);
  const heavy = result ? heavyParts(result.stats)[0] : undefined;
  return (
    <section
      aria-label="Slim down"
      className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 text-sm text-card-foreground"
    >
      <div className="flex h-6 items-center">
        <h3 className="flex-1 font-medium">Slim down</h3>
        <IconButton label="Close" onClick={props.onClose}>
          <XIcon />
        </IconButton>
      </div>
      <label className="flex items-center gap-3">
        <span className="w-16 text-xs text-muted-foreground">Triangles</span>
        <input
          type="range"
          className="settings-slider min-w-0 flex-1"
          min={LEAST * 100}
          max={100}
          value={Math.round(slimming.share * 100)}
          style={
            {
              "--settings-slider-progress": `${filled * 100}%`,
              "--settings-slider-fill-offset": `${0.5 - filled}rem`,
            } as CSSProperties
          }
          onChange={(event) =>
            props.onChange({ ...slimming, share: Number(event.target.value) / 100 })
          }
        />
        <span className="w-9 text-end font-mono text-xs tabular-nums">
          {Math.round(slimming.share * 100)}%
        </span>
      </label>
      {textures.length > 1 ? (
        <div className="flex items-center gap-3">
          <span className="w-16 text-xs text-muted-foreground">Textures</span>
          <ToggleGroup
            aria-label="Texture size in pixels"
            value={[String(slimming.texture)]}
            onValueChange={([value]) => {
              if (value) props.onChange({ ...slimming, texture: Number(value) });
            }}
          >
            {textures.map((size) => (
              <ToggleGroupItem key={size} value={String(size)}>
                {size}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ) : null}
      <div className="mt-1 flex items-center gap-2">
        <p
          role="status"
          className={cn(
            "min-w-0 flex-1 text-xs tabular-nums",
            props.error
              ? "text-destructive-foreground"
              : heavy
                ? "text-warning-foreground"
                : "text-muted-foreground",
          )}
        >
          {props.error ??
            (!result
              ? "Working"
              : heavy
                ? `${partLabel(heavy.name)} still has ${count(heavy.triangles)} triangles, too many for Roblox`
                : `${count(source.stats.triangles)} to ${count(result.stats.triangles)} triangles`)}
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
