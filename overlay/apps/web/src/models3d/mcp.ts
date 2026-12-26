// 3D & game-dev MCP server catalog, live server matching, and build brief instructions.
import * as Schema from "effect/Schema";

import { getLocalStorageItem, useLocalStorage } from "~/hooks/useLocalStorage";

export type McpPresetId =
  | "roblox-studio"
  | "unreal-engine"
  | "unity-engine"
  | "godot-engine"
  | "ai-mesh"
  | "image-mcp"
  | "asset-library"
  | "gltf-web";
export type McpTarget = "build" | "roblox";
export type McpGroupId = "engines" | "tools";
export type McpOverrides = Readonly<Record<string, boolean>>;

export interface McpPreset {
  readonly id: McpPresetId;
  readonly group: McpGroupId;
  readonly target: McpTarget;
  readonly defaultEnabled: boolean;
  readonly name: string;
  readonly summary: string;
  readonly hint: string;
  readonly match: RegExp;
  readonly guidance: (serverNames: ReadonlyArray<string>) => string;
}

export const MCP_GROUPS: ReadonlyArray<{
  readonly id: McpGroupId;
  readonly label: string;
}> = [
  { id: "engines", label: "Game engines" },
  { id: "tools", label: "3D & asset tools" },
];

export const MCP_PRESETS: ReadonlyArray<McpPreset> = [
  {
    id: "roblox-studio",
    group: "engines",
    target: "roblox",
    defaultEnabled: true,
    name: "Roblox Studio MCP",
    summary: "Uploads and inserts finished models directly into your open Roblox Studio place.",
    hint: "Used by Export → Roblox Studio. Keep Studio open with its MCP server connected.",
    match: /roblox|rbx/i,
    guidance: (servers) =>
      `Roblox Studio MCP (${servers.length > 0 ? servers.join(", ") : "connected Studio server"}): use the Studio MCP tools for scale, placement, anchoring, and collision verification.`,
  },
  {
    id: "unreal-engine",
    group: "engines",
    target: "build",
    defaultEnabled: false,
    name: "Unreal Engine MCP",
    summary:
      "Imports FBX/GLB assets into UE5 Content Browser, sets up collisions, and places actors.",
    hint: "Off by default. Pair with FBX/GLB exports when working in an open Unreal Engine project.",
    match: /unreal|ue5|ue4/i,
    guidance: (servers) =>
      `Unreal Engine MCP (${servers.length > 0 ? servers.join(", ") : "if available"}): when the user is targeting Unreal Engine, import the finished FBX/GLB into the requested Content Browser folder, verify cm-scale/pivot/normals and simple collision, and place actors cleanly without altering unrelated level actors.`,
  },
  {
    id: "unity-engine",
    group: "engines",
    target: "build",
    defaultEnabled: false,
    name: "Unity MCP",
    summary:
      "Imports FBX/GLB models into Unity Assets, configures prefabs/colliders, and places them in scenes.",
    hint: "Off by default. Great for Unity URP/HDRP prefabs, MeshColliders, and material wiring.",
    match: /unity/i,
    guidance: (servers) =>
      `Unity MCP (${servers.length > 0 ? servers.join(", ") : "if available"}): when targeting Unity, import the finished FBX/GLB into the requested Assets path, verify 1-unit = 1-metre scale, materials, and Box/Mesh colliders, and create a clean prefab if asked.`,
  },
  {
    id: "godot-engine",
    group: "engines",
    target: "build",
    defaultEnabled: false,
    name: "Godot MCP",
    summary:
      "Imports GLB models into Godot, attaches CollisionShape3D nodes, and builds reusable .tscn scenes.",
    hint: "Off by default. Godot natively prefers GLB with standard PBR metallic-roughness materials.",
    match: /godot/i,
    guidance: (servers) =>
      `Godot MCP (${servers.length > 0 ? servers.join(", ") : "if available"}): when targeting Godot, prefer the GLB export, verify metre scale and +Y up orientation, wire CollisionShape3D/StaticBody3D nodes cleanly, and save reusable .tscn scenes where requested.`,
  },
  {
    id: "ai-mesh",
    group: "tools",
    target: "build",
    defaultEnabled: false,
    name: "AI Mesh Generators (Tripo / Meshy / Rodin)",
    summary: "Generates organic characters, creatures, and sculpted base meshes via an AI 3D MCP.",
    hint: "Best for organic models where Python bpy struggles. Still runs build.py at the end for clean scale, UVs, and previews.",
    match: /tripo|meshy|rodin|hyper3d|hunyuan|trellis|3d-gen|text-to-3d|image-to-3d/i,
    guidance: (servers) =>
      `AI Mesh MCP (${servers.length > 0 ? servers.join(", ") : "if available"}): for organic or sculpted subjects, you may generate a base mesh with your 3D mesh MCP, import it inside \`model.py\`, then clean scale, origin, UVs, part names, and triangle budgets before running \`build.py\`. If no 3D mesh MCP is connected, model directly in Blender.`,
  },
  {
    id: "image-mcp",
    group: "tools",
    target: "build",
    defaultEnabled: false,
    name: "Image & Texture Gen MCP",
    summary:
      "Calls a connected image-generation MCP for concept turnarounds and seamless PBR textures.",
    hint: "Off by default. Works with Flux, Fal, Fil, Replicate, OpenAI Image, or Gemini MCP servers.",
    match: /image|flux|fal|replicate|higgsfield|fil|banana|imagen|dalle|midjourney|texture/i,
    guidance: (servers) =>
      `Image Gen MCP (${servers.length > 0 ? servers.join(", ") : "if available"}): you may call your image MCP to generate a turnaround reference or seamless albedo texture inside the version folder before building in Blender. Skip cleanly if unavailable.`,
  },
  {
    id: "asset-library",
    group: "tools",
    target: "build",
    defaultEnabled: false,
    name: "3D Asset & PBR Libraries (Polyhaven / Sketchfab / Fab)",
    summary:
      "Pulls CC0 PBR texture sets, HDRIs, or licensed base reference meshes into your workflow.",
    hint: "Off by default. Respects asset licenses and packs any textures cleanly inside the version folder.",
    match: /polyhaven|poly-haven|sketchfab|quixel|fab|ambientcg|cgtrader|kenney/i,
    guidance: (servers) =>
      `3D Asset Library MCP (${servers.length > 0 ? servers.join(", ") : "if available"}): you may fetch CC0 PBR textures (wood, brick, metal, fabric) or reference assets when helpful, keeping textures inside the version folder and verifying license compatibility.`,
  },
  {
    id: "gltf-web",
    group: "tools",
    target: "build",
    defaultEnabled: false,
    name: "Web 3D & glTF Pipeline (Three.js / R3F / Babylon)",
    summary:
      "Validates, compresses (Meshopt/Draco/KTX2), and integrates exported GLBs into web 3D apps.",
    hint: "Off by default. Useful when shipping models directly into Three.js, React Three Fiber, or PlayCanvas.",
    match: /threejs|three-js|gltf|babylon|playcanvas|r3f|web3d/i,
    guidance: (servers) =>
      `Web 3D / glTF MCP (${servers.length > 0 ? servers.join(", ") : "if available"}): validate exported GLB structure, preserve named nodes for runtime interaction, and apply web-friendly compression when integrating into Three.js, React Three Fiber, or Babylon projects.`,
  },
];

const BY_ID = new Map(MCP_PRESETS.map((preset) => [preset.id, preset]));
const STORAGE_KEY = "t3code:models3d:mcp-overrides";
const OverridesSchema = Schema.Record(Schema.String, Schema.Boolean);
const EMPTY: McpOverrides = {};

const normalize = (overrides: McpOverrides): McpOverrides => {
  const clean: Record<string, boolean> = {};
  for (const [id, enabled] of Object.entries(overrides)) {
    const preset = BY_ID.get(id as McpPresetId);
    if (preset && enabled !== preset.defaultEnabled) clean[id] = enabled;
  }
  return clean;
};

export function readMcpOverrides(): McpOverrides {
  try {
    return normalize(getLocalStorageItem(STORAGE_KEY, OverridesSchema) ?? EMPTY);
  } catch {
    return EMPTY;
  }
}

export function isMcpPresetEnabled(preset: McpPreset, overrides: McpOverrides = EMPTY): boolean {
  return overrides[preset.id] ?? preset.defaultEnabled;
}

export function toggleMcpPresetIn(overrides: McpOverrides, id: McpPresetId): McpOverrides {
  const preset = BY_ID.get(id);
  if (!preset) return normalize(overrides);
  return normalize({ ...overrides, [id]: !isMcpPresetEnabled(preset, overrides) });
}

export function setAllMcpPresetsIn(enabled: boolean): McpOverrides {
  return normalize(Object.fromEntries(MCP_PRESETS.map((preset) => [preset.id, enabled])));
}

export function matchServersForPreset(
  preset: McpPreset,
  serverNames: ReadonlyArray<string>,
): ReadonlyArray<string> {
  return serverNames.filter((name) => preset.match.test(name));
}

export function enabledMcpPresetsFor(
  target: McpTarget,
  overrides: McpOverrides = readMcpOverrides(),
): ReadonlyArray<McpPreset> {
  return MCP_PRESETS.filter(
    (preset) => preset.target === target && isMcpPresetEnabled(preset, overrides),
  );
}

export function mcpBriefSection(
  presets: ReadonlyArray<McpPreset>,
  availableServerNames: ReadonlyArray<string> = [],
): string {
  if (presets.length === 0) return "";
  const lines = presets.map(
    (preset) => `- ${preset.guidance(matchServersForPreset(preset, availableServerNames))}`,
  );
  return `\nEnabled 3D MCP tools:\n${lines.join("\n")}\n`;
}

export function useMcpPresets() {
  const [raw, setRaw] = useLocalStorage(STORAGE_KEY, EMPTY, OverridesSchema);
  const overrides = normalize(raw);
  const enabledCount = MCP_PRESETS.filter((preset) => isMcpPresetEnabled(preset, overrides)).length;
  return {
    overrides,
    enabledCount,
    totalCount: MCP_PRESETS.length,
    isEnabled: (id: McpPresetId) => {
      const preset = BY_ID.get(id);
      return preset ? isMcpPresetEnabled(preset, overrides) : false;
    },
    toggle: (id: McpPresetId) => setRaw((current) => toggleMcpPresetIn(current, id)),
    enableAll: () => setRaw(setAllMcpPresetsIn(true)),
    disableAll: () => setRaw(setAllMcpPresetsIn(false)),
  };
}
