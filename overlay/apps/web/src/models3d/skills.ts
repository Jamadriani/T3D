// Built-in & custom 3D modeling skills. Core skills start on; optional groups start off.
import * as Schema from "effect/Schema";

import { getLocalStorageItem, useLocalStorage } from "~/hooks/useLocalStorage";
import { randomUUID } from "~/lib/utils";
import animeCharacterInCode from "./skills/anime-character-in-code.md?raw";
import architectureInteriors from "./skills/architecture-interiors.md?raw";
import blenderAssetQa from "./skills/blender-asset-qa.md?raw";
import blenderModeling from "./skills/blender-modeling.md?raw";
import blenderPbrUv from "./skills/blender-pbr-uv.md?raw";
import characterRigging from "./skills/character-rigging.md?raw";
import charactersFigures from "./skills/characters-figures.md?raw";
import chibiToyStyle from "./skills/chibi-toy-style.md?raw";
import clothingArmorGear from "./skills/clothing-armor-gear.md?raw";
import collisionProxy from "./skills/collision-proxy.md?raw";
import conceptTurnaroundSheet from "./skills/concept-turnaround-sheet.md?raw";
import creaturesMonsters from "./skills/creatures-monsters.md?raw";
import engineExportProfiles from "./skills/engine-export-profiles.md?raw";
import geometryNodesProcedural from "./skills/geometry-nodes-procedural.md?raw";
import handPaintedRpg from "./skills/hand-painted-rpg.md?raw";
import isometricDiorama from "./skills/isometric-diorama.md?raw";
import lodChains from "./skills/lod-chains.md?raw";
import modularEnvironmentKits from "./skills/modular-environment-kits.md?raw";
import pbrTextureGeneration from "./skills/pbr-texture-generation.md?raw";
import printWatertightPrep from "./skills/print-watertight-prep.md?raw";
import propsHeroItems from "./skills/props-hero-items.md?raw";
import providerImageGen from "./skills/provider-image-gen.md?raw";
import psxRetroLowpoly from "./skills/psx-retro-lowpoly.md?raw";
import referenceModeling from "./skills/reference-modeling.md?raw";
import robloxBlenderModelling from "./skills/roblox-blender-modelling.md?raw";
import robloxStudioImport from "./skills/roblox-studio-import.md?raw";
import robloxUgcAccessories from "./skills/roblox-ugc-accessories.md?raw";
import threejsGlbPipeline from "./skills/threejs-glb-pipeline.md?raw";
import vegetationFoliage from "./skills/vegetation-foliage.md?raw";
import vehiclesMechanical from "./skills/vehicles-mechanical.md?raw";
import voxelBlockStyle from "./skills/voxel-block-style.md?raw";

export type SkillGroupId =
  | "general"
  | "roblox"
  | "web"
  | "specialists"
  | "technical"
  | "styles"
  | "images"
  | "custom";
export type SkillTarget = "build" | "roblox";
export type SkillOverrides = Readonly<Record<string, boolean>>;

export interface SkillGroup {
  readonly id: SkillGroupId;
  readonly label: string;
  readonly summary: string;
}

export interface BuiltinSkill {
  readonly id: string;
  readonly group: SkillGroupId;
  readonly target: SkillTarget;
  readonly defaultEnabled: boolean;
  readonly custom?: boolean;
  readonly name: string;
  readonly summary: string;
  readonly source: string;
  readonly fileName: string;
  readonly content: string;
}

export interface CustomSkillInput {
  readonly name: string;
  readonly summary: string;
  readonly target: SkillTarget;
  readonly content: string;
}

const CustomSkillRecord = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  summary: Schema.String,
  target: Schema.Literals(["build", "roblox"]),
  content: Schema.String,
});
type CustomSkillData = typeof CustomSkillRecord.Type;

export const SKILL_GROUPS: ReadonlyArray<SkillGroup> = [
  {
    id: "general",
    label: "General 3D modeling",
    summary: "Blender hard-surface modifiers, PBR materials, mesh QA, and reference proportions",
  },
  {
    id: "roblox",
    label: "Roblox",
    summary: "MeshPart UVs, motion grouping, Studio collision fidelity, and safe placement",
  },
  {
    id: "web",
    label: "Web & games",
    summary: "glTF 2.0 / Three.js material compatibility, naming, and real-time budgets",
  },
  {
    id: "specialists",
    label: "Asset specialists",
    summary: "Kits, vehicles, props, foliage, architecture, characters, creatures, and gear",
  },
  {
    id: "technical",
    label: "Technical & export",
    summary: "Geometry Nodes, rigging, collision proxies, LODs, Roblox UGC, and 3D printing",
  },
  {
    id: "styles",
    label: "Art styles & engines",
    summary:
      "Anime in code, chibi, hand-painted RPG, PSX retro, voxel, isometric dioramas, and engines",
  },
  {
    id: "images",
    label: "Image generation",
    summary: "Optional concept turnarounds and seamless textures when your agent has an image tool",
  },
  {
    id: "custom",
    label: "Custom skills",
    summary: "Your own art direction, color palettes, scale rules, or studio conventions",
  },
];

export const BUILTIN_SKILLS: ReadonlyArray<BuiltinSkill> = [
  // Core General 3D Modeling (ON by default)
  {
    id: "blender-modeling",
    group: "general",
    target: "build",
    defaultEnabled: true,
    name: "Hard-surface & modifiers",
    summary: "Modifier stack order, clean bevels, exact booleans, and solid part contacts.",
    source: "EL4CTEO/blender-skills · arjun988/blender-skills",
    fileName: "blender-modeling.md",
    content: blenderModeling,
  },
  {
    id: "blender-pbr-uv",
    group: "general",
    target: "build",
    defaultEnabled: true,
    name: "PBR materials & UVs",
    summary: "Physical Principled BSDF roughness/metallic balance, clean seams, and baking.",
    source: "EL4CTEO/blender-skills",
    fileName: "blender-pbr-uv.md",
    content: blenderPbrUv,
  },
  {
    id: "blender-asset-qa",
    group: "general",
    target: "build",
    defaultEnabled: true,
    name: "Mesh QA & optimization",
    summary: "Outward normals, zero z-fighting, vertex cleanup, and silhouette triangle budgets.",
    source: "EL4CTEO/blender-skills · arjun988/blender-skills",
    fileName: "blender-asset-qa.md",
    content: blenderAssetQa,
  },
  {
    id: "reference-modeling",
    group: "general",
    target: "build",
    defaultEnabled: true,
    name: "Reference & proportions",
    summary: "3D cross-section taper and concrete multi-view delta checks against preview renders.",
    source: "colinurbs/claude-modeling-skills",
    fileName: "reference-modeling.md",
    content: referenceModeling,
  },
  // Core Roblox (ON by default)
  {
    id: "roblox-blender-modelling",
    group: "roblox",
    target: "build",
    defaultEnabled: true,
    name: "Roblox MeshParts & UVs",
    summary: "Group static pieces by motion, keep single 0..1 UVs, and respect the 20k tri cap.",
    source: "WildCake/roblox-blender-modelling",
    fileName: "roblox-blender-modelling.md",
    content: robloxBlenderModelling,
  },
  {
    id: "roblox-studio-import",
    group: "roblox",
    target: "roblox",
    defaultEnabled: true,
    name: "Roblox Studio physics & import",
    summary:
      "Pick light CollisionFidelity, anchor/weld assemblies, and verify stud scale in place.",
    source: "EL4CTEO/roblox-skills",
    fileName: "roblox-studio-import.md",
    content: robloxStudioImport,
  },
  // Core Web & Games (ON by default)
  {
    id: "threejs-glb-pipeline",
    group: "web",
    target: "build",
    defaultEnabled: true,
    name: "Web & Three.js GLB readiness",
    summary: "glTF 2.0 PBR fidelity, stable named nodes, and lean geometry/texture footprints.",
    source: "CloudAI-X/threejs-skills · emiliodominguez/threejs-skills",
    fileName: "threejs-glb-pipeline.md",
    content: threejsGlbPipeline,
  },
  // Asset Specialists (OFF by default)
  {
    id: "modular-environment-kits",
    group: "specialists",
    target: "build",
    defaultEnabled: false,
    name: "Modular environment kits",
    summary: "Grid-snapped walls, floors, doorways, and corner pivots that tile cleanly.",
    source: "EL4CTEO/blender-skills · arjun988/blender-skills",
    fileName: "modular-environment-kits.md",
    content: modularEnvironmentKits,
  },
  {
    id: "vehicles-mechanical",
    group: "specialists",
    target: "build",
    defaultEnabled: false,
    name: "Vehicles & mechanical parts",
    summary: "Wheel-arch clearance, chassis stance, and separate wheel/door motion groups.",
    source: "arjun988/blender-skills",
    fileName: "vehicles-mechanical.md",
    content: vehiclesMechanical,
  },
  {
    id: "props-hero-items",
    group: "specialists",
    target: "build",
    defaultEnabled: false,
    name: "Props & hero items",
    summary: "Functional hinges/handles/latches, readable silhouettes, and edge wear contrast.",
    source: "arjun988/blender-skills",
    fileName: "props-hero-items.md",
    content: propsHeroItems,
  },
  {
    id: "vegetation-foliage",
    group: "specialists",
    target: "build",
    defaultEnabled: false,
    name: "Vegetation & foliage",
    summary: "Tapered trunks, root flares, and layered low-tri foliage canopy clusters.",
    source: "arjun988/blender-skills",
    fileName: "vegetation-foliage.md",
    content: vegetationFoliage,
  },
  {
    id: "architecture-interiors",
    group: "specialists",
    target: "build",
    defaultEnabled: false,
    name: "Architecture & interiors",
    summary: "Player/R15 doorway clearances, stair ratios, thick walls, and recessed trim.",
    source: "arjun988/blender-skills",
    fileName: "architecture-interiors.md",
    content: architectureInteriors,
  },
  {
    id: "characters-figures",
    group: "specialists",
    target: "build",
    defaultEnabled: false,
    name: "Characters & stylized figures",
    summary: "Deliberate head-to-body ratios, clean A-pose limb gaps, and clickable outfit parts.",
    source: "arjun988/blender-skills",
    fileName: "characters-figures.md",
    content: charactersFigures,
  },
  {
    id: "creatures-monsters",
    group: "specialists",
    target: "build",
    defaultEnabled: false,
    name: "Creatures & monsters",
    summary: "Grounded weight distribution, tapering organic volumes, and bold focal features.",
    source: "arjun988/blender-skills",
    fileName: "creatures-monsters.md",
    content: creaturesMonsters,
  },
  {
    id: "clothing-armor-gear",
    group: "specialists",
    target: "build",
    defaultEnabled: false,
    name: "Clothing, armor & gear",
    summary: "Layered outward clearances, solidified rims, and snug straps without body clipping.",
    source: "EL4CTEO/blender-skills",
    fileName: "clothing-armor-gear.md",
    content: clothingArmorGear,
  },
  // Technical & Export Specialists (OFF by default)
  {
    id: "geometry-nodes-procedural",
    group: "technical",
    target: "build",
    defaultEnabled: false,
    name: "Geometry Nodes & arrays",
    summary: "Parametric fences, chains, stairs, and scatter cleanly realized for GLB/FBX export.",
    source: "EL4CTEO/blender-skills · arjun988/blender-skills",
    fileName: "geometry-nodes-procedural.md",
    content: geometryNodesProcedural,
  },
  {
    id: "character-rigging",
    group: "technical",
    target: "build",
    defaultEnabled: false,
    name: "Character rigging & skeletons",
    summary: "Humanoid/R15 joint placement, ≤4 bone weights per vertex, and zero unapplied scale.",
    source: "EL4CTEO/blender-skills",
    fileName: "character-rigging.md",
    content: characterRigging,
  },
  {
    id: "collision-proxy",
    group: "technical",
    target: "build",
    defaultEnabled: false,
    name: "Collision proxy design",
    summary: "Clean convex shells, separated thin trim, and hollow doorway frames for hitboxes.",
    source: "arjun988/blender-skills",
    fileName: "collision-proxy.md",
    content: collisionProxy,
  },
  {
    id: "lod-chains",
    group: "technical",
    target: "build",
    defaultEnabled: false,
    name: "LOD chains (LOD0–LOD2)",
    summary:
      "Silhouette-preserving triangle budgets and UV border retention across distance tiers.",
    source: "arjun988/blender-skills",
    fileName: "lod-chains.md",
    content: lodChains,
  },
  {
    id: "roblox-ugc-accessories",
    group: "technical",
    target: "build",
    defaultEnabled: false,
    name: "Roblox UGC & SurfaceAppearance",
    summary: "≤4k tri accessory budgets, R15 body caps, and OpenGL SurfaceAppearance PBR maps.",
    source: "EL4CTEO/blender-skills",
    fileName: "roblox-ugc-accessories.md",
    content: robloxUgcAccessories,
  },
  {
    id: "print-watertight-prep",
    group: "technical",
    target: "build",
    defaultEnabled: false,
    name: "3D printing watertight prep",
    summary: "Closed manifold shells, real wall thickness, flat bases, and STL overhang hygiene.",
    source: "EL4CTEO/blender-skills",
    fileName: "print-watertight-prep.md",
    content: printWatertightPrep,
  },
  // Art Styles & Engine Profiles (OFF by default)
  {
    id: "anime-character-in-code",
    group: "styles",
    target: "build",
    defaultEnabled: false,
    name: "Anime character in code",
    summary:
      "Measured anime proportions, layered eyes, cel/toon tinted shadows, hair clumps, and profile shape.",
    source: "andrewtdiz/anime-pilot",
    fileName: "anime-character-in-code.md",
    content: animeCharacterInCode,
  },
  {
    id: "chibi-toy-style",
    group: "styles",
    target: "build",
    defaultEnabled: false,
    name: "Chibi & toy proportions",
    summary:
      "Oversized focal features, generous soft bevels, and tactile vinyl/matte toy finishes.",
    source: "arjun988/blender-skills",
    fileName: "chibi-toy-style.md",
    content: chibiToyStyle,
  },
  {
    id: "hand-painted-rpg",
    group: "styles",
    target: "build",
    defaultEnabled: false,
    name: "Hand-painted / stylized RPG",
    summary:
      "Chunky stylized silhouettes, exaggerated bevels, and warm top-to-bottom color gradients.",
    source: "arjun988/blender-skills",
    fileName: "hand-painted-rpg.md",
    content: handPaintedRpg,
  },
  {
    id: "psx-retro-lowpoly",
    group: "styles",
    target: "build",
    defaultEnabled: false,
    name: "PSX / retro low-poly",
    summary: "Ultra-lean 150–1,200 tri budgets, bold flat facets, and crisp retro color blocking.",
    source: "arjun988/blender-skills",
    fileName: "psx-retro-lowpoly.md",
    content: psxRetroLowpoly,
  },
  {
    id: "voxel-block-style",
    group: "styles",
    target: "build",
    defaultEnabled: false,
    name: "Voxel / block-craft style",
    summary: "Strict uniform voxel grid snapping, merged faces, and tight flat color palettes.",
    source: "arjun988/blender-skills",
    fileName: "voxel-block-style.md",
    content: voxelBlockStyle,
  },
  {
    id: "isometric-diorama",
    group: "styles",
    target: "build",
    defaultEnabled: false,
    name: "Isometric / diorama scenes",
    summary: "Clean cutaway bases, back-only walls, and top-down 3/4 storytelling compositions.",
    source: "arjun988/blender-skills",
    fileName: "isometric-diorama.md",
    content: isometricDiorama,
  },
  {
    id: "engine-export-profiles",
    group: "styles",
    target: "build",
    defaultEnabled: false,
    name: "Unity, Unreal & Godot export",
    summary: "Portable metre scale, axis/pivot hygiene, and cross-engine Principled BSDF naming.",
    source: "arjun988/blender-skills",
    fileName: "engine-export-profiles.md",
    content: engineExportProfiles,
  },
  // Image Generation (OFF by default)
  {
    id: "concept-turnaround-sheet",
    group: "images",
    target: "build",
    defaultEnabled: false,
    name: "Concept & turnaround sheets",
    summary: "Generate front/side/back/3-4 reference sheets on flat neutral light before modeling.",
    source: "MengTo/Skills",
    fileName: "concept-turnaround-sheet.md",
    content: conceptTurnaroundSheet,
  },
  {
    id: "pbr-texture-generation",
    group: "images",
    target: "build",
    defaultEnabled: false,
    name: "Seamless PBR textures & decals",
    summary: "Generate shadow-free tileable albedo textures and decals for Principled BSDF.",
    source: "awesome-genmedia/skills",
    fileName: "pbr-texture-generation.md",
    content: pbrTextureGeneration,
  },
  {
    id: "provider-image-gen",
    group: "images",
    target: "build",
    defaultEnabled: false,
    name: "Provider-aware image generation",
    summary: "Use your agent's built-in image tool if present, or skip cleanly without failing.",
    source: "adamd9/skill-image-gen",
    fileName: "provider-image-gen.md",
    content: providerImageGen,
  },
];

const STORAGE_KEY = "t3code:models3d:skill-overrides";
const LEGACY_DISABLED_KEY = "t3code:models3d:disabled-skills";
const CUSTOM_SKILLS_KEY = "t3code:models3d:custom-skills";
const OverridesSchema = Schema.Record(Schema.String, Schema.Boolean);
const LegacyDisabledSchema = Schema.Array(Schema.String);
const CustomSkillsSchema = Schema.Array(CustomSkillRecord);
const EMPTY_OVERRIDES: SkillOverrides = {};
const EMPTY_CUSTOM: ReadonlyArray<CustomSkillData> = [];

const safeSlug = (text: string) =>
  text
    .toLowerCase()
    .match(/[a-z0-9]+/g)
    ?.join("-")
    .slice(0, 28) || "skill";

function toBuiltin(custom: CustomSkillData): BuiltinSkill {
  const safeId = custom.id.replace(/[^a-z0-9-]/g, "");
  return {
    id: custom.id,
    group: "custom",
    target: custom.target,
    defaultEnabled: true,
    custom: true,
    name: custom.name,
    summary: custom.summary || "Custom user skill",
    source: "Custom",
    fileName: `${safeId || "custom-skill"}.md`,
    content: custom.content,
  };
}

export function allSkills(
  custom: ReadonlyArray<CustomSkillData> = readCustomSkills(),
): ReadonlyArray<BuiltinSkill> {
  return [...BUILTIN_SKILLS, ...custom.map(toBuiltin)];
}

export function readCustomSkills(): ReadonlyArray<CustomSkillData> {
  try {
    return getLocalStorageItem(CUSTOM_SKILLS_KEY, CustomSkillsSchema) ?? EMPTY_CUSTOM;
  } catch {
    return EMPTY_CUSTOM;
  }
}

export function createCustomSkill(input: CustomSkillInput): CustomSkillData {
  const name = input.name.trim() || "Custom skill";
  const summary = input.summary.trim() || "Custom user guideline";
  const content = input.content.trim() || `# ${name}\n\n${summary}\n`;
  return {
    id: `custom-${safeSlug(name)}-${randomUUID().slice(0, 6)}`,
    name: name.slice(0, 60),
    summary: summary.slice(0, 160),
    target: input.target,
    content,
  };
}

const normalizeOverrides = (
  overrides: SkillOverrides,
  catalog: ReadonlyArray<BuiltinSkill>,
): SkillOverrides => {
  const byId = new Map(catalog.map((skill) => [skill.id, skill]));
  const clean: Record<string, boolean> = {};
  for (const [id, enabled] of Object.entries(overrides)) {
    const skill = byId.get(id);
    if (skill && enabled !== skill.defaultEnabled) clean[id] = enabled;
  }
  return clean;
};

function readLegacyDisabledAsOverrides(catalog: ReadonlyArray<BuiltinSkill>): SkillOverrides {
  try {
    const legacy = getLocalStorageItem(LEGACY_DISABLED_KEY, LegacyDisabledSchema);
    if (!legacy || legacy.length === 0) return EMPTY_OVERRIDES;
    return normalizeOverrides(Object.fromEntries(legacy.map((id) => [id, false])), catalog);
  } catch {
    return EMPTY_OVERRIDES;
  }
}

export function readSkillOverrides(
  catalog: ReadonlyArray<BuiltinSkill> = allSkills(),
): SkillOverrides {
  try {
    const stored = getLocalStorageItem(STORAGE_KEY, OverridesSchema);
    return stored ? normalizeOverrides(stored, catalog) : readLegacyDisabledAsOverrides(catalog);
  } catch {
    return EMPTY_OVERRIDES;
  }
}

export function isSkillEnabled(
  skill: BuiltinSkill,
  overrides: SkillOverrides = EMPTY_OVERRIDES,
): boolean {
  return overrides[skill.id] ?? skill.defaultEnabled;
}

export function skillsInGroup(
  group: SkillGroupId,
  catalog: ReadonlyArray<BuiltinSkill> = BUILTIN_SKILLS,
): ReadonlyArray<BuiltinSkill> {
  return catalog.filter((skill) => skill.group === group);
}

export function enabledSkillsFor(
  target: SkillTarget,
  overrides?: SkillOverrides,
  catalog: ReadonlyArray<BuiltinSkill> = allSkills(),
  extraIds: ReadonlyArray<string> = [],
): ReadonlyArray<BuiltinSkill> {
  const resolved = overrides ?? readSkillOverrides(catalog);
  const extra = new Set(extraIds);
  return catalog.filter(
    (skill) => skill.target === target && (isSkillEnabled(skill, resolved) || extra.has(skill.id)),
  );
}

export function skillNamesById(
  ids: ReadonlyArray<string>,
  catalog: ReadonlyArray<BuiltinSkill> = BUILTIN_SKILLS,
): ReadonlyArray<string> {
  const byId = new Map(catalog.map((skill) => [skill.id, skill.name]));
  return ids.flatMap((id) => {
    const name = byId.get(id);
    return name ? [name] : [];
  });
}

export function toggleSkillIn(
  overrides: SkillOverrides,
  id: string,
  catalog: ReadonlyArray<BuiltinSkill> = BUILTIN_SKILLS,
): SkillOverrides {
  const skill = catalog.find((entry) => entry.id === id);
  if (!skill) return normalizeOverrides(overrides, catalog);
  const next = !isSkillEnabled(skill, overrides);
  return normalizeOverrides({ ...overrides, [id]: next }, catalog);
}

export function setGroupEnabledIn(
  overrides: SkillOverrides,
  group: SkillGroupId,
  enabled: boolean,
  catalog: ReadonlyArray<BuiltinSkill> = BUILTIN_SKILLS,
): SkillOverrides {
  const next: Record<string, boolean> = { ...overrides };
  for (const skill of skillsInGroup(group, catalog)) next[skill.id] = enabled;
  return normalizeOverrides(next, catalog);
}

export function setAllSkillsIn(
  enabled: boolean,
  catalog: ReadonlyArray<BuiltinSkill> = BUILTIN_SKILLS,
): SkillOverrides {
  return normalizeOverrides(
    Object.fromEntries(catalog.map((skill) => [skill.id, enabled])),
    catalog,
  );
}

export function groupState(
  overrides: SkillOverrides,
  group: SkillGroupId,
  catalog: ReadonlyArray<BuiltinSkill> = BUILTIN_SKILLS,
) {
  const items = skillsInGroup(group, catalog);
  const enabledCount = items.filter((skill) => isSkillEnabled(skill, overrides)).length;
  return {
    items,
    enabledCount,
    totalCount: items.length,
    allOn: items.length > 0 && enabledCount === items.length,
    allOff: enabledCount === 0,
    mixed: enabledCount > 0 && enabledCount < items.length,
    defaultOff: items.length > 0 && items.every((skill) => !skill.defaultEnabled),
  };
}

export function useBuiltinSkills() {
  const [customRecords, setCustomRecords] = useLocalStorage(
    CUSTOM_SKILLS_KEY,
    EMPTY_CUSTOM,
    CustomSkillsSchema,
  );
  const catalog = allSkills(customRecords);
  const [rawOverrides, setRawOverrides] = useLocalStorage(
    STORAGE_KEY,
    readLegacyDisabledAsOverrides(catalog),
    OverridesSchema,
  );
  const overrides = normalizeOverrides(rawOverrides, catalog);
  const enabledCount = catalog.filter((skill) => isSkillEnabled(skill, overrides)).length;
  return {
    catalog,
    overrides,
    enabledCount,
    totalCount: catalog.length,
    isEnabled: (id: string) => {
      const skill = catalog.find((entry) => entry.id === id);
      return skill ? isSkillEnabled(skill, overrides) : false;
    },
    toggle: (id: string) => setRawOverrides((current) => toggleSkillIn(current, id, catalog)),
    setGroupEnabled: (group: SkillGroupId, enabled: boolean) =>
      setRawOverrides((current) => setGroupEnabledIn(current, group, enabled, catalog)),
    enableAll: () => setRawOverrides(setAllSkillsIn(true, catalog)),
    disableAll: () => setRawOverrides(setAllSkillsIn(false, catalog)),
    addCustom: (input: CustomSkillInput) => {
      const created = createCustomSkill(input);
      setCustomRecords((current) => [...current, created]);
      return created;
    },
    updateCustom: (id: string, input: CustomSkillInput) => {
      setCustomRecords((current) =>
        current.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                name: input.name.trim().slice(0, 60) || entry.name,
                summary: input.summary.trim().slice(0, 160) || "Custom user guideline",
                target: input.target,
                content: input.content.trim() || entry.content,
              }
            : entry,
        ),
      );
    },
    deleteCustom: (id: string) => {
      setCustomRecords((current) => current.filter((entry) => entry.id !== id));
      setRawOverrides((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    },
  };
}

export const skillRelativePath = (skill: BuiltinSkill) => `tools/skills/${skill.fileName}`;

export function skillsBriefSection(root: string, skills: ReadonlyArray<BuiltinSkill>): string {
  if (skills.length === 0) return "";
  const lines = skills.map(
    (skill) => `- \`${root}/${skillRelativePath(skill)}\` — ${skill.name}: ${skill.summary}`,
  );
  return `\nActive 3D skills (read and follow these local guidelines):\n${lines.join("\n")}\n`;
}
