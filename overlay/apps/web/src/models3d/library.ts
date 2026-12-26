import type {
  ModelStats,
  PartStats,
} from "../../../../packages/client-runtime/src/models3d/asset.ts";
import { mcpBriefSection, type McpPreset } from "./mcp";
import { skillsBriefSection, type BuiltinSkill } from "./skills";

/** The folder that holds every model. It is a T3 Code project, so agents can work in it. */
export const LIBRARY_FOLDER = "3d-models";
export const LIBRARY_TITLE = "3D Models";

/** Roblox refuses a single mesh above this, and every named part becomes one mesh there. */
export const ROBLOX_PART_LIMIT = 20_000;

export type VersionKind = "new" | "change" | "slim" | "recolor" | "fork" | "example";
export type VersionStatus = "running" | "ready" | "failed" | "stopped";
export type BuildEngine = "blender" | "code";

export interface Slimming {
  /** Kept as a share, so it still fits after a change adds or removes parts. */
  readonly share: number;
  readonly texture: number;
}

/** Said once in the first brief. Later changes inherit it through the script. */
export const STYLES = [
  {
    id: "low-poly",
    label: "Low-poly",
    skillIds: ["psx-retro-lowpoly"],
    brief:
      "Low-poly: few, large, flat-shaded facets, a clear outline and plain colours without textures. Stay under 3,000 triangles in total.",
  },
  {
    id: "cartoon",
    label: "Cartoon",
    skillIds: ["chibi-toy-style"],
    brief:
      "Cartoon: chunky, slightly exaggerated proportions, generously rounded edges, few details and plain saturated colours.",
  },
  {
    id: "anime",
    label: "Anime / cel-shaded",
    skillIds: ["anime-character-in-code"],
    brief:
      "Anime / cel-shaded: clean measured proportions, bold calm silhouettes, flat two-tone colours with tinted shadows, expressive layered eyes and layered hair clumps.",
  },
  {
    id: "realistic",
    label: "Realistic",
    skillIds: ["blender-pbr-uv", "reference-modeling"],
    brief:
      "Realistic: true proportions, the small construction details such an object has, and materials that vary in colour and roughness the way worn ones do.",
  },
  {
    id: "hand-painted",
    label: "Hand-painted RPG",
    skillIds: ["hand-painted-rpg"],
    brief:
      "Hand-painted stylized RPG: chunky beveled silhouettes, warm top-to-bottom color gradients and bold readable game-art shapes.",
  },
  {
    id: "voxel",
    label: "Voxel",
    skillIds: ["voxel-block-style"],
    brief:
      "Voxel: strict uniform cube grid alignment, stepped block silhouettes, merged coplanar faces and a crisp limited palette.",
  },
  {
    id: "isometric",
    label: "Isometric diorama",
    skillIds: ["isometric-diorama"],
    brief:
      "Isometric diorama: compact cutaway base resting on Z = 0, back-only walls, clear top-down three-quarter readability and balanced storytelling props.",
  },
] as const;
export type StyleId = (typeof STYLES)[number]["id"];

export function styleSkillIds(style: StyleId | null | undefined): ReadonlyArray<string> {
  return STYLES.find((entry) => entry.id === style)?.skillIds ?? [];
}

export interface Version {
  readonly number: number;
  readonly kind: VersionKind;
  readonly status: VersionStatus;
  readonly prompt: string;
  readonly parts: ReadonlyArray<string>;
  /** The version this one was made from. */
  readonly from: number | null;
  readonly createdAt: string;
  readonly file: "model.glb" | "model.gltf";
  readonly error?: string;
  readonly stats?: ModelStats;
  readonly slimming?: Slimming;
  readonly style?: StyleId;
  /** Which generator built this version (`"blender"` by default, `"code"` for pure Three.js code). */
  readonly engine?: BuildEngine;
  /** Whether the agent should interview the user before building this version. */
  readonly interview?: boolean;
  /** Latest `build.json` build number recorded for this version. */
  readonly build?: number;
  /** Latest on-disk size in bytes of `file` when stats/thumbnail were computed. */
  readonly fileSize?: number;
  /** Set once it was uploaded to Roblox, where assets cannot be deleted. */
  readonly robloxAsset?: string;
}

/** A version on its way into Roblox Studio. */
export interface Delivery {
  readonly version: number;
  readonly status: "sending" | "done" | "failed";
  readonly createdAt: string;
  readonly note?: string;
}

export interface Model {
  readonly format: 1;
  readonly id: string;
  readonly name: string;
  readonly threadId: string | null;
  readonly createdAt: string;
  /** The version on the turntable. The next change starts from it. */
  readonly current: number;
  readonly versions: ReadonlyArray<Version>;
  /** Taken out of the library. Its files stay. */
  readonly removed?: boolean;
  readonly delivery?: Delivery;
}

const PROMPT_LEAD =
  /^(?:(?:please|hey|hi)\s+)?(?:(?:can|could|would)\s+you\s+)?(?:make|build|create|generate|design|model|sculpt|give)\s+(?:me\s+|us\s+)?(?:(?:a|an|the)\s+)?(?:3d\s+(?:model|asset|object|prop|character)\s+(?:of\s+)?(?:(?:a|an|the)\s+)?)?/i;

function cleanPromptSubject(prompt: string): string {
  const line = prompt.trim().split("\n")[0]?.trim() ?? "";
  const stripped = line.replace(PROMPT_LEAD, "").trim();
  return stripped.length > 0 ? stripped : line;
}

export function slugFrom(prompt: string): string {
  const words = cleanPromptSubject(prompt)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .match(/[a-z0-9]+/g);
  const slug = (words ?? [])
    .filter((word) => !["a", "an", "the"].includes(word))
    .slice(0, 4)
    .join("-")
    .slice(0, 32)
    .replace(/-+$/, "");
  return slug || "model";
}

export function nameFrom(prompt: string): string {
  const line = cleanPromptSubject(prompt);
  const short = line.length > 48 ? `${line.slice(0, 47).replace(/\s+\S*$/, "")}…` : line;
  return short.charAt(0).toUpperCase() + short.slice(1) || "Untitled model";
}

/** Reconstructs the plain title derived from a model folder slug before `status.json` arrives. */
export function fallbackNameFromId(id: string): string {
  const raw = id
    .replace(/-[a-z0-9]{6}$/, "")
    .replaceAll("-", " ")
    .trim();
  return raw.charAt(0).toUpperCase() + raw.slice(1) || "Untitled model";
}

/** Detects when a prompt asks to build a 3D model purely in code, regardless of target platform. */
export function detectCodeModeFromPrompt(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || /\b(blender|bpy)\b/i.test(trimmed)) return false;
  return /\b((in|with|using|from|via|by|purely\s+in|only\s+in)\s+(pure\s+|procedural\s+)?code|pure[\s-]?code|code[\s-]?only|three\.?js|threejs|procedural\s+(js|javascript|typescript|code)|in\s+(js|javascript|typescript))\b/i.test(
    trimmed,
  );
}

export const partLabel = (part: string) => part.replaceAll("_", " ");

export const modelFolder = (id: string) => `models/${id}`;
export const versionFolder = (id: string, number: number) => `${modelFolder(id)}/v${number}`;
export const versionPath = (id: string, version: Version) =>
  `${versionFolder(id, version.number)}/${version.file}`;

export const findVersion = (model: Model, number: number | null) =>
  model.versions.find((version) => version.number === number) ?? null;
export const runningVersion = (model: Model) =>
  model.versions.find((version) => version.status === "running") ?? null;
export const nextNumber = (model: Model) =>
  Math.max(0, ...model.versions.map((version) => version.number)) + 1;

/** The version whose script made this one. Slimmed and recolored versions refer back to it. */
export function scriptedVersion(model: Model, number: number | null): Version | null {
  let version = findVersion(model, number);
  while (version?.kind === "slim" || version?.kind === "recolor") {
    if (version.from === null || version.from >= version.number) return null;
    version = findVersion(model, version.from);
  }
  return version;
}

/** The one thing a model's thread can be busy with. */
export const isBusy = (model: Model) =>
  runningVersion(model) !== null || model.delivery?.status === "sending";

export function withVersion(model: Model, version: Version): Model {
  const others = model.versions.filter((entry) => entry.number !== version.number);
  return { ...model, versions: [...others, version].toSorted((a, b) => a.number - b.number) };
}

export const heavyParts = (stats: ModelStats) =>
  stats.parts.filter((part) => part.triangles > ROBLOX_PART_LIMIT);

/** Targeted change prompt that brings only over-limit parts safely under Roblox's 20k cap. */
export function fixForRobloxPrompt(heavy: ReadonlyArray<PartStats>): string {
  const list = heavy
    .map((part) => `${part.name} (${Math.round(part.triangles).toLocaleString("en-US")} tris)`)
    .join(", ");
  return `Reduce triangles on ${list} so every part is comfortably under 18,000 triangles for Roblox (the hard limit is 20,000 per part). Preserve the silhouette, proportions, and materials, or split a complex assembly into clean logical parts if needed.`;
}

/**
 * Splits a kit prompt into matching per-item prompts:
 * - `"medieval tavern kit: barrel, stool, mug"` -> 3 prompts sharing the `"medieval tavern kit"` theme
 * - Multi-line or comma-separated lists -> one prompt per item
 */
export function parseKitPrompts(input: string): ReadonlyArray<string> {
  const trimmed = input.trim();
  if (!trimmed) return [];
  const colon = trimmed.indexOf(":");
  const hasTheme = colon > 0 && colon < 80 && !trimmed.slice(0, colon).includes("\n");
  const theme = hasTheme ? trimmed.slice(0, colon).trim() : null;
  const body = hasTheme ? trimmed.slice(colon + 1) : trimmed;
  const rawItems = body
    .split(/[\n,;]+/)
    .map((item) => item.replace(/^[-*•\d.)\s]+/, "").trim())
    .filter((item) => item.length > 0);
  const items = rawItems.slice(0, 8);
  if (items.length <= 1) return [trimmed];
  return items.map((item) =>
    theme ? `${item} — part of a matching ${theme} set with cohesive style and palette` : item,
  );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isAssetId = (id: unknown): id is string =>
  typeof id === "string" && /^[1-9]\d{0,19}$/.test(id);

function isVersion(value: unknown): value is Version {
  return (
    isRecord(value) &&
    Number.isSafeInteger(value["number"]) &&
    ["new", "change", "slim", "recolor", "fork", "example"].includes(String(value["kind"])) &&
    ["running", "ready", "failed", "stopped"].includes(String(value["status"])) &&
    typeof value["prompt"] === "string" &&
    Array.isArray(value["parts"]) &&
    value["parts"].every((part) => typeof part === "string") &&
    (value["from"] === null || Number.isSafeInteger(value["from"])) &&
    (value["engine"] === undefined ||
      value["engine"] === "blender" ||
      value["engine"] === "code") &&
    (value["interview"] === undefined || typeof value["interview"] === "boolean") &&
    (value["build"] === undefined ||
      (Number.isSafeInteger(value["build"]) && Number(value["build"]) > 0)) &&
    (value["fileSize"] === undefined ||
      (Number.isSafeInteger(value["fileSize"]) && Number(value["fileSize"]) >= 0)) &&
    (value["robloxAsset"] === undefined || isAssetId(value["robloxAsset"])) &&
    typeof value["createdAt"] === "string" &&
    (value["file"] === "model.glb" || value["file"] === "model.gltf")
  );
}

/**
 * `model.json` comes back from a folder that agents write in, so only strict ids and file names
 * may reach a path.
 */
const isDelivery = (value: unknown) =>
  value === undefined ||
  (isRecord(value) &&
    Number.isSafeInteger(value["version"]) &&
    ["sending", "done", "failed"].includes(String(value["status"])) &&
    typeof value["createdAt"] === "string" &&
    ["string", "undefined"].includes(typeof value["note"]));

export function parseModel(text: string): Model | null {
  try {
    const value: unknown = JSON.parse(text.trim());
    return isRecord(value) &&
      value["format"] === 1 &&
      typeof value["id"] === "string" &&
      /^[a-z0-9-]+$/.test(value["id"]) &&
      typeof value["name"] === "string" &&
      (value["threadId"] === null || typeof value["threadId"] === "string") &&
      typeof value["createdAt"] === "string" &&
      typeof value["current"] === "number" &&
      Array.isArray(value["versions"]) &&
      value["versions"].every(isVersion) &&
      isDelivery(value["delivery"])
      ? (value as unknown as Model)
      : null;
  } catch {
    return null;
  }
}

/** What `tools/build.py` or `tools/build_code.mjs` writes after each build. */
export interface Build {
  readonly number: number;
  readonly triangles?: number | null;
  readonly engine?: BuildEngine;
}

export function parseBuild(text: string | null): Build | null {
  try {
    const value: unknown = JSON.parse(text?.trim() ?? "");
    if (!isRecord(value) || !Number.isSafeInteger(value["build"]) || Number(value["build"]) <= 0)
      return null;
    const rawTriangles = value["triangles"];
    const triangles =
      Number.isSafeInteger(rawTriangles) && Number(rawTriangles) >= 0
        ? (rawTriangles as number)
        : null;
    const engine =
      value["engine"] === "code" || value["engine"] === "blender" ? value["engine"] : undefined;
    return {
      number: value["build"] as number,
      triangles,
      ...(engine ? { engine } : {}),
    };
  } catch {
    return null;
  }
}

/** What the agent writes last. */
export interface Report {
  readonly status: "done" | "failed";
  readonly title: string | null;
  readonly note: string | null;
  readonly threadId?: string | null;
}

export function parseReport(text: string | null): Report | null {
  const short = (value: unknown, length: number) =>
    typeof value === "string" && value.trim() !== "" ? value.trim().slice(0, length) : null;
  try {
    const value: unknown = JSON.parse(text?.trim() ?? "");
    if (!isRecord(value)) return null;
    const { status } = value;
    if (status !== "done" && status !== "failed") return null;
    return {
      status,
      title: short(value["title"], 60),
      note: short(value["note"], 600),
      threadId: short(value["threadId"], 120),
    };
  } catch {
    return null;
  }
}

/** Whether a `status.json` title should replace a model's auto-generated placeholder name. */
export function shouldAdoptExternalTitle(model: Model, title: string | null): title is string {
  if (!title || title === model.name) return false;
  const normalized = model.name.trim().toLowerCase();
  if (!normalized || normalized === "untitled model") return true;
  const legacyFallback = fallbackNameFromId(model.id).toLowerCase();
  const cleanedFallback = nameFrom(legacyFallback).toLowerCase();
  if (normalized === legacyFallback || normalized === cleanedFallback) return true;
  const v1 = findVersion(model, 1);
  if (v1 && v1.prompt.trim().toLowerCase() === normalized) {
    const promptSlug = slugFrom(v1.prompt);
    if (model.id.startsWith(`${promptSlug}-`)) return true;
  }
  return false;
}

/** Whether a ready version on disk has a newer build or file than what `model.json` cached. */
export function isVersionAssetStale(input: {
  readonly version: Version;
  readonly build: Build | null;
  readonly diskFileSize: number | null;
}): boolean {
  const { version, build, diskFileSize } = input;
  if (version.status !== "ready") return false;
  if (!version.stats) return true;
  if (build !== null) {
    if (version.build !== undefined && build.number !== version.build) return true;
    if (
      version.build === undefined &&
      typeof build.triangles === "number" &&
      version.stats.triangles !== build.triangles
    ) {
      return true;
    }
  }
  if (
    diskFileSize !== null &&
    version.fileSize !== undefined &&
    diskFileSize !== version.fileSize
  ) {
    return true;
  }
  return false;
}

export const DELIVERY_REPORT = "roblox.json";

/** The asset number an agent reports after an upload, even when a later step failed. */
export function parseAssetId(text: string | null): string | null {
  try {
    const value: unknown = JSON.parse(text?.trim() ?? "");
    const raw = isRecord(value) ? value["assetId"] : null;
    const id = Number.isSafeInteger(raw) ? String(raw) : raw;
    return isAssetId(id) ? id : null;
  } catch {
    return null;
  }
}

/** A valid upload is permanent, even if inserting it failed or the panel was closed. */
export function deliveryVersion(version: Version, previous: string | null): Version {
  if (version.robloxAsset) return version;
  const asset = parseAssetId(previous);
  if (asset) return { ...version, robloxAsset: asset };
  if (parseReport(previous)?.status === "done")
    throw new Error(
      "Already uploaded. Ask the agent to add the asset ID to roblox.json before inserting it again.",
    );
  return version;
}

export function deliveryResult(
  model: Model,
  createdAt: string,
  result: { readonly status: "done" | "failed"; readonly note: string; readonly asset?: string },
): Model {
  const { delivery } = model;
  if (delivery?.status !== "sending" || delivery.createdAt !== createdAt) return model;
  const version = findVersion(model, delivery.version);
  const asset = version?.robloxAsset ?? result.asset;
  return {
    ...(version && asset ? withVersion(model, { ...version, robloxAsset: asset }) : model),
    delivery: { ...delivery, status: result.status, note: result.note },
  };
}

export interface Step {
  readonly label: string;
  readonly state: "done" | "active" | "waiting";
}

/** Read off the files, since an agent does not report its progress. */
export function stepsOf(
  kind: VersionKind,
  seen: { readonly script: boolean; readonly build: number; readonly interviewDone?: boolean },
  interview = false,
  engine: BuildEngine = "blender",
): ReadonlyArray<Step> {
  const built = seen.build > 0;
  const interviewStep = interview
    ? [{ label: "Interviewing you", done: Boolean(seen.interviewDone) || seen.script || built }]
    : [];
  const steps =
    kind === "change"
      ? [
          ...interviewStep,
          { label: "Changing the model", done: built },
          { label: "Checking the result", done: false },
        ]
      : [
          ...interviewStep,
          { label: "Writing the model", done: seen.script || built },
          {
            label: engine === "code" ? "Building from code" : "Building it in Blender",
            done: built,
          },
          { label: "Checking the result", done: false },
        ];
  const active = steps.findIndex((step) => !step.done);
  return steps.map(({ label }, index) => ({
    label,
    state: index < active ? "done" : index === active ? "active" : "waiting",
  }));
}

export interface RunState {
  readonly requestedAt: string | null;
  readonly status: string;
  readonly active: boolean;
  readonly needsUser: boolean;
  readonly error: string | null;
}

export type Outcome =
  | { readonly type: "running" }
  | { readonly type: "needs-user" }
  | { readonly type: "ready"; readonly title: string | null }
  | { readonly type: "failed"; readonly error: string };

/** A new run can take a moment to show up in its thread. */
const START_GRACE_MS = 60_000;
/** A run may end just before work it left in the background wakes the next one. */
const END_GRACE_MS = 15_000;

/** Settles a running version from its files and its thread, whichever says so first. */
export function outcomeOf(input: {
  readonly version: Pick<Version, "createdAt">;
  readonly build: Build | null;
  readonly report: Report | null;
  readonly run: RunState | null;
  /** How long the thread has been at rest, as this panel saw it. */
  readonly restingMs: number;
  readonly now: number;
}): Outcome {
  const { build, report, run } = input;
  if (report?.status === "done" && build) return { type: "ready", title: report.title };
  if (report?.status === "failed")
    return { type: "failed", error: report.note ?? "The agent could not finish this model." };

  const createdAt = Date.parse(input.version.createdAt);
  // The thread's latest run is still the previous one until the server records ours.
  const ours = run?.requestedAt != null && Date.parse(run.requestedAt) >= createdAt - 5_000;
  if (!run || !ours)
    return input.now - createdAt < START_GRACE_MS
      ? { type: "running" }
      : {
          type: "failed",
          error: "The agent did not start. Check T3 Code's connection and try again.",
        };
  if (run.needsUser) return { type: "needs-user" };
  if (run.active) return { type: "running" };
  if (run.status === "failed")
    return { type: "failed", error: run.error ?? "The agent stopped with an error." };
  if (run.status === "interrupted" || run.status === "cancelled")
    return { type: "failed", error: "The run was stopped in its thread." };
  if (input.restingMs < END_GRACE_MS) return { type: "running" };
  return build
    ? { type: "ready", title: null }
    : { type: "failed", error: "The agent finished without a model. Its thread says why." };
}

const quoted = (text: string) =>
  text
    .trim()
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");

/** Forward slashes work in every shell and in Blender, on Windows too. */
const forward = (path: string) => path.replaceAll("\\", "/");

const workRules = (
  root: string,
  folder: string,
  interview = false,
) => `The model is one Python script, \`${folder}/model.py\`, that builds the object with \`bpy\` in an empty scene. Build it with:

\`\`\`
blender -b --factory-startup --python "${root}/tools/build.py" -- "${folder}"
\`\`\`

That runs \`model.py\`, bakes procedural materials to images, renders four views to \`preview.png\` and exports \`model.glb\` and \`model.fbx\`. It prints \`BUILD OK\` with the size, the triangles and any warnings, or \`BUILD FAILED\` with the reason. If \`blender\` is not on the PATH, look where it is usually installed (Windows: \`%LOCALAPPDATA%\\Programs\\Blender\` and \`C:\\Program Files\\Blender Foundation\`, macOS: \`/Applications/Blender.app/Contents/MacOS/Blender\`) and use the full path.

Rules for \`model.py\`:
- Real sizes in metres, Z up, the front facing -Y.
- One object per part a person would point at, with a plain lowercase name, like \`lid\` or \`left_wheel\`. The user clicks these parts and asks for changes by name. Repeated pieces share a name; Blender numbers them.
- Every part has a material with a Principled BSDF. Procedural textures and bump are fine.
- Parts touch or overlap where they would in real life. Nothing floats.
- Spend triangles on the outline: bevel edges that catch light, and enough segments for smooth curves. Unless the request says otherwise, stay under 20,000 triangles in total.
- No lights, cameras, ground or exports. The build adds what it needs.

Look at \`preview.png\` after each build, compare it with the request and fix what is off: proportions first, then missing parts, then materials. Two to four builds are normal. The user watches each build appear.

When it is right, write \`${folder}/status.json\` as \`{"status": "done", "title": "<descriptive 2 to 4 word object name in the user's language, e.g. Low Poly Red Panda or Brass Desk Lamp — never prompt filler like Make me...>"}\`. Write it last, after your final build, since the panel finishes when it appears.
If you cannot finish, for example because Blender is not installed, write \`{"status": "failed", "note": "<the reason in one plain sentence, in the user's language>"}\` there instead.

${
  interview
    ? `Interview mode is ON. Before writing \`model.py\` or running Blender, interview the user with your question tool: ask 2 to 4 concise multiple-choice questions tailored to their prompt (such as proportions/silhouette, key details, colors/materials, scale/target game, or special features). Wait for their answers, then build the model following their choices without asking further questions unless blocked. Write only inside \`${folder}\`. The other version folders are the user's history.`
    : `Nobody is watching this thread, so decide for yourself instead of asking. Write only inside \`${folder}\`. The other version folders are the user's history.`
}`;

const codeWorkRules = (
  root: string,
  folder: string,
  interview = false,
) => `The model is one self-contained JavaScript module, \`${folder}/model.mjs\`, that builds the 3D object purely in code using Three.js (no Blender required):

\`\`\`js
export default function build(THREE) {
  const root = new THREE.Group();
  // Create named THREE.Mesh / THREE.Group parts with THREE.MeshStandardMaterial
  return root;
}
\`\`\`

Build it with:

\`\`\`
node "${root}/tools/build_code.mjs" -- "${folder}"
\`\`\`

That runs \`model.mjs\` with the bundled Three.js runtime (no \`npm install\` needed), validates geometry, grounds the model at \`Y = 0\`, renders four views to \`preview.png\` and exports a universal \`model.glb\` usable in Three.js, Roblox, Unity, Godot, Unreal, and Blender. It prints \`BUILD OK\` with the size, triangles and any warnings, or \`BUILD FAILED\` with the reason.

Rules for \`model.mjs\`:
- Real sizes in metres, Y up, the front facing +Z.
- Use expressive procedural geometry (\`LatheGeometry\`, \`ExtrudeGeometry\`, \`TubeGeometry\`, \`Shape\`, \`CatmullRomCurve3\`, custom \`BufferGeometry\`, beveled shapes, tapered cylinders) — do not settle for crude unstyled primitive boxes.
- One named \`THREE.Mesh\` or \`THREE.Group\` per part a person would point at, with a plain lowercase \`name\` like \`lid\` or \`left_wheel\`. Repeated pieces share a name.
- Every mesh has a \`THREE.MeshStandardMaterial\` with well-balanced \`color\`, \`roughness\`, and \`metalness\`. You can also generate procedural \`THREE.DataTexture\` RGBA textures or vertex colors for rich surface detail without external image files.
- Parts touch or overlap cleanly where they would in real life. Nothing floats.
- Unless the request says otherwise, stay under 20,000 triangles per part (Roblox limit) and under 20,000 triangles in total.
- No lights, cameras, ground planes or exports inside \`model.mjs\` — return only the \`THREE.Group\` of the object itself.

Look at \`preview.png\` after each build, compare it with the request and refine what is off: silhouette and proportions first, then details, then materials/colors. Because code builds run in under a second, two to four iterations are fast and worthwhile.

When it is right, write \`${folder}/status.json\` as \`{"status": "done", "title": "<descriptive 2 to 4 word object name in the user's language, e.g. Low Poly Red Panda or Brass Desk Lamp — never prompt filler like Make me...>"}\`. Write it last, after your final build, since the panel finishes when it appears.
If you cannot finish, write \`{"status": "failed", "note": "<the reason in one plain sentence, in the user's language>"}\` there instead.

${
  interview
    ? `Interview mode is ON. Before writing \`model.mjs\` or running the builder, interview the user with your question tool: ask 2 to 4 concise multiple-choice questions tailored to their prompt (such as proportions/silhouette, key details, colors/materials, scale/target game, or special features). Wait for their answers, then build the model following their choices without asking further questions unless blocked. Write only inside \`${folder}\`. The other version folders are the user's history.`
    : `Nobody is watching this thread, so decide for yourself instead of asking. Write only inside \`${folder}\`. The other version folders are the user's history.`
}`;

export function newBrief(input: {
  readonly root: string;
  readonly id: string;
  readonly version: Version;
  readonly images: number;
  readonly skills?: ReadonlyArray<BuiltinSkill>;
  readonly mcps?: ReadonlyArray<McpPreset>;
  readonly mcpServers?: ReadonlyArray<string>;
}): string {
  const root = forward(input.root);
  const folder = `${root}/${versionFolder(input.id, input.version.number)}`;
  const images =
    input.images === 0
      ? ""
      : `\nThe attached ${input.images === 1 ? "picture shows" : "pictures show"} how it should look.\n`;
  const style = STYLES.find(({ id }) => id === input.version.style);
  const skills = skillsBriefSection(root, input.skills ?? []);
  const mcps = mcpBriefSection(input.mcps ?? [], input.mcpServers ?? []);
  const isCode = input.version.engine === "code";
  return `${isCode ? "Build a 3D model purely in code (Three.js)" : "Build a 3D model in Blender"} for the 3D Models panel:

${quoted(input.version.prompt)}
${style ? `\nThe user picked a style. ${style.brief}\n` : ""}${images}${skills}${mcps}
${isCode ? codeWorkRules(root, folder, Boolean(input.version.interview)) : workRules(root, folder, Boolean(input.version.interview))}`;
}

export function changeBrief(input: {
  readonly root: string;
  readonly model: Model;
  readonly version: Version;
  readonly images: number;
  readonly skills?: ReadonlyArray<BuiltinSkill>;
  readonly mcps?: ReadonlyArray<McpPreset>;
  readonly mcpServers?: ReadonlyArray<string>;
}): string {
  const { model, version } = input;
  const root = forward(input.root);
  const base = scriptedVersion(model, version.from);
  const from = `${root}/${versionFolder(model.id, base?.number ?? 1)}`;
  const folder = `${root}/${versionFolder(model.id, version.number)}`;
  const isCode = (version.engine ?? base?.engine) === "code";
  const scriptFile = isCode ? "model.mjs" : "model.py";
  const parts =
    version.parts.length === 0
      ? ""
      : `\nThe user pointed at ${version.parts.map((part) => `\`${part}\``).join(", ")}. These are object names in the script, so "it" and "this" mean them.\n`;
  const images =
    input.images === 0
      ? ""
      : `\nThe attached ${input.images === 1 ? "picture shows" : "pictures show"} what they mean.\n`;
  const skills = skillsBriefSection(root, input.skills ?? []);
  const mcps = mcpBriefSection(input.mcps ?? [], input.mcpServers ?? []);
  return `Change the 3D model "${model.name.replaceAll('"', "'")}" for the 3D Models panel:

${quoted(version.prompt)}
${parts}${images}${skills}${mcps}
Copy \`${from}/${scriptFile}\` to \`${folder}/${scriptFile}\` and edit the copy. Change what was asked and leave everything else as it is, part names included. Compare the new \`preview.png\` with \`${from}/preview.png\` if there is one: the change is visible and nothing else moved.

${isCode ? codeWorkRules(root, folder, Boolean(version.interview)) : workRules(root, folder, Boolean(version.interview))}`;
}

export const METRES_PER_STUD = 0.28;

export function robloxBrief(input: {
  readonly root: string;
  readonly model: Model;
  readonly version: Version;
  readonly skills?: ReadonlyArray<BuiltinSkill>;
  readonly mcps?: ReadonlyArray<McpPreset>;
  readonly mcpServers?: ReadonlyArray<string>;
}): string {
  const { model, version } = input;
  const root = forward(input.root);
  const file = `${root}/${versionPath(model.id, version)}`;
  const report = `${root}/${versionFolder(model.id, version.number)}/${DELIVERY_REPORT}`;
  const { stats } = version;
  const studs = stats?.size.map((side) => (side / METRES_PER_STUD).toFixed(2)) ?? [];
  const facts = stats
    ? `- Size: ${studs[0]} wide, ${studs[1]} high and ${studs[2]} deep, in studs. The file itself is in metres.
- Meshes, with their triangles: ${stats.parts.map((part) => `\`${part.name}\` ${part.triangles}`).join(", ")}. Repeated pieces share a name.
- The front faces +Z in the file, and Y is up.`
    : "- The file is in metres, one metre is 1 / 0.28 studs.";
  const upload = version.robloxAsset
    ? `This version is already on the user's account as asset ${version.robloxAsset}. Insert that asset and upload nothing.`
    : `The user agreed in the panel to upload this one file, once, as one Model asset on their account. Uploads are permanent, so upload nothing else and never upload it a second time. If a repair would need another upload, leave it and mention it in the note.`;
  const skills = skillsBriefSection(root, input.skills ?? []);
  const mcps = mcpBriefSection(input.mcps ?? [], input.mcpServers ?? []);
  return `Put the 3D model "${model.name.replaceAll('"', "'")}" into the place that is open in Roblox Studio.

The file is \`${file}\`. What to expect:
${facts}

Use the Roblox Studio tools. Load the \`rbx-import-asset\` skill with \`get_roblox_skill\` and follow it, including its checks of scale, colours, rotation and anchoring. The file is ready, so skip the export step.
${skills}${mcps}
${upload}

- Add the model to the edit data model, even during a playtest, and do not stop the playtest.
- Change nothing else in the place, and do not save or publish it.
- When you need the user, for a permission or to choose between several open places, ask with your question tool. The panel tells them to answer here.

At the end, write \`${report}\` as \`{"status": "done", "assetId": "<number>", "note": "<where it stands and anything left to fix, in one or two plain sentences, in the user's language>"}\`. Write it last, since the panel finishes when it appears.
If it did not work, for example because you have no Roblox Studio tools or Studio is closed, write \`{"status": "failed", "note": "<the reason in one plain sentence, in the user's language>"}\` there instead, with the \`assetId\` if the upload itself went through.`;
}
