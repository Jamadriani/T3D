import type { UploadChatAttachment } from "@t3tools/contracts";
import { create } from "zustand";

import { randomUUID } from "~/lib/utils";
import { syncCodeBuildTools } from "./codeRuntime";
import { loadEngine, readAsset, type ModelAsset } from "./engine";
import exampleScript from "./example/model.py.txt?raw";
import {
  changeBrief,
  DELIVERY_REPORT,
  deliveryResult,
  deliveryVersion,
  detectCodeModeFromPrompt,
  fallbackNameFromId,
  findVersion,
  isBusy,
  isVersionAssetStale,
  modelFolder,
  nameFrom,
  newBrief,
  nextNumber,
  parseBuild,
  parseKitPrompts,
  parseModel,
  parseReport,
  robloxBrief,
  runningVersion,
  scriptedVersion,
  shouldAdoptExternalTitle,
  slugFrom,
  styleSkillIds,
  versionFolder,
  versionPath,
  withVersion,
  type BuildEngine,
  type Model,
  type Slimming,
  type StyleId,
  type Version,
} from "./library";
import { enabledMcpPresetsFor } from "./mcp";
import { readPanelSettings } from "./settings";
import { enabledSkillsFor, skillRelativePath, type BuiltinSkill } from "./skills";
import buildTool from "./tools/build.py?raw";
import {
  errorText,
  fileSizes,
  interruptRun,
  listFolders,
  readText,
  startRun,
  writeText,
  type Workspace,
} from "./workspace";

interface Library {
  /** Null until the folder was read once. */
  readonly models: ReadonlyArray<Model> | null;
  /** Pictures as data URLs, under `versionKey`. */
  readonly pictures: Readonly<Record<string, string>>;
  readonly openId: string | null;
}

const EMPTY: Library = { models: null, pictures: {}, openId: null };

const useStore = create<{ readonly libraries: Readonly<Record<string, Library>> }>(() => ({
  libraries: {},
}));

const keyOf = (at: Workspace) => `${at.environmentId}\u0000${at.root}`;
export const versionKey = (id: string, number: number) => `${id}/v${number}`;

export const useLibrary = (at: Workspace | null): Library =>
  useStore((state) => (at && state.libraries[keyOf(at)]) || EMPTY);

const readLibrary = (at: Workspace) => useStore.getState().libraries[keyOf(at)] ?? EMPTY;
export const readModel = (at: Workspace, id: string) =>
  readLibrary(at).models?.find((model) => model.id === id) ?? null;

function patch(at: Workspace, change: (library: Library) => Partial<Library>) {
  useStore.setState(({ libraries }) => {
    const library = libraries[keyOf(at)] ?? EMPTY;
    return { libraries: { ...libraries, [keyOf(at)]: { ...library, ...change(library) } } };
  });
}

const picturePath = (id: string, number: number) => `${versionFolder(id, number)}/picture.txt`;

async function readPictures(at: Workspace, id: string, numbers: ReadonlyArray<number>) {
  const known = readLibrary(at).pictures;
  const found = await Promise.all(
    numbers
      .filter((number) => known[versionKey(id, number)] === undefined)
      .map(async (number) => {
        const text = await readText(at, picturePath(id, number)).catch(() => null);
        return text?.startsWith("data:image/") ? [[versionKey(id, number), text] as const] : [];
      }),
  );
  if (found.flat().length > 0)
    patch(at, ({ pictures }) => ({
      pictures: { ...pictures, ...Object.fromEntries(found.flat()) },
    }));
}

async function savePicture(at: Workspace, id: string, number: number, asset: ModelAsset) {
  const picture = (await loadEngine()).pictureOf(asset);
  patch(at, ({ pictures }) => ({ pictures: { ...pictures, [versionKey(id, number)]: picture } }));
  await writeText(at, picturePath(id, number), picture);
}

/** Discovers models saved into `~/3d-models/models/<id>/v1` by agents in any T3 Code project. */
async function discoverExternalModel(at: Workspace, folder: string): Promise<Model | null> {
  const id = folder.startsWith("models/") ? folder.slice("models/".length) : folder;
  if (!/^[a-z0-9-]+$/.test(id)) return null;
  const v1 = `${folder}/v1`;
  const sizes = await fileSizes(at, v1, [
    "model.glb",
    "model.gltf",
    "model.mjs",
    "build.json",
    "status.json",
  ]).catch(
    () =>
      new Map<"model.glb" | "model.gltf" | "model.mjs" | "build.json" | "status.json", number>(),
  );
  const file = sizes.has("model.glb")
    ? ("model.glb" as const)
    : sizes.has("model.gltf")
      ? ("model.gltf" as const)
      : null;
  if (!file) return null;

  const [statusText, buildText] = await Promise.all([
    sizes.has("status.json") ? readText(at, `${v1}/status.json`).catch(() => null) : null,
    sizes.has("build.json") ? readText(at, `${v1}/build.json`).catch(() => null) : null,
  ]);
  const report = parseReport(statusText);
  if (report?.status === "failed") return null;
  const build = parseBuild(buildText);
  const diskFileSize = sizes.get(file);
  const detectedEngine: BuildEngine | undefined =
    build?.engine ?? (sizes.has("model.mjs") ? "code" : undefined);

  const engine = await loadEngine();
  const asset = await readAsset(at, `${v1}/${file}`).catch(() => null);
  if (!asset) return null;
  try {
    const createdAt = new Date().toISOString();
    const fallbackName = nameFrom(fallbackNameFromId(id));
    const model: Model = {
      format: 1,
      id,
      name: report?.title ?? fallbackName,
      threadId: report?.threadId ?? null,
      createdAt,
      current: 1,
      versions: [
        {
          number: 1,
          kind: "new",
          status: "ready",
          prompt: report?.title ?? fallbackName,
          parts: [],
          from: null,
          createdAt,
          file,
          stats: asset.stats,
          ...(detectedEngine ? { engine: detectedEngine } : {}),
          ...(build ? { build: build.number } : {}),
          ...(diskFileSize !== undefined ? { fileSize: diskFileSize } : {}),
        },
      ],
    };
    await savePicture(at, id, 1, asset).catch(() => undefined);
    await writeText(at, `${modelFolder(id)}/model.json`, `${JSON.stringify(model, null, 2)}\n`);
    return model;
  } finally {
    engine.disposeAsset(asset);
  }
}

/**
 * Reconciles a saved model against `status.json`, `build.json`, and on-disk geometry so models
 * refined after an earlier mid-build discovery pick up their final title, thread, stats, and thumbnail.
 */
async function reconcileModel(at: Workspace, model: Model): Promise<Model> {
  if (isBusy(model)) return model;
  const current = findVersion(model, model.current);
  if (!current || current.status !== "ready") return model;
  if (current.kind !== "new" && current.kind !== "change") return model;

  const folder = versionFolder(model.id, current.number);
  const sizes = await fileSizes(at, folder, [current.file, "build.json", "status.json"]).catch(
    () => new Map<string, number>(),
  );
  const [statusText, buildText] = await Promise.all([
    sizes.has("status.json") ? readText(at, `${folder}/status.json`).catch(() => null) : null,
    sizes.has("build.json") ? readText(at, `${folder}/build.json`).catch(() => null) : null,
  ]);
  const report = parseReport(statusText);
  const build = parseBuild(buildText);
  const diskFileSize = sizes.get(current.file) ?? null;

  const nextName =
    report?.status === "done" && shouldAdoptExternalTitle(model, report.title)
      ? report.title
      : model.name;
  const nextThreadId = model.threadId ?? report?.threadId ?? null;
  const staleAsset = isVersionAssetStale({ version: current, build, diskFileSize });

  if (nextName === model.name && nextThreadId === model.threadId && !staleAsset) {
    return model;
  }

  let nextVersion: Version = current;
  if (staleAsset) {
    const engine = await loadEngine();
    const asset = await readAsset(at, versionPath(model.id, current)).catch(() => null);
    if (asset) {
      try {
        await savePicture(at, model.id, current.number, asset).catch(() => undefined);
        nextVersion = {
          ...current,
          stats: asset.stats,
          ...(build ? { build: build.number } : {}),
          ...(diskFileSize !== null ? { fileSize: diskFileSize } : {}),
        };
      } finally {
        engine.disposeAsset(asset);
      }
    }
  } else {
    nextVersion = {
      ...current,
      ...(build && current.build === undefined ? { build: build.number } : {}),
      ...(diskFileSize !== null && current.fileSize === undefined
        ? { fileSize: diskFileSize }
        : {}),
    };
  }

  const nextModel: Model = {
    ...withVersion(model, nextVersion),
    name: nextName,
    threadId: nextThreadId,
  };
  await writeText(
    at,
    `${modelFolder(model.id)}/model.json`,
    `${JSON.stringify(nextModel, null, 2)}\n`,
  ).catch(() => undefined);
  return nextModel;
}

export async function loadLibrary(at: Workspace): Promise<void> {
  const before = readLibrary(at).models;
  const folders = (await listFolders(at, "")).includes("models")
    ? await listFolders(at, "models")
    : [];
  const read = await Promise.all(
    folders.map(async (folder) => {
      const text = await readText(at, `${folder}/model.json`);
      const model = text === null ? null : parseModel(text);
      if (model && folder === modelFolder(model.id)) {
        const reconciled = await reconcileModel(at, model).catch(() => model);
        return [reconciled];
      }
      if (text === null) {
        const discovered = await discoverExternalModel(at, folder);
        return discovered ? [discovered] : [];
      }
      return [];
    }),
  );
  const models = read.flat().toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  // A new model or a completed run may have been saved while the directory was being read.
  if (readLibrary(at).models !== before) return;
  patch(at, () => ({ models }));
  await Promise.all(models.map((model) => readPictures(at, model.id, [model.current])));
}

/** Imports a local `.glb` or `.gltf` file from any project into the 3D Models library. */
export async function importModelFile(at: Workspace, file: File): Promise<void> {
  const engine = await loadEngine();
  const asset = await engine.loadAsset(await file.arrayBuffer());
  try {
    const baseName = file.name.replace(/\.(glb|gltf)$/i, "") || "Imported model";
    const createdAt = new Date().toISOString();
    const model: Model = {
      format: 1,
      id: `${slugFrom(baseName)}-${randomUUID().slice(0, 6)}`,
      name: nameFrom(baseName.replaceAll(/[_-]+/g, " ")),
      threadId: null,
      createdAt,
      current: 1,
      versions: [],
    };
    const version: Version = {
      number: 1,
      kind: "new",
      status: "ready",
      prompt: `Imported ${file.name}`,
      parts: [],
      from: null,
      createdAt,
      file: "model.gltf",
      stats: asset.stats,
    };
    await addReady(at, model, version, asset);
    openModel(at, model.id);
  } finally {
    engine.disposeAsset(asset);
  }
}

export function openModel(at: Workspace, id: string | null): void {
  patch(at, () => ({ openId: id }));
  const model = id === null ? null : readModel(at, id);
  if (model)
    void readPictures(
      at,
      model.id,
      model.versions.filter(({ status }) => status === "ready").map(({ number }) => number),
    );
}

const saves = new Map<string, Promise<void>>();
const launches = new Map<string, Promise<void>>();
const modelKey = (at: Workspace, id: string) => `${keyOf(at)}\u0000${id}`;

export const isLaunching = (at: Workspace, id: string) => launches.has(modelKey(at, id));

async function launch(at: Workspace, id: string, start: () => Promise<void>) {
  const key = modelKey(at, id);
  if (launches.has(key)) return;
  const pending = start();
  launches.set(key, pending);
  try {
    await pending;
  } finally {
    launches.delete(key);
  }
}

async function saveModel(at: Workspace, model: Model): Promise<void> {
  patch(at, ({ models }) => {
    const known = models ?? [];
    return {
      models: known.some(({ id }) => id === model.id)
        ? known.map((entry) => (entry.id === model.id ? model : entry))
        : [model, ...known],
    };
  });
  // One write at a time per model, so an older state never lands last.
  const key = modelKey(at, model.id);
  const save = (saves.get(key) ?? Promise.resolve())
    .catch(() => undefined)
    .then(() =>
      writeText(at, `${modelFolder(model.id)}/model.json`, `${JSON.stringify(model, null, 2)}\n`),
    );
  saves.set(key, save);
  try {
    await save;
  } finally {
    if (saves.get(key) === save) saves.delete(key);
  }
}

/** Changes the newest state of a model, not the one a component rendered with. */
export async function updateModel(
  at: Workspace,
  id: string,
  change: (model: Model) => Model,
): Promise<void> {
  const model = readModel(at, id);
  if (!model) return;
  const next = change(model);
  if (next !== model) await saveModel(at, next);
}

const failed = (version: Version, error: unknown): Version => ({
  ...version,
  status: "failed",
  error: errorText(error),
});

const syncSkills = (at: Workspace, skills: ReadonlyArray<BuiltinSkill>) =>
  Promise.all(skills.map((skill) => writeText(at, skillRelativePath(skill), skill.content)));

/** Adds the running version, then sends its brief. A brief that cannot be sent fails the version. */
async function run(
  at: Workspace,
  model: Model,
  version: Version,
  text: string,
  images: ReadonlyArray<UploadChatAttachment>,
  skills: ReadonlyArray<BuiltinSkill>,
) {
  await launch(at, model.id, async () => {
    try {
      await saveModel(at, withVersion(model, version));
      await Promise.all([
        version.engine === "code"
          ? syncCodeBuildTools(at)
          : writeText(at, "tools/build.py", buildTool),
        syncSkills(at, skills),
      ]);
      const threadId = await startRun(at, {
        title: model.name,
        threadId: model.threadId,
        text,
        images,
        createdAt: version.createdAt,
      });
      await updateModel(at, model.id, (latest) => ({ ...latest, threadId }));
    } catch (error) {
      await failVersion(at, model.id, version, error);
    }
  });
}

export async function createModel(
  at: Workspace,
  prompt: string,
  images: ReadonlyArray<UploadChatAttachment>,
  style: StyleId | null,
  options?: {
    readonly open?: boolean;
    readonly interview?: boolean;
    readonly engine?: BuildEngine;
  },
): Promise<void> {
  const panelSettings = readPanelSettings();
  const interview = options?.interview ?? panelSettings.interviewBeforeBuild;
  const buildEngine: BuildEngine =
    options?.engine ??
    (panelSettings.codeOnlyMode || detectCodeModeFromPrompt(prompt) ? "code" : "blender");
  const createdAt = new Date().toISOString();
  const version: Version = {
    number: 1,
    kind: "new",
    status: "running",
    prompt,
    parts: [],
    from: null,
    createdAt,
    file: "model.glb",
    ...(style ? { style } : {}),
    ...(buildEngine === "code" ? { engine: "code" } : {}),
    ...(interview ? { interview: true } : {}),
  };
  const model: Model = {
    format: 1,
    id: `${slugFrom(prompt)}-${randomUUID().slice(0, 6)}`,
    name: nameFrom(prompt),
    threadId: null,
    createdAt,
    current: 1,
    versions: [],
  };
  const extraSkillIds = panelSettings.autoStyleSkills ? styleSkillIds(style) : [];
  const skills = enabledSkillsFor("build", undefined, undefined, extraSkillIds);
  const mcps = enabledMcpPresetsFor("build");
  const sent = run(
    at,
    model,
    version,
    newBrief({ root: at.root, id: model.id, version, images: images.length, skills, mcps }),
    images,
    skills,
  );
  if (options?.open !== false) openModel(at, model.id);
  await sent;
}

/** Launches parallel matching builds for a kit or multi-item list, staying on the library grid. */
export async function createKit(
  at: Workspace,
  prompt: string,
  images: ReadonlyArray<UploadChatAttachment>,
  style: StyleId | null,
): Promise<number> {
  const prompts = parseKitPrompts(prompt);
  if (prompts.length <= 1) {
    await createModel(at, prompt, images, style, { open: false });
    return 1;
  }
  await Promise.all(
    prompts.map((item) => createModel(at, item, images, style, { open: false, interview: false })),
  );
  return prompts.length;
}

export async function changeModel(
  at: Workspace,
  id: string,
  input: {
    readonly prompt: string;
    readonly parts: ReadonlyArray<string>;
    readonly images: ReadonlyArray<UploadChatAttachment>;
    readonly from?: number;
    readonly interview?: boolean;
  },
): Promise<void> {
  const model = readModel(at, id);
  if (!model || isBusy(model)) return;
  const panelSettings = readPanelSettings();
  const interview = input.interview ?? panelSettings.interviewBeforeBuild;
  const from = input.from ?? model.current;
  const slimming = panelSettings.repeatSlimOnChange
    ? findVersion(model, from)?.slimming
    : undefined;
  const base = scriptedVersion(model, from);
  if (!base) throw new Error("This model has no script to change.");
  const version: Version = {
    number: nextNumber(model),
    kind: "change",
    status: "running",
    prompt: input.prompt,
    parts: input.parts,
    from,
    createdAt: new Date().toISOString(),
    file: "model.glb",
    ...(base.engine === "code" ? { engine: "code" } : {}),
    ...(slimming ? { slimming } : {}),
    ...(interview ? { interview: true } : {}),
  };
  const extraSkillIds = panelSettings.autoStyleSkills ? styleSkillIds(base.style) : [];
  const skills = enabledSkillsFor("build", undefined, undefined, extraSkillIds);
  const mcps = enabledMcpPresetsFor("build");
  const text = changeBrief({
    root: at.root,
    model,
    version,
    images: input.images.length,
    skills,
    mcps,
  });
  await run(at, model, version, text, input.images, skills);
}

/** Asks for a failed or stopped version again, as a new version. */
export async function retryVersion(at: Workspace, id: string, version: Version): Promise<void> {
  const model = readModel(at, id);
  if (!model || isBusy(model)) return;
  if (version.kind === "change")
    return changeModel(at, id, {
      prompt: version.prompt,
      parts: version.parts,
      images: [],
      ...(version.from === null ? {} : { from: version.from }),
      ...(version.interview ? { interview: true } : { interview: false }),
    });
  const { error: _, ...request } = version;
  const next: Version = {
    ...request,
    number: nextNumber(model),
    status: "running",
    createdAt: new Date().toISOString(),
  };
  const panelSettings = readPanelSettings();
  const extraSkillIds = panelSettings.autoStyleSkills ? styleSkillIds(next.style) : [];
  const skills = enabledSkillsFor("build", undefined, undefined, extraSkillIds);
  const mcps = enabledMcpPresetsFor("build");
  // Pictures sent the first time are still in the model's thread.
  const text = newBrief({ root: at.root, id, version: next, images: 0, skills, mcps });
  await run(at, { ...model, current: next.number }, next, text, [], skills);
}

export async function stopRun(at: Workspace, model: Model): Promise<void> {
  const version = runningVersion(model);
  if (!version) return;
  await launches.get(modelKey(at, model.id));
  const active = readModel(at, model.id);
  if (!active || runningVersion(active)?.number !== version.number) return;
  if (active.threadId) await interruptRun(at, active.threadId);
  await updateModel(at, model.id, (latest) =>
    runningVersion(latest)?.number === version.number
      ? withVersion(latest, { ...version, status: "stopped" })
      : latest,
  );
}

export const failVersion = (at: Workspace, id: string, version: Version, error: unknown) =>
  updateModel(at, id, (latest) =>
    runningVersion(latest)?.number === version.number
      ? withVersion(latest, failed(version, error))
      : latest,
  );

/** Has the model's agent put a version into the place open in Roblox Studio. */
export async function sendToRoblox(at: Workspace, id: string, requested: Version): Promise<void> {
  const model = readModel(at, id);
  if (!model || isBusy(model)) return;
  const current = findVersion(model, requested.number);
  if (current?.status !== "ready") return;
  await launch(at, id, async () => {
    const createdAt = new Date().toISOString();
    try {
      await updateModel(at, id, (latest) => ({
        ...latest,
        delivery: { version: current.number, status: "sending", createdAt },
      }));
      const path = `${versionFolder(id, current.number)}/${DELIVERY_REPORT}`;
      const version = deliveryVersion(current, await readText(at, path));
      if (version !== current) await updateModel(at, id, (latest) => withVersion(latest, version));
      const skills = enabledSkillsFor("roblox");
      const mcps = enabledMcpPresetsFor("roblox");
      await Promise.all([writeText(at, path, "{}\n"), syncSkills(at, skills)]);
      const threadId = await startRun(at, {
        title: model.name,
        threadId: model.threadId,
        text: robloxBrief({ root: at.root, model, version, skills, mcps }),
        images: [],
        createdAt,
      });
      await updateModel(at, id, (latest) => ({ ...latest, threadId }));
    } catch (error) {
      await settleDelivery(at, id, createdAt, { status: "failed", note: errorText(error) });
    }
  });
}

export const settleDelivery = (
  at: Workspace,
  id: string,
  createdAt: string,
  result: Parameters<typeof deliveryResult>[2],
) => updateModel(at, id, (latest) => deliveryResult(latest, createdAt, result));

export async function stopDelivery(at: Workspace, model: Model): Promise<void> {
  if (model.delivery?.status !== "sending") return;
  const { createdAt } = model.delivery;
  await launches.get(modelKey(at, model.id));
  const active = readModel(at, model.id);
  if (active?.delivery?.status !== "sending" || active.delivery.createdAt !== createdAt) return;
  if (active.threadId) await interruptRun(at, active.threadId);
  await updateModel(at, model.id, (state) => {
    const { delivery, ...latest } = state;
    return delivery?.status === "sending" && delivery.createdAt === createdAt ? latest : state;
  });
}

export const dismissDelivery = (at: Workspace, id: string, createdAt: string) =>
  updateModel(at, id, (model) => {
    const { delivery, ...latest } = model;
    return delivery?.createdAt === createdAt && delivery.status !== "sending" ? latest : model;
  });

/** Puts a finished build on the turntable. */
export async function finishVersion(
  at: Workspace,
  id: string,
  version: Version,
  title: string | null,
): Promise<void> {
  const folder = versionFolder(id, version.number);
  const [engine, asset, sizes, buildText] = await Promise.all([
    loadEngine(),
    readAsset(at, versionPath(id, version)),
    fileSizes(at, folder, [version.file]).catch(() => new Map<string, number>()),
    readText(at, `${folder}/build.json`).catch(() => null),
  ]);
  const build = parseBuild(buildText);
  const diskFileSize = sizes.get(version.file);
  try {
    const model = readModel(at, id);
    if (!model || runningVersion(model)?.number !== version.number) return;
    await savePicture(at, id, version.number, asset).catch(() => undefined);
    const latest = readModel(at, id);
    if (!latest || runningVersion(latest)?.number !== version.number) return;
    const { slimming, ...built } = version;
    await updateModel(at, id, (latest) => ({
      ...withVersion(latest, {
        ...built,
        status: "ready",
        stats: asset.stats,
        ...(build ? { build: build.number } : {}),
        ...(diskFileSize !== undefined ? { fileSize: diskFileSize } : {}),
      }),
      current: version.number,
      ...(title && version.kind === "new" ? { name: title } : {}),
    }));
    // The version this change started from was slimmed, so the result is slimmed the same way.
    if (slimming) {
      const slim = await engine.slimAsset(asset, slimming);
      try {
        await addSlimmed(at, id, { from: version.number, asset: slim, slimming });
      } finally {
        engine.disposeAsset(slim, asset);
      }
    }
  } finally {
    engine.disposeAsset(asset);
  }
}

/** Saves an asset made in the page as a ready version. T3 Code's file API takes text only. */
async function addReady(at: Workspace, model: Model, version: Version, asset: ModelAsset) {
  const engine = await loadEngine();
  await writeText(at, versionPath(model.id, version), await engine.assetToGltf(asset));
  await savePicture(at, model.id, version.number, asset).catch(() => undefined);
  const latest = readModel(at, model.id) ?? model;
  if (findVersion(latest, version.number))
    throw new Error("Another version was added while saving. Try again.");
  await saveModel(at, {
    ...withVersion(latest, version),
    current: version.number,
  });
}

export async function addSlimmed(
  at: Workspace,
  id: string,
  input: { readonly from: number; readonly asset: ModelAsset; readonly slimming: Slimming },
): Promise<void> {
  const model = readModel(at, id);
  if (!model) return;
  const version: Version = {
    number: nextNumber(model),
    kind: "slim",
    status: "ready",
    prompt: "",
    parts: [],
    from: input.from,
    createdAt: new Date().toISOString(),
    file: "model.gltf",
    stats: input.asset.stats,
    slimming: input.slimming,
  };
  await addReady(at, model, version, input.asset);
}

export async function addRecolored(
  at: Workspace,
  id: string,
  input: {
    readonly from: number;
    readonly asset: ModelAsset;
    readonly parts: ReadonlyArray<string>;
    readonly prompt: string;
  },
): Promise<void> {
  const model = readModel(at, id);
  if (!model) return;
  const version: Version = {
    number: nextNumber(model),
    kind: "recolor",
    status: "ready",
    prompt: input.prompt,
    parts: input.parts,
    from: input.from,
    createdAt: new Date().toISOString(),
    file: "model.gltf",
    stats: input.asset.stats,
  };
  await addReady(at, model, version, input.asset);
}

/** Branches any ready version into its own independent library model (copying model.py if present). */
export async function forkModel(
  at: Workspace,
  sourceId: string,
  versionNumber: number,
): Promise<void> {
  const source = readModel(at, sourceId);
  const picked = source ? findVersion(source, versionNumber) : null;
  if (!source || picked?.status !== "ready") throw new Error("Choose a finished version to fork.");
  const engine = await loadEngine();
  const asset = await readAsset(at, versionPath(source.id, picked));
  try {
    const scripted = scriptedVersion(source, picked.number);
    const isCode = scripted?.engine === "code";
    const scriptName = isCode ? "model.mjs" : "model.py";
    const script = scripted
      ? await readText(at, `${versionFolder(source.id, scripted.number)}/${scriptName}`).catch(
          () => null,
        )
      : null;
    const createdAt = new Date().toISOString();
    const forkName = `${source.name} (v${picked.number} copy)`.slice(0, 60);
    const model: Model = {
      format: 1,
      id: `${slugFrom(source.name)}-${randomUUID().slice(0, 6)}`,
      name: forkName,
      threadId: null,
      createdAt,
      current: 1,
      versions: [],
    };
    const version: Version = {
      number: 1,
      kind: "fork",
      status: "ready",
      prompt: `Forked from ${source.name} v${picked.number}`,
      parts: [],
      from: null,
      createdAt,
      file: "model.gltf",
      stats: asset.stats,
      ...(isCode ? { engine: "code" } : {}),
    };
    if (script !== null) await writeText(at, `${versionFolder(model.id, 1)}/${scriptName}`, script);
    await addReady(at, model, version, asset);
    openModel(at, model.id);
  } finally {
    engine.disposeAsset(asset);
  }
}

export async function addExample(at: Workspace): Promise<void> {
  const [engine, { default: url }] = await Promise.all([
    loadEngine(),
    import("./example/model.glb?url"),
  ]);
  const asset = await engine.loadAsset(await (await fetch(url)).arrayBuffer());
  const createdAt = new Date().toISOString();
  const version: Version = {
    number: 1,
    kind: "example",
    status: "ready",
    prompt: "",
    parts: [],
    from: null,
    createdAt,
    file: "model.gltf",
    stats: asset.stats,
  };
  const model: Model = {
    format: 1,
    id: `moka-pot-${randomUUID().slice(0, 6)}`,
    name: "Moka pot",
    threadId: null,
    createdAt,
    current: 1,
    versions: [],
  };
  try {
    await writeText(at, `${versionFolder(model.id, 1)}/model.py`, exampleScript);
    await addReady(at, model, version, asset);
  } finally {
    engine.disposeAsset(asset);
  }
  openModel(at, model.id);
}
