import type { UploadChatAttachment } from "@t3tools/contracts";
import {
  ArrowLeftIcon,
  BoxIcon,
  CloudSunIcon,
  ColumnsIcon,
  FeatherIcon,
  GitForkIcon,
  Grid2x2Icon,
  Grid3x3Icon,
  ImageIcon,
  ListIcon,
  MessageSquareMoreIcon,
  MoonIcon,
  PaintbrushIcon,
  PlugIcon,
  RotateCcwIcon,
  SettingsIcon,
  ShieldIcon,
  SlidersHorizontalIcon,
  SunMediumIcon,
  UserIcon,
  WrenchIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "~/components/ui/button";
import { Menu, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "~/components/ui/menu";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { cn } from "~/lib/utils";
import { Composer } from "./Composer";
import { DeliveryCard } from "./DeliveryCard";
import {
  loadEngine,
  useAsset,
  useRecolored,
  useSlimmed,
  type CollisionPreview,
  type Light,
  type MaterialEdit,
  type ModelViewer,
  type Shading,
} from "./engine";
import { ExportMenu } from "./ExportMenu";
import {
  findVersion,
  fixForRobloxPrompt,
  heavyParts,
  partLabel,
  runningVersion,
  scriptedVersion,
  stepsOf,
  versionFolder,
  versionPath,
  type Model,
  type Slimming,
  type Version,
} from "./library";
import { MaterialCard } from "./MaterialCard";
import { count, IconButton, lengthText, Notice, useUnit } from "./parts";
import { PartsList } from "./PartsList";
import { AgentPicker } from "./Pickers";
import { RunCard, ThreadButton } from "./RunCard";
import { usePanelSettings } from "./settings";
import { SlimCard } from "./SlimCard";
import { Stage } from "./Stage";
import {
  addRecolored,
  addSlimmed,
  changeModel,
  forkModel,
  openModel,
  retryVersion,
  updateModel,
} from "./store";
import { useDelivery, useRun } from "./useRun";
import { VersionStrip, versionTitle } from "./VersionStrip";
import { errorText, type Workspace } from "./workspace";

const SURFACES = [
  { id: "textured", label: "Materials", icon: ImageIcon },
  { id: "clay", label: "Clay", icon: BoxIcon },
  { id: "wireframe", label: "Wireframe", icon: Grid3x3Icon },
] as const satisfies ReadonlyArray<{ readonly id: Shading; readonly [key: string]: unknown }>;

const LIGHTS = [
  { id: "studio", label: "Studio light", icon: SunMediumIcon },
  { id: "soft", label: "Even light", icon: CloudSunIcon },
  { id: "dramatic", label: "Dark scene", icon: MoonIcon },
] as const satisfies ReadonlyArray<{ readonly id: Light; readonly [key: string]: unknown }>;

const COLLISIONS = [
  { id: "off", label: "Collision: Off" },
  { id: "box", label: "Collision: Box" },
  { id: "hull", label: "Collision: Hull" },
] as const satisfies ReadonlyArray<{ readonly id: CollisionPreview; readonly label: string }>;

const QUICK_PART_ACTIONS = [
  { label: "Bigger", prompt: "Make this noticeably larger while keeping clean contacts." },
  { label: "Smaller", prompt: "Make this noticeably smaller while keeping clean contacts." },
  { label: "Smooth", prompt: "Add cleaner bevels and smoother curves to this part." },
  { label: "Remove", prompt: "Remove this part cleanly and patch where it joined." },
] as const;

const NONE: ReadonlyArray<string> = [];

function NameField(props: {
  readonly at: Workspace;
  readonly model: Model;
  readonly onError: (error: string) => void;
}) {
  const { at, model } = props;
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    const name = draft?.trim();
    setDraft(null);
    if (name && name !== model.name)
      void updateModel(at, model.id, (latest) => ({ ...latest, name })).catch((error: unknown) =>
        props.onError(`The name could not be saved. ${errorText(error)}`),
      );
  };
  return (
    <input
      aria-label="Model name"
      value={draft ?? model.name}
      maxLength={60}
      className="field-sizing-content h-6 max-w-full min-w-0 truncate rounded-sm bg-transparent px-1 text-sm font-medium text-foreground outline-none hover:bg-accent focus:bg-accent"
      onChange={(event) => setDraft(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") setDraft(null);
      }}
    />
  );
}

export function ModelView(props: {
  readonly at: Workspace;
  readonly model: Model;
  readonly pictures: Readonly<Record<string, string>>;
  readonly onOpenSkills: () => void;
  readonly onOpenMcp: () => void;
  readonly onOpenSettings: () => void;
  readonly skillsSummary: string;
  readonly mcpSummary: string;
}) {
  const { at, model } = props;
  const { settings, update: updateSetting } = usePanelSettings();
  const [interviewDoneVersion, setInterviewDoneVersion] = useState<number | null>(null);
  const [shading, setShading] = useState<Shading>("textured");
  const [light, setLight] = useState<Light>(settings.defaultLight);
  const [avatar, setAvatar] = useState(settings.defaultAvatar);
  const [studGrid, setStudGrid] = useState(settings.defaultStudGrid);
  const [collision, setCollision] = useState<CollisionPreview>(settings.defaultCollision);
  const [viewer, setViewer] = useState<ModelViewer | null>(null);
  const [resets, setResets] = useState(0);
  const [listing, setListing] = useState(false);
  const [picked, setPicked] = useState(NONE);
  const [compared, setCompared] = useState<number | null>(null);
  const [slimming, setSlimming] = useState<Slimming | null>(null);
  const [recoloring, setRecoloring] = useState<MaterialEdit | null>(null);
  const [selectedSize, setSelectedSize] = useState<readonly [number, number, number] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [unit, setUnit] = useUnit();

  const progress = useRun(at, model);
  const deliveryNeedsUser = useDelivery(at, model);
  const sending = model.delivery?.status === "sending";
  const running = runningVersion(model);
  const current = findVersion(model, model.current);
  const shown = current?.status === "ready" ? current : null;
  // While a version is built, its latest try stands on the turntable.
  const trying = running !== null && progress.build > 0;
  const main = useAsset(
    at,
    trying
      ? `${versionFolder(model.id, running.number)}/model.glb`
      : shown
        ? versionPath(model.id, shown)
        : null,
    trying ? progress.build : attempt * 1_000,
  );
  const other = trying ? null : findVersion(model, compared);
  const before = useAsset(at, other ? versionPath(model.id, other) : null);
  const slim = useSlimmed(main.asset, slimming);
  const recolor = useRecolored(main.asset, recoloring);

  // Measure the combined W×H×D of whichever part(s) are clicked.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- computes 3D bounds lazily via three.js engine
  useEffect(() => {
    if (!main.asset || picked.length === 0) {
      setSelectedSize(null);
      return;
    }
    let stale = false;
    void loadEngine().then((engine) => {
      if (!stale && main.asset) setSelectedSize(engine.selectedBoundsSize(main.asset.root, picked));
    });
    return () => {
      stale = true;
    };
  }, [main.asset, picked]);

  const steps = running
    ? stepsOf(
        running.kind,
        { ...progress, interviewDone: interviewDoneVersion === running.number },
        Boolean(running.interview),
        running.engine ?? "blender",
      )
    : [];
  const done = steps.filter((step) => step.state === "done").length;
  const beside = other && before.asset && main.asset ? main.asset : slim.asset;
  const stage =
    other && before.asset && main.asset
      ? {
          main: before.asset,
          beside: main.asset,
          labels: [`v${other.number}`, `v${model.current}`] as const,
        }
      : {
          main: recolor.asset ?? main.asset,
          beside,
          labels: beside ? (["Now", "Slimmed"] as const) : null,
        };

  const ready = model.versions.filter((version) => version.status === "ready");
  const latest = model.versions.at(-1);
  const unfinished =
    !running &&
    latest &&
    (latest.status === "failed" || (latest.status === "stopped" && !shown)) &&
    dismissed !== latest.number
      ? latest
      : null;

  const leaveModes = () => {
    setCompared(null);
    setSlimming(null);
    setRecoloring(null);
  };
  const openRecolor = (parts: ReadonlyArray<string>) => {
    if (!main.asset) return;
    setCompared(null);
    setSlimming(null);
    void loadEngine().then((engine) => {
      if (!main.asset) return;
      const sample = engine.readPartMaterial(main.asset, parts);
      setRecoloring({ parts, ...sample });
    });
  };
  const saveRecolor = async () => {
    if (!shown || !recolor.asset || !recoloring) return;
    const label =
      recoloring.parts.length === 0
        ? `Recolored to ${recoloring.color}`
        : `Recolored ${recoloring.parts.map(partLabel).join(", ")}`;
    try {
      await addRecolored(at, model.id, {
        from: shown.number,
        asset: recolor.asset,
        parts: recoloring.parts,
        prompt: label,
      });
      setRecoloring(null);
    } catch (error) {
      setProblem(`The recolored version could not be saved. ${errorText(error)}`);
    }
  };
  const fixForRoblox = () => {
    if (!stats || running || sending) return;
    const over = heavyParts(stats);
    if (over.length === 0) return;
    leaveModes();
    setPicked(NONE);
    setDismissed(latest?.number ?? null);
    guard(
      changeModel(at, model.id, {
        prompt: fixForRobloxPrompt(over),
        parts: over.map((part) => part.name),
        images: [],
        interview: false,
      }),
    );
  };
  const guard = (work: Promise<void>) =>
    void work.catch((error: unknown) => setProblem(errorText(error)));
  const show = (number: number) => {
    if (compared !== null && number !== model.current) return setCompared(number);
    leaveModes();
    setPicked(NONE);
    guard(updateModel(at, model.id, (state) => ({ ...state, current: number })));
  };
  const togglePart = (part: string) =>
    setPicked((parts) =>
      parts.includes(part) ? parts.filter((other_) => other_ !== part) : [...parts, part],
    );
  const saveSlim = async () => {
    if (!shown || !main.asset || !slim.asset || !slimming) return;
    // Kept against the built version, so slimming twice adds up when a change repeats it.
    const built = scriptedVersion(model, shown.number)?.stats ?? main.asset.stats;
    try {
      await addSlimmed(at, model.id, {
        from: shown.number,
        asset: slim.asset,
        slimming: {
          ...slimming,
          share: slim.asset.stats.triangles / built.triangles,
        },
      });
      setSlimming(null);
    } catch (error) {
      setProblem(`The slimmed version could not be saved. ${errorText(error)}`);
    }
  };
  const send = async (prompt: string, images: ReadonlyArray<UploadChatAttachment>) => {
    leaveModes();
    const parts = picked;
    setPicked(NONE);
    setDismissed(latest?.number ?? null);
    await changeModel(at, model.id, { prompt, parts, images });
  };
  const retry = (version: Version) => guard(retryVersion(at, model.id, version));

  const LightIcon = LIGHTS.find(({ id }) => id === light)?.icon ?? SunMediumIcon;
  const stats = main.asset?.stats;
  const heavy = stats ? heavyParts(stats)[0] : undefined;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-10 shrink-0 items-center gap-1 border-b border-border px-2">
        <IconButton label="All models" onClick={() => openModel(at, null)}>
          <ArrowLeftIcon />
        </IconButton>
        <div className="flex min-w-0 flex-1">
          <NameField at={at} model={model} onError={setProblem} />
        </div>
        <IconButton label={`3D skills (${props.skillsSummary} on)`} onClick={props.onOpenSkills}>
          <SlidersHorizontalIcon />
        </IconButton>
        <IconButton label={`3D MCP tools (${props.mcpSummary} on)`} onClick={props.onOpenMcp}>
          <PlugIcon />
        </IconButton>
        <IconButton label="3D Models settings" onClick={props.onOpenSettings}>
          <SettingsIcon />
        </IconButton>
        {shown && !running && !sending ? (
          <>
            <IconButton
              label={`Fork v${shown.number} as a new model`}
              disabled={!main.settled}
              onClick={() => guard(forkModel(at, model.id, shown.number))}
            >
              <GitForkIcon />
            </IconButton>
            <Button
              variant="ghost"
              size="xs"
              disabled={!main.asset || !main.settled}
              aria-pressed={recoloring !== null}
              data-pressed={recoloring ? "" : undefined}
              onClick={() => (recoloring ? setRecoloring(null) : openRecolor(picked))}
            >
              <PaintbrushIcon />
              Recolor
            </Button>
            <Button
              variant="ghost"
              size="xs"
              disabled={!main.asset || !main.settled}
              aria-pressed={slimming !== null}
              data-pressed={slimming ? "" : undefined}
              onClick={() => {
                setCompared(null);
                setRecoloring(null);
                setSlimming(
                  slimming || !stats ? null : { share: 0.5, texture: stats.texture || 1024 },
                );
              }}
            >
              <FeatherIcon />
              Slim
            </Button>
            <ExportMenu
              key={shown.number}
              at={at}
              model={model}
              version={shown}
              asset={main.settled ? main.asset : null}
              viewer={viewer}
              light={light}
              onFixForRoblox={fixForRoblox}
              onError={setProblem}
            />
          </>
        ) : null}
      </header>

      <div className="relative min-h-48 flex-1 bg-muted/40 text-foreground">
        <Stage
          {...stage}
          progress={running ? Math.max(0.04, done / steps.length) : null}
          picked={recoloring ? NONE : picked}
          shading={shading}
          light={light}
          avatar={avatar}
          studGrid={studGrid}
          collision={collision}
          resets={resets}
          onViewerReady={setViewer}
          onPick={(part) => (part === null ? setPicked(NONE) : togglePart(part))}
        />
        {listing && main.asset ? (
          <PartsList
            asset={main.asset}
            picked={picked}
            onToggle={togglePart}
            onClose={() => setListing(false)}
          />
        ) : stats && !stage.beside ? (
          <div className="absolute top-3 left-3 flex flex-col items-start gap-1 text-xs text-muted-foreground tabular-nums">
            <p className="pointer-events-none">
              {count(stats.triangles)} triangles
              {stats.texture > 0 ? `, ${stats.texture} px textures` : ""}
            </p>
            {settings.showPartDimensions && selectedSize && picked.length > 0 ? (
              <button
                type="button"
                title={unit === "metric" ? "Switch to Roblox studs" : "Switch to cm / m"}
                onClick={() => setUnit(unit === "metric" ? "studs" : "metric")}
                className="cursor-pointer rounded-sm bg-popover/85 px-1.5 py-0.5 font-mono text-2xs text-foreground shadow-xs ring-1 ring-border hover:bg-accent"
              >
                {picked.length === 1 ? partLabel(picked[0] ?? "") : `${picked.length} parts`}:{" "}
                {lengthText(selectedSize[0], unit)} × {lengthText(selectedSize[1], unit)} ×{" "}
                {lengthText(selectedSize[2], unit)}
              </button>
            ) : null}
            {settings.robloxWarnings && heavy ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="pointer-events-none text-warning-foreground">
                  {partLabel(heavy.name)} has too many triangles for Roblox
                </p>
                {!running && !sending && scriptedVersion(model, shown?.number ?? null) ? (
                  <Button variant="outline" size="xs" onClick={fixForRoblox}>
                    <WrenchIcon />
                    Fix for Roblox
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        {main.asset ? (
          <div className="absolute inset-x-0 bottom-3 flex justify-center">
            <div className="flex items-center gap-1 rounded-lg border border-border bg-popover p-1 shadow-sm">
              <ToggleGroup
                aria-label="Surface"
                variant="default"
                size="xs"
                value={[shading]}
                onValueChange={([value]) => {
                  if (value) setShading(value as Shading);
                }}
              >
                {SURFACES.map((surface) => (
                  <ToggleGroupItem
                    key={surface.id}
                    value={surface.id}
                    aria-label={surface.label}
                    title={surface.label}
                  >
                    <surface.icon />
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <Menu>
                <MenuTrigger
                  render={
                    <Button variant="ghost" size="icon-xs" aria-label="Light" title="Light" />
                  }
                >
                  <LightIcon />
                </MenuTrigger>
                <MenuPopup side="top">
                  <MenuRadioGroup value={light} onValueChange={(value) => setLight(value as Light)}>
                    {LIGHTS.map((option) => (
                      <MenuRadioItem key={option.id} value={option.id} closeOnClick>
                        {option.label}
                      </MenuRadioItem>
                    ))}
                  </MenuRadioGroup>
                </MenuPopup>
              </Menu>
              <span className="h-4 w-px bg-border" />
              <IconButton
                label="Roblox R15 avatar scale (5.5 studs)"
                pressed={avatar}
                onClick={() => setAvatar((on) => !on)}
              >
                <UserIcon />
              </IconButton>
              <IconButton
                label="1-stud floor grid"
                pressed={studGrid}
                onClick={() => setStudGrid((on) => !on)}
              >
                <Grid2x2Icon />
              </IconButton>
              <Menu>
                <MenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Roblox collision preview"
                      title="Roblox collision preview"
                      aria-pressed={collision !== "off"}
                      data-pressed={collision !== "off" ? "" : undefined}
                    />
                  }
                >
                  <ShieldIcon />
                </MenuTrigger>
                <MenuPopup side="top">
                  <MenuRadioGroup
                    value={collision}
                    onValueChange={(value) => setCollision(value as CollisionPreview)}
                  >
                    {COLLISIONS.map((option) => (
                      <MenuRadioItem key={option.id} value={option.id} closeOnClick>
                        {option.label}
                      </MenuRadioItem>
                    ))}
                  </MenuRadioGroup>
                </MenuPopup>
              </Menu>
              <span className="h-4 w-px bg-border" />
              <IconButton label="Parts" pressed={listing} onClick={() => setListing(!listing)}>
                <ListIcon />
              </IconButton>
              <IconButton
                label={
                  ready.length < 2 ? "Compare versions, once there are two" : "Compare versions"
                }
                pressed={compared !== null}
                disabled={ready.length < 2 || trying}
                onClick={() => {
                  setSlimming(null);
                  const candidate =
                    ready.findLast(({ number }) => number < model.current) ??
                    ready.find(({ number }) => number !== model.current);
                  setCompared(compared === null ? (candidate?.number ?? null) : null);
                }}
              >
                <ColumnsIcon />
              </IconButton>
              <IconButton label="Front view" onClick={() => setResets(resets + 1)}>
                <RotateCcwIcon />
              </IconButton>
            </div>
          </div>
        ) : null}
      </div>

      <VersionStrip
        model={model}
        pictures={props.pictures}
        comparing={compared !== null}
        compared={compared}
        onShow={show}
      />
      <p className="truncate px-3 text-xs text-muted-foreground">
        {compared !== null
          ? "Pick a version to compare"
          : running && running.kind === "change"
            ? running.prompt
            : shown
              ? versionTitle(shown)
              : (current?.prompt ?? "")}
      </p>

      <div className="flex shrink-0 flex-col gap-2 p-3">
        {problem ? <Notice onClose={() => setProblem(null)}>{problem}</Notice> : null}
        {main.error ? (
          <Notice
            actions={
              <Button variant="ghost" size="xs" onClick={() => setAttempt(attempt + 1)}>
                Try again
              </Button>
            }
          >
            This version could not be opened. {main.error}
          </Notice>
        ) : null}
        {before.error ? (
          <Notice onClose={() => setCompared(null)}>
            Version {compared} could not be opened. {before.error}
          </Notice>
        ) : null}
        {unfinished ? (
          <Notice
            {...(shown ? { onClose: () => setDismissed(unfinished.number) } : {})}
            actions={
              <>
                <Button variant="ghost" size="xs" onClick={() => retry(unfinished)}>
                  Try again
                </Button>
                <ThreadButton at={at} model={model} />
              </>
            }
          >
            {unfinished.error ?? "You stopped this model before it was finished."}
          </Notice>
        ) : null}
        {running ? (
          <RunCard
            at={at}
            model={model}
            version={running}
            progress={progress}
            steps={steps}
            onInterviewDone={() => setInterviewDoneVersion(running.number)}
          />
        ) : recoloring ? (
          <MaterialCard
            edit={recoloring}
            result={recolor.asset}
            working={recolor.working}
            error={recolor.error}
            onChange={setRecoloring}
            onClose={() => setRecoloring(null)}
            onSave={saveRecolor}
          />
        ) : slimming && main.asset ? (
          <SlimCard
            source={main.asset}
            result={slim.asset}
            working={slim.working}
            error={slim.error}
            slimming={slimming}
            onChange={setSlimming}
            onClose={() => setSlimming(null)}
            onSave={saveSlim}
          />
        ) : model.delivery ? (
          <DeliveryCard
            at={at}
            model={model}
            delivery={model.delivery}
            needsUser={deliveryNeedsUser}
            onError={setProblem}
          />
        ) : null}
        {settings.showQuickChips &&
        shown &&
        picked.length > 0 &&
        !running &&
        !sending &&
        !recoloring &&
        !slimming ? (
          <div className="flex flex-wrap items-center gap-1" aria-label="Quick part actions">
            <Button variant="outline" size="xs" onClick={() => openRecolor(picked)}>
              <PaintbrushIcon />
              Recolor
            </Button>
            {QUICK_PART_ACTIONS.map((action) => (
              <Button
                key={action.label}
                variant="outline"
                size="xs"
                onClick={() => void send(action.prompt, [])}
              >
                {action.label}
              </Button>
            ))}
          </div>
        ) : null}
        {shown ? (
          <Composer
            placeholder={
              picked.length > 0 ? "What should change?" : "Describe a change, or click a part"
            }
            blocked={
              running
                ? "Wait for this change to finish"
                : sending
                  ? "Wait for Roblox Studio to finish"
                  : null
            }
            tools={
              <Button
                type="button"
                variant={settings.interviewBeforeBuild ? "secondary" : "ghost"}
                size="xs"
                aria-pressed={settings.interviewBeforeBuild}
                title={
                  settings.interviewBeforeBuild
                    ? "Interview on: the agent asks questions before changing"
                    : "Interview off: the agent applies changes right away"
                }
                className={cn(
                  "gap-1 font-normal",
                  settings.interviewBeforeBuild
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() =>
                  updateSetting("interviewBeforeBuild", !settings.interviewBeforeBuild)
                }
              >
                <MessageSquareMoreIcon className="size-3.5" />
                Interview
              </Button>
            }
            agent={
              <AgentPicker
                environmentId={at.environmentId}
                at={at}
                threadId={model.threadId}
                disabled={running !== null || sending}
              />
            }
            parts={picked}
            onDropPart={togglePart}
            onSend={send}
          />
        ) : null}
      </div>
    </div>
  );
}
