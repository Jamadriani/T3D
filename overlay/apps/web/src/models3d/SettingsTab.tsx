import { RotateCcwIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import type { CollisionPreview, Light } from "./engine";
import { useUnit, type Unit } from "./parts";
import { DEFAULT_PANEL_SETTINGS, usePanelSettings } from "./settings";

function SettingRow(props: {
  readonly label: string;
  readonly description: string;
  readonly control: ReactNode;
}) {
  return (
    <li className="flex items-center justify-between gap-3 border-t border-border/60 px-3 py-2.5 first:border-t-0">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{props.label}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{props.description}</p>
      </div>
      <div className="shrink-0">{props.control}</div>
    </li>
  );
}

function SettingSection(props: {
  readonly title: string;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-label={props.title}
      className="overflow-hidden rounded-xl border border-border bg-card text-card-foreground"
    >
      <div className="flex items-center justify-between gap-2 bg-muted/30 px-3 py-2">
        <h3 className="text-xs font-medium">{props.title}</h3>
        {props.action}
      </div>
      <ul>{props.children}</ul>
    </section>
  );
}

export function SettingsTab() {
  const { settings, update, patch, reset } = usePanelSettings();
  const anySystemWide =
    settings.systemWide3dSkills || settings.systemWideBuildScript || settings.autoSaveToLibrary;
  const [unit, setUnit] = useUnit();
  const isDefault =
    unit === "metric" &&
    (Object.keys(DEFAULT_PANEL_SETTINGS) as Array<keyof typeof DEFAULT_PANEL_SETTINGS>).every(
      (key) => settings[key] === DEFAULT_PANEL_SETTINGS[key],
    );
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">3D Models settings</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Customize automatic skill matching, turntable defaults, and Roblox safety checks.
          </p>
        </div>
        <Button
          variant="outline"
          size="xs"
          disabled={isDefault}
          onClick={() => {
            reset();
            setUnit("metric");
          }}
        >
          <RotateCcwIcon />
          Reset defaults
        </Button>
      </div>

      <div className="mt-3 flex flex-col gap-3">
        <SettingSection
          title="System-wide 3D Studio"
          action={
            <Button
              variant="ghost"
              size="xs"
              onClick={() =>
                patch({
                  systemWide3dSkills: !anySystemWide,
                  systemWideBuildScript: !anySystemWide,
                  autoSaveToLibrary: !anySystemWide,
                })
              }
            >
              {anySystemWide ? "Turn all off" : "Turn all on"}
            </Button>
          }
        >
          <SettingRow
            label="Use 3D Studio skills in other chats"
            description="Share your enabled 3D Studio skills with agents in chats outside 3D Studio when a prompt involves a 3D model. Turn off to keep 3D skills inside 3D Studio only."
            control={
              <Switch
                size="sm"
                checked={settings.systemWide3dSkills}
                aria-label="Use 3D Studio skills in other chats"
                onCheckedChange={(checked) => update("systemWide3dSkills", checked)}
              />
            }
          />
          <SettingRow
            label="Use 3D Studio build script in other chats"
            description="Share the headless Blender build script (tools/build.py) in other chats so agents can validate, bake, preview, and export models automatically. 3D Studio MCP presets stay inside 3D Studio only."
            control={
              <Switch
                size="sm"
                checked={settings.systemWideBuildScript}
                aria-label="Use 3D Studio build script in other chats"
                onCheckedChange={(checked) => update("systemWideBuildScript", checked)}
              />
            }
          />
          <SettingRow
            label="Auto-save all 3D models to library"
            description="Ask agents in any project or thread to save a copy of every 3D model they create into your 3D Models library so it appears here automatically."
            control={
              <Switch
                size="sm"
                checked={settings.autoSaveToLibrary}
                aria-label="Auto-save all 3D models to library"
                onCheckedChange={(checked) => update("autoSaveToLibrary", checked)}
              />
            }
          />
        </SettingSection>

        <SettingSection title="Workflow & prompts">
          <SettingRow
            label="Build purely in code (Three.js)"
            description="Generate models via pure Three.js code (model.mjs) with zero Blender dependency, sub-second builds, and universal GLB export. Also activates automatically whenever you write 'in code' in a prompt."
            control={
              <Switch
                size="sm"
                checked={settings.codeOnlyMode}
                aria-label="Build purely in code"
                onCheckedChange={(checked) => update("codeOnlyMode", checked)}
              />
            }
          />
          <SettingRow
            label="Interview before building"
            description="Have the agent ask 2 to 4 quick multiple-choice questions inside 3D Studio about your prompt before writing the model script."
            control={
              <Switch
                size="sm"
                checked={settings.interviewBeforeBuild}
                aria-label="Interview before building"
                onCheckedChange={(checked) => update("interviewBeforeBuild", checked)}
              />
            }
          />
          <SettingRow
            label="Auto-pick skill from style"
            description="Automatically add the matching 3D skill (e.g. Chibi, Voxel, PSX, PBR) when you choose a style in the prompt box."
            control={
              <Switch
                size="sm"
                checked={settings.autoStyleSkills}
                aria-label="Auto-pick skill from style"
                onCheckedChange={(checked) => update("autoStyleSkills", checked)}
              />
            }
          />
          <SettingRow
            label="Quick part action chips"
            description="Show one-click Recolor, Bigger, Smaller, Smooth, and Remove chips when you select a part."
            control={
              <Switch
                size="sm"
                checked={settings.showQuickChips}
                aria-label="Quick part action chips"
                onCheckedChange={(checked) => update("showQuickChips", checked)}
              />
            }
          />
          <SettingRow
            label="Stay in library after sending"
            description="Keep the library grid open after starting a model so you can queue several builds back-to-back."
            control={
              <Switch
                size="sm"
                checked={settings.stayInLibrary}
                aria-label="Stay in library after sending"
                onCheckedChange={(checked) => update("stayInLibrary", checked)}
              />
            }
          />
          <SettingRow
            label="Re-slim changes automatically"
            description="Keep the same triangle/texture slimming when asking for a change on top of a slimmed version."
            control={
              <Switch
                size="sm"
                checked={settings.repeatSlimOnChange}
                aria-label="Re-slim changes automatically"
                onCheckedChange={(checked) => update("repeatSlimOnChange", checked)}
              />
            }
          />
        </SettingSection>

        <SettingSection title="Turntable & overlays">
          <SettingRow
            label="Measurement units"
            description="Show turntable height, footprint, and part dimensions in cm/m or Roblox studs."
            control={
              <ToggleGroup
                aria-label="Measurement units"
                size="xs"
                value={[unit]}
                onValueChange={([value]) => {
                  if (value === "metric" || value === "studs") setUnit(value as Unit);
                }}
              >
                <ToggleGroupItem value="metric">cm / m</ToggleGroupItem>
                <ToggleGroupItem value="studs">Studs</ToggleGroupItem>
              </ToggleGroup>
            }
          />
          <SettingRow
            label="Default lighting"
            description="Starting light preset whenever you open a model."
            control={
              <ToggleGroup
                aria-label="Default lighting"
                size="xs"
                value={[settings.defaultLight]}
                onValueChange={([value]) => {
                  if (value === "studio" || value === "soft" || value === "dramatic")
                    update("defaultLight", value as Light);
                }}
              >
                <ToggleGroupItem value="studio">Studio</ToggleGroupItem>
                <ToggleGroupItem value="soft">Even</ToggleGroupItem>
                <ToggleGroupItem value="dramatic">Dark</ToggleGroupItem>
              </ToggleGroup>
            }
          />
          <SettingRow
            label="Show R15 avatar by default"
            description="Place the 5.5-stud Roblox R15 scale figure beside every model you open."
            control={
              <Switch
                size="sm"
                checked={settings.defaultAvatar}
                aria-label="Show R15 avatar by default"
                onCheckedChange={(checked) => update("defaultAvatar", checked)}
              />
            }
          />
          <SettingRow
            label="Show 1-stud grid by default"
            description="Turn on the 1-stud floor grid automatically when opening a model."
            control={
              <Switch
                size="sm"
                checked={settings.defaultStudGrid}
                aria-label="Show 1-stud grid by default"
                onCheckedChange={(checked) => update("defaultStudGrid", checked)}
              />
            }
          />
          <SettingRow
            label="Default collision preview"
            description="Automatically overlay Box or Hull collision wireframes on opened models."
            control={
              <ToggleGroup
                aria-label="Default collision preview"
                size="xs"
                value={[settings.defaultCollision]}
                onValueChange={([value]) => {
                  if (value === "off" || value === "box" || value === "hull")
                    update("defaultCollision", value as CollisionPreview);
                }}
              >
                <ToggleGroupItem value="off">Off</ToggleGroupItem>
                <ToggleGroupItem value="box">Box</ToggleGroupItem>
                <ToggleGroupItem value="hull">Hull</ToggleGroupItem>
              </ToggleGroup>
            }
          />
          <SettingRow
            label="Selected part dimensions"
            description="Show the W × H × D measurement pill in the corner when you click a part."
            control={
              <Switch
                size="sm"
                checked={settings.showPartDimensions}
                aria-label="Selected part dimensions"
                onCheckedChange={(checked) => update("showPartDimensions", checked)}
              />
            }
          />
        </SettingSection>

        <SettingSection title="Roblox & safety">
          <SettingRow
            label="Roblox 20k triangle warnings"
            description="Flag parts over 20,000 triangles and show the one-click Fix for Roblox button."
            control={
              <Switch
                size="sm"
                checked={settings.robloxWarnings}
                aria-label="Roblox 20k triangle warnings"
                onCheckedChange={(checked) => update("robloxWarnings", checked)}
              />
            }
          />
          <SettingRow
            label="Confirm before Roblox upload"
            description="Ask before sending to Roblox Studio because uploaded assets stay on your account permanently."
            control={
              <Switch
                size="sm"
                checked={settings.confirmRobloxSend}
                aria-label="Confirm before Roblox upload"
                onCheckedChange={(checked) => update("confirmRobloxSend", checked)}
              />
            }
          />
        </SettingSection>
      </div>
    </div>
  );
}
