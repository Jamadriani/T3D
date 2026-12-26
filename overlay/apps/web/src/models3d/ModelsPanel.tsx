import type { ScopedThreadRef } from "@t3tools/contracts";
import {
  BoxIcon,
  Code2Icon,
  EllipsisIcon,
  FolderPlusIcon,
  LayersIcon,
  ListPlusIcon,
  MessageSquareMoreIcon,
  PlugIcon,
  RefreshCwIcon,
  SettingsIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { Button, InlineButton } from "~/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "~/components/ui/menu";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { useProjects } from "~/state/entities";
import { Composer } from "./Composer";
import {
  findVersion,
  isBusy,
  modelFolder,
  runningVersion,
  type Model,
  type StyleId,
} from "./library";
import { useMcpPresets } from "./mcp";
import { McpTab } from "./McpTab";
import { ModelView } from "./ModelView";
import { count, IconButton, Notice } from "./parts";
import { AgentPicker, StylePicker } from "./Pickers";
import { usePanelSettings } from "./settings";
import { SettingsTab } from "./SettingsTab";
import { useBuiltinSkills } from "./skills";
import { SkillsTab } from "./SkillsTab";
import {
  addExample,
  createKit,
  createModel,
  forkModel,
  importModelFile,
  loadLibrary,
  openModel,
  updateModel,
  useLibrary,
  versionKey,
} from "./store";
import { TurntableDrawing } from "./TurntableDrawing";
import { useDelivery, useRun } from "./useRun";
import {
  errorText,
  isLibraryProject,
  openWorkspace,
  workspaceOf,
  type Workspace,
} from "./workspace";

/** Keeps following an agent while another model or the library is on screen. */
function BackgroundRun(props: { readonly at: Workspace; readonly model: Model }) {
  useRun(props.at, props.model);
  useDelivery(props.at, props.model);
  return null;
}

function statusOf(model: Model): string {
  if (runningVersion(model)) return "Building";
  const version = findVersion(model, model.current);
  return version?.status === "ready" && version.stats
    ? `${count(version.stats.triangles)} triangles`
    : version?.status === "stopped"
      ? "Stopped"
      : "Not finished";
}

function ModelCard(props: {
  readonly at: Workspace;
  readonly model: Model;
  readonly picture: string | undefined;
  readonly onError: (error: string) => void;
}) {
  const { at, model, picture } = props;
  const change = (part: Partial<Model>) =>
    updateModel(at, model.id, (latest) => ({ ...latest, ...part })).catch((error: unknown) =>
      props.onError(errorText(error)),
    );
  return (
    <li className={cn("group relative", model.removed && "opacity-64")}>
      <button
        type="button"
        onClick={() => {
          if (model.removed) void change({ removed: false });
          openModel(at, model.id);
        }}
        className="block w-full cursor-pointer rounded-xl text-start outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span className="flex aspect-square w-full items-center justify-center rounded-xl border border-border bg-muted/40 transition-colors group-hover:border-foreground/20">
          {picture ? (
            <img src={picture} alt="" className="size-full object-contain" />
          ) : runningVersion(model) ? (
            <Spinner size="md" tone="muted" />
          ) : (
            <BoxIcon className="size-6 text-muted-foreground/50" strokeWidth={1.5} />
          )}
        </span>
        <span className="mt-2 block truncate text-sm">{model.name}</span>
        <span className="block truncate text-xs text-muted-foreground tabular-nums">
          {statusOf(model)}
        </span>
      </button>
      <span className="absolute top-1 right-1 opacity-0 transition-opacity group-hover:opacity-100 has-focus-visible:opacity-100 has-data-popup-open:opacity-100 pointer-coarse:opacity-100">
        <Menu>
          <MenuTrigger
            render={<Button variant="ghost" size="icon-xs" aria-label={`More for ${model.name}`} />}
          >
            <EllipsisIcon />
          </MenuTrigger>
          <MenuPopup align="end" className="w-60">
            <MenuItem
              disabled={isBusy(model) || findVersion(model, model.current)?.status !== "ready"}
              onClick={() =>
                void forkModel(at, model.id, model.current).catch((error: unknown) =>
                  props.onError(errorText(error)),
                )
              }
            >
              Fork as new model
            </MenuItem>
            <MenuItem
              disabled={isBusy(model)}
              onClick={() => void change({ removed: !model.removed })}
            >
              {model.removed ? "Put back in library" : "Remove from library"}
            </MenuItem>
            <p className="px-2 py-1 text-xs wrap-anywhere text-muted-foreground">
              Its files stay in {at.root}/{modelFolder(model.id)}
            </p>
          </MenuPopup>
        </Menu>
      </span>
    </li>
  );
}

export default function ModelsPanel(props: { readonly threadRef: ScopedThreadRef }) {
  const { environmentId } = props.threadRef;
  const project = useProjects().find(
    (candidate) => candidate.environmentId === environmentId && isLibraryProject(candidate),
  );
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  // One object per project, so effects do not restart whenever the project list updates.
  const next = project ? workspaceOf(project) : null;
  if (
    workspace?.projectId !== next?.projectId ||
    workspace?.root !== next?.root ||
    workspace?.environmentId !== next?.environmentId
  )
    setWorkspace(next);
  const library = useLibrary(workspace);
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);
  const [style, setStyle] = useState<StyleId | null>(null);
  const [kitMode, setKitMode] = useState(false);
  const { settings, update: updateSetting } = usePanelSettings();
  const [section, setSection] = useState<"models" | "skills" | "mcp" | "settings">("models");
  const importInputRef = useRef<HTMLInputElement>(null);
  const skills = useBuiltinSkills();
  const mcps = useMcpPresets();

  const load = useEffectEvent((at: Workspace) => {
    loadLibrary(at).then(
      () => setProblem(null),
      (error: unknown) => setProblem(`The library could not be read. ${errorText(error)}`),
    );
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the library is a folder on the server
  useEffect(() => {
    if (workspace) load(workspace);
  }, [workspace]);
  // Pick up 3D models saved from other chats/projects when returning to the tab or window.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- external threads may add models while unfocused
  useEffect(() => {
    if (!workspace) return;
    const refresh = () => load(workspace);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [workspace]);

  /** Runs an action in the library, which is made first when this is the first model. */
  const act = async (action: (at: Workspace) => Promise<void>) => {
    setProblem(null);
    if (workspace && library.models) return action(workspace);
    setStarting(true);
    try {
      const at = await openWorkspace(environmentId);
      await loadLibrary(at);
      await action(at);
    } finally {
      setStarting(false);
    }
  };

  const models = library.models ?? [];
  const open = models.find((model) => model.id === library.openId) ?? null;
  const background = workspace
    ? models
        .filter((model) => (section !== "models" || model.id !== open?.id) && isBusy(model))
        .map((model) => <BackgroundRun key={model.id} at={workspace} model={model} />)
    : null;
  if (section === "models" && workspace && open)
    return (
      <>
        {background}
        <ModelView
          key={open.id}
          at={workspace}
          model={open}
          pictures={library.pictures}
          onOpenSkills={() => setSection("skills")}
          onOpenMcp={() => setSection("mcp")}
          onOpenSettings={() => setSection("settings")}
          skillsSummary={`${skills.enabledCount}/${skills.totalCount}`}
          mcpSummary={`${mcps.enabledCount}/${mcps.totalCount}`}
        />
      </>
    );

  const kept = models.filter((model) => !model.removed);
  const listed = showRemoved ? models : kept;
  const removed = models.length - kept.length;
  const busy = starting || (project !== undefined && library.models === null && problem === null);
  const tabClass = (active: boolean) =>
    cn(
      "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
      active
        ? "bg-accent text-foreground"
        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
    );
  return (
    <div className="flex h-full min-h-0 flex-col">
      {background}
      <header
        role="tablist"
        aria-label="3D Models sections"
        className="flex h-10 shrink-0 items-center gap-1 border-b border-border px-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={section === "models"}
          className={tabClass(section === "models")}
          onClick={() => {
            setSection("models");
            if (workspace) load(workspace);
          }}
        >
          <BoxIcon className="size-3.5" />
          {open ? open.name : "Models"}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === "skills"}
          className={tabClass(section === "skills")}
          onClick={() => setSection("skills")}
        >
          <SlidersHorizontalIcon className="size-3.5" />
          Skills
          <span className="font-mono text-2xs text-muted-foreground tabular-nums">
            {skills.enabledCount}/{skills.totalCount}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === "mcp"}
          className={tabClass(section === "mcp")}
          onClick={() => setSection("mcp")}
        >
          <PlugIcon className="size-3.5" />
          MCP
          <span className="font-mono text-2xs text-muted-foreground tabular-nums">
            {mcps.enabledCount}/{mcps.totalCount}
          </span>
        </button>
        <div className="ms-auto flex items-center gap-0.5">
          {section === "models" ? (
            <>
              <input
                ref={importInputRef}
                type="file"
                hidden
                accept=".glb,.gltf"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file)
                    void act((at) => importModelFile(at, file)).catch((error: unknown) =>
                      setProblem(`Could not import ${file.name}. ${errorText(error)}`),
                    );
                }}
              />
              <IconButton
                label="Import .glb or .gltf model"
                onClick={() => importInputRef.current?.click()}
              >
                <FolderPlusIcon />
              </IconButton>
              {workspace ? (
                <IconButton label="Refresh library for new models" onClick={() => load(workspace)}>
                  <RefreshCwIcon />
                </IconButton>
              ) : null}
            </>
          ) : null}
          <button
            type="button"
            role="tab"
            aria-selected={section === "settings"}
            className={tabClass(section === "settings")}
            onClick={() => setSection("settings")}
          >
            <SettingsIcon className="size-3.5" />
            Settings
          </button>
        </div>
      </header>
      {section === "skills" ? (
        <SkillsTab />
      ) : section === "mcp" ? (
        <McpTab environmentId={environmentId} />
      ) : section === "settings" ? (
        <SettingsTab />
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {busy ? (
              <div className="flex h-full items-center justify-center">
                <Spinner size="md" tone="muted" />
              </div>
            ) : workspace && listed.length > 0 ? (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-x-3 gap-y-4 p-3">
                {listed.map((model) => (
                  <ModelCard
                    key={model.id}
                    at={workspace}
                    model={model}
                    picture={library.pictures[versionKey(model.id, model.current)]}
                    onError={setProblem}
                  />
                ))}
              </ul>
            ) : (
              <div className="flex min-h-full flex-col items-center justify-center p-6 text-center">
                <TurntableDrawing />
                <h2 className="mt-6 text-base font-medium">Describe an object, get a 3D model</h2>
                <p className="mt-1 max-w-72 text-sm text-balance text-muted-foreground">
                  Your agent builds it in Blender. You watch it take shape here, then click parts to
                  change them.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() =>
                    void act(addExample).catch((error: unknown) => setProblem(errorText(error)))
                  }
                >
                  Open an example
                </Button>
              </div>
            )}
            {removed > 0 && !busy ? (
              <p className="px-3 pb-3 text-xs">
                <InlineButton tone="muted" onClick={() => setShowRemoved(!showRemoved)}>
                  {showRemoved ? "Hide removed models" : `Show removed models (${removed})`}
                </InlineButton>
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-col gap-2 p-3">
            {problem ? (
              <Notice
                onClose={() => setProblem(null)}
                actions={
                  workspace && library.models === null ? (
                    <Button variant="ghost" size="xs" onClick={() => load(workspace)}>
                      Try again
                    </Button>
                  ) : null
                }
              >
                {problem}
              </Notice>
            ) : null}
            <Composer
              placeholder={
                kitMode
                  ? "Describe a matching kit (e.g., tavern: barrel, stool, mug)"
                  : "Describe a 3D model"
              }
              blocked={busy ? "Opening the library" : null}
              parts={[]}
              tools={
                <div className="flex flex-wrap items-center gap-0.5">
                  <StylePicker value={style} onChange={setStyle} />
                  <Button
                    type="button"
                    variant={settings.codeOnlyMode ? "secondary" : "ghost"}
                    size="xs"
                    aria-pressed={settings.codeOnlyMode}
                    title={
                      settings.codeOnlyMode
                        ? "Code mode on: builds purely in Three.js code without Blender"
                        : "Code mode off: builds in Blender (or say 'in code' in your prompt)"
                    }
                    className={cn(
                      "gap-1 font-normal",
                      settings.codeOnlyMode
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    onClick={() => updateSetting("codeOnlyMode", !settings.codeOnlyMode)}
                  >
                    <Code2Icon className="size-3.5" />
                    Code
                  </Button>
                  {!kitMode ? (
                    <Button
                      type="button"
                      variant={settings.interviewBeforeBuild ? "secondary" : "ghost"}
                      size="xs"
                      aria-pressed={settings.interviewBeforeBuild}
                      title={
                        settings.interviewBeforeBuild
                          ? "Interview on: the agent asks questions before building"
                          : "Interview off: the agent builds right away"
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
                  ) : null}
                  <IconButton
                    label={
                      kitMode
                        ? "Kit mode on: comma/line items build in parallel"
                        : "Kit mode: build a matching set in parallel"
                    }
                    pressed={kitMode}
                    onClick={() => setKitMode((on) => !on)}
                  >
                    <LayersIcon />
                  </IconButton>
                  {!kitMode ? (
                    <IconButton
                      label={
                        settings.stayInLibrary
                          ? "Queue mode on: stay in library after sending"
                          : "Queue mode: stay in library to start several models"
                      }
                      pressed={settings.stayInLibrary}
                      onClick={() => updateSetting("stayInLibrary", !settings.stayInLibrary)}
                    >
                      <ListPlusIcon />
                    </IconButton>
                  ) : null}
                </div>
              }
              agent={
                <AgentPicker
                  environmentId={environmentId}
                  at={workspace}
                  threadId={null}
                  disabled={starting}
                />
              }
              onSend={(prompt, images) =>
                act((at) =>
                  kitMode
                    ? createKit(at, prompt, images, style).then(() => undefined)
                    : createModel(at, prompt, images, style, {
                        open: !settings.stayInLibrary || settings.interviewBeforeBuild,
                      }),
                )
              }
            />
          </div>
        </>
      )}
    </div>
  );
}
