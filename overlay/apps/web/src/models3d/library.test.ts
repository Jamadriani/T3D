import {
  DEFAULT_SERVER_SETTINGS,
  ProviderDriverKind,
  ProviderInstanceId,
  type ServerProvider,
} from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { chooseAgent } from "./agent";
import {
  enabledMcpPresetsFor,
  matchServersForPreset,
  MCP_PRESETS,
  setAllMcpPresetsIn,
  toggleMcpPresetIn,
} from "./mcp";
import {
  allSkills,
  BUILTIN_SKILLS,
  createCustomSkill,
  enabledSkillsFor,
  groupState,
  setAllSkillsIn,
  setGroupEnabledIn,
  toggleSkillIn,
} from "./skills";
import {
  buildSystemWide3dAssistBlock,
  detectStyleFromPrompt,
  looksLike3dModelPrompt,
  strip3dStudioAssist,
} from "./systemBridge";
import { normalizePanelSettings } from "./settings";
import { footprintText, lengthText } from "./parts";
import {
  changeBrief,
  deliveryResult,
  deliveryVersion,
  detectCodeModeFromPrompt,
  fixForRobloxPrompt,
  isVersionAssetStale,
  nameFrom,
  newBrief,
  outcomeOf,
  parseAssetId,
  parseBuild,
  parseKitPrompts,
  parseModel,
  parseReport,
  robloxBrief,
  scriptedVersion,
  shouldAdoptExternalTitle,
  slugFrom,
  stepsOf,
  STYLES,
  styleSkillIds,
  type Model,
  type RunState,
  type Version,
} from "./library";

const START = "2026-12-26T10:00:00.000Z";
const at = (seconds: number) => Date.parse(START) + seconds * 1_000;

const version = (number: number, more: Partial<Version> = {}): Version => ({
  number,
  kind: "new",
  status: "ready",
  prompt: "A lamp",
  parts: [],
  from: null,
  createdAt: START,
  file: "model.glb",
  ...more,
});
const model = (...versions: Version[]): Model => ({
  format: 1,
  id: "lamp-a1b2c3",
  name: "Lamp",
  threadId: null,
  createdAt: START,
  current: versions.at(-1)?.number ?? 1,
  versions,
});
const run = (more: Partial<RunState> = {}): RunState => ({
  requestedAt: START,
  status: "running",
  active: true,
  needsUser: false,
  error: null,
  ...more,
});
const outcome = (more: Partial<Parameters<typeof outcomeOf>[0]> = {}) =>
  outcomeOf({
    version: { createdAt: START },
    build: null,
    report: null,
    run: run(),
    restingMs: 0,
    now: at(90),
    ...more,
  });

describe("names", () => {
  it("makes folder names from any request", () => {
    expect(slugFrom("A brass desk lamp, with a green shade")).toBe("brass-desk-lamp-with");
    expect(slugFrom("Ein süßer Bär")).toBe("ein-su-er-bar");
    expect(slugFrom("椅子")).toBe("model");
  });
});

describe("parseModel", () => {
  it("reads what the panel wrote", () => {
    const saved = model(version(1));
    expect(parseModel(JSON.stringify(saved))).toEqual(saved);
  });

  it("refuses ids and files that would leave the library", () => {
    const saved = model(version(1));
    expect(parseModel(JSON.stringify({ ...saved, id: "../other" }))).toBeNull();
    const elsewhere = { ...saved, versions: [{ ...version(1), file: "../../secret.glb" }] };
    expect(parseModel(JSON.stringify(elsewhere))).toBeNull();
    expect(parseModel("{")).toBeNull();
  });
});

describe("Roblox Studio", () => {
  const stats = {
    triangles: 900,
    texture: 0,
    size: [0.28, 0.56, 1.4] as const,
    parts: [{ name: "lid", triangles: 900 }],
  };
  const brief = (more: Partial<Version>) =>
    robloxBrief({ root: "C:\\models", model: model(version(1)), version: version(1, more) });

  it("gives the size in studs and asks for one upload", () => {
    const text = brief({ stats });
    expect(text).toContain("1.00 wide, 2.00 high and 5.00 deep, in studs");
    expect(text).toContain("C:/models/models/lamp-a1b2c3/v1/model.glb");
    expect(text).toContain("as one Model asset");
    expect(lengthText(0.192, "studs")).toBe("0.69 studs");
    expect(lengthText(0.28, "studs")).toBe("1 stud");
    expect(footprintText(0.28, 0.56, "studs")).toBe("1 × 2 studs");
    expect(lengthText(0.192, "metric")).toBe("19 cm");
    expect(footprintText(0.56, 1.4, "studs")).toBe("2 × 5 studs");
    expect(footprintText(0.56, 1.4, "metric")).toBe("56 cm × 1.4 m");
  });

  it("never asks to upload a version that is already on the account", () => {
    const text = brief({ stats, robloxAsset: "123456" });
    expect(text).toContain("Insert that asset and upload nothing");
    expect(text).not.toContain("agreed in the panel to upload");
  });

  it("reads the asset number, whatever else the report says", () => {
    expect(parseAssetId('{"status":"failed","assetId":"987"}')).toBe("987");
    expect(parseAssetId('{"assetId":987}')).toBe("987");
    expect(parseAssetId('{"assetId":"rbxassetid://9 and more"}')).toBeNull();
    expect(parseAssetId("{}")).toBeNull();
    expect(parseAssetId('\uFEFF{"assetId":"987"}')).toBe("987");
    expect(parseAssetId('{"assetId":9999999999999999999}')).toBeNull();
    expect(parseAssetId('{"assetId":[123]}')).toBeNull();
    expect(parseAssetId('{"assetId":"0"}')).toBeNull();
  });

  it("keeps an upload after insertion fails and ignores stale completion reports", () => {
    const sending: Model = {
      ...model(version(1), version(2)),
      delivery: { version: 1, status: "sending", createdAt: START },
    };
    const failed = { status: "failed", note: "Studio closed", asset: "765" } as const;
    expect(deliveryResult(sending, "previous", failed)).toBe(sending);
    const result = deliveryResult(sending, START, failed);
    expect(result.versions.map((entry) => entry.robloxAsset)).toEqual(["765", undefined]);
    expect(result.delivery?.status).toBe("failed");
    expect(deliveryResult(result, START, { status: "done", note: "" })).toBe(result);
    const recovered = deliveryVersion(version(1), '{"status":"failed","assetId":"765"}');
    expect(brief(recovered)).toContain("asset 765. Insert that asset and upload nothing");
    expect(() => deliveryVersion(version(1), '{"status":"done"}')).toThrow("asset ID");
  });

  it("keeps a delivery across a reload, but not a broken one", () => {
    const delivery = { version: 1, status: "sending", createdAt: START };
    expect(parseModel(JSON.stringify({ ...model(version(1)), delivery }))?.delivery).toEqual(
      delivery,
    );
    const broken = { ...model(version(1)), delivery: { status: "sending" } };
    expect(parseModel(JSON.stringify(broken))).toBeNull();
  });
});

describe("outcomeOf", () => {
  const done = parseReport('{"status":"done","title":"Desk lamp"}');

  it("finishes on the report, but only with a build", () => {
    expect(outcome({ report: done, build: { number: 2 } })).toEqual({
      type: "ready",
      title: "Desk lamp",
    });
    expect(outcome({ report: done })).toEqual({ type: "running" });
  });

  it("passes on the agent's reason", () => {
    const report = parseReport('{"status":"failed","note":"Blender is not installed."}');
    expect(outcome({ report })).toEqual({ type: "failed", error: "Blender is not installed." });
  });

  it("waits for a run to appear, then gives up", () => {
    const earlier = run({ requestedAt: "2026-12-26T09:00:00.000Z", active: false });
    expect(outcome({ run: earlier, now: at(20) }).type).toBe("running");
    expect(outcome({ run: earlier, now: at(90) }).type).toBe("failed");
  });

  it("settles a run that ended without a report", () => {
    const idle = run({ active: false, status: "idle" });
    expect(outcome({ run: idle, restingMs: 5_000 }).type).toBe("running");
    expect(outcome({ run: idle, restingMs: 20_000 }).type).toBe("failed");
    expect(outcome({ run: idle, restingMs: 20_000, build: { number: 1 } }).type).toBe("ready");
  });

  it("reports a question and a stop from the thread", () => {
    expect(outcome({ run: run({ needsUser: true }) }).type).toBe("needs-user");
    expect(outcome({ run: run({ active: false, status: "interrupted" }) }).type).toBe("failed");
  });
});

describe("stepsOf", () => {
  it("moves on with the files", () => {
    const states = (kind: "new" | "change", script: boolean, build: number) =>
      stepsOf(kind, { script, build }).map((step) => step.state);
    expect(states("new", false, 0)).toEqual(["active", "waiting", "waiting"]);
    expect(states("new", true, 0)).toEqual(["done", "active", "waiting"]);
    expect(states("new", true, 1)).toEqual(["done", "done", "active"]);
    // A change starts by copying the script, which is no progress yet.
    expect(states("change", true, 0)).toEqual(["active", "waiting"]);
  });
});

describe("briefs", () => {
  const root = "C:\\Users\\Ada Lovelace\\3d-models";

  it("quotes the request and gives paths that work in every shell", () => {
    const text = newBrief({
      root,
      id: "lamp-a1b2c3",
      version: version(1, { prompt: "A lamp\nwith a shade" }),
      images: 1,
    });
    expect(text).toContain("> A lamp\n> with a shade");
    expect(text).toContain(
      '"C:/Users/Ada Lovelace/3d-models/tools/build.py" -- "C:/Users/Ada Lovelace/3d-models/models/lamp-a1b2c3/v1"',
    );
    expect(text).toContain("The attached picture shows");
  });

  it("includes only the chosen style and keeps the image instructions", () => {
    for (const style of [...STYLES, null]) {
      const text = newBrief({
        root,
        id: "lamp-a1b2c3",
        version: version(1, style ? { style: style.id } : {}),
        images: 2,
      });
      expect(STYLES.filter(({ brief }) => text.includes(brief))).toEqual(style ? [style] : []);
      expect(text).toContain("The attached pictures show");
    }
  });

  it("changes the script behind a slimmed version", () => {
    const change = version(3, { kind: "change", prompt: "Make it red", parts: ["lid"], from: 2 });
    const saved = model(version(1), version(2, { kind: "slim", from: 1 }));
    expect(scriptedVersion(saved, 2)?.number).toBe(1);
    expect(scriptedVersion(model(version(1, { kind: "slim", from: 1 })), 1)).toBeNull();
    const text = changeBrief({ root, model: saved, version: change, images: 0 });
    expect(text).toContain(
      "/v1/model.py` to `C:/Users/Ada Lovelace/3d-models/models/lamp-a1b2c3/v3/",
    );
    expect(text).toContain("The user pointed at `lid`.");
  });
});

describe("agent selection", () => {
  it("keeps the chosen effort and falls back past unavailable agents", () => {
    const instanceId = ProviderInstanceId.make("codex");
    const provider: ServerProvider = {
      instanceId,
      driver: ProviderDriverKind.make("codex"),
      enabled: true,
      installed: true,
      status: "ready",
      version: null,
      auth: { status: "authenticated" },
      checkedAt: START,
      models: [{ slug: "default", name: "Default", isCustom: false, capabilities: {} }],
      slashCommands: [],
      skills: [],
    };
    const picked = { instanceId, model: "chosen", options: [{ id: "effort", value: "high" }] };
    const thread = { instanceId, model: "thread" };
    const missing = { instanceId: ProviderInstanceId.make("removed"), model: "old" };
    const input = {
      picked,
      thread,
      providers: [provider],
      settings: DEFAULT_SERVER_SETTINGS,
      projectId: null,
    };
    expect(chooseAgent(input).modelSelection).toEqual(picked);
    expect(chooseAgent({ ...input, picked: missing }).modelSelection).toEqual(thread);
    expect(chooseAgent({ ...input, picked: missing, thread: missing }).modelSelection).toEqual({
      instanceId,
      model: "default",
    });
    expect(
      chooseAgent({ ...input, providers: [{ ...provider, availability: "unavailable" }] })
        .modelSelection,
    ).toBeNull();
  });
});

describe("built-in 3D skills", () => {
  const root = "C:\\Users\\Ada Lovelace\\3d-models";

  it("enables core skills by default, keeps image generation off by default, and supports presets", () => {
    expect(groupState({}, "general").allOn).toBe(true);
    expect(groupState({}, "roblox").allOn).toBe(true);
    expect(groupState({}, "web").allOn).toBe(true);
    expect(groupState({}, "specialists").allOff).toBe(true);
    expect(groupState({}, "technical").allOff).toBe(true);
    expect(groupState({}, "styles").allOff).toBe(true);
    expect(groupState({}, "images").allOff).toBe(true);
    expect(BUILTIN_SKILLS.length).toBe(31);
    expect(enabledSkillsFor("build", {}).some((skill) => skill.group === "images")).toBe(false);
    expect(enabledSkillsFor("build", {}).some((skill) => skill.group === "styles")).toBe(false);

    const withImages = setGroupEnabledIn({}, "images", true);
    expect(groupState(withImages, "images").allOn).toBe(true);
    expect(
      enabledSkillsFor("build", withImages).filter((skill) => skill.group === "images").length,
    ).toBe(3);

    const noRoblox = setGroupEnabledIn({}, "roblox", false);
    expect(groupState(noRoblox, "roblox").allOff).toBe(true);
    expect(enabledSkillsFor("roblox", noRoblox)).toEqual([]);
    expect(groupState(noRoblox, "general").allOn).toBe(true);

    const mixedGeneral = toggleSkillIn({}, "blender-modeling");
    expect(groupState(mixedGeneral, "general").mixed).toBe(true);
    expect(groupState(setGroupEnabledIn(mixedGeneral, "general", true), "general").allOn).toBe(
      true,
    );

    const allOn = setAllSkillsIn(true);
    expect(groupState(allOn, "images").allOn).toBe(true);
    const allOff = setAllSkillsIn(false);
    expect(enabledSkillsFor("build", allOff)).toEqual([]);
    expect(enabledSkillsFor("roblox", allOff)).toEqual([]);
  });

  it("includes only enabled skills in build and Roblox briefs", () => {
    const onlyWeb = setGroupEnabledIn(setGroupEnabledIn({}, "general", false), "roblox", false);
    const buildText = newBrief({
      root,
      id: "lamp-a1b2c3",
      version: version(1),
      images: 0,
      skills: enabledSkillsFor("build", onlyWeb),
    });
    expect(buildText).toContain("tools/skills/threejs-glb-pipeline.md");
    expect(buildText).not.toContain("tools/skills/roblox-blender-modelling.md");
    expect(buildText).not.toContain("tools/skills/blender-modeling.md");
    expect(buildText).not.toContain("tools/skills/concept-turnaround-sheet.md");

    const withImages = setGroupEnabledIn({}, "images", true);
    const imageBuildText = newBrief({
      root,
      id: "lamp-a1b2c3",
      version: version(1),
      images: 0,
      skills: enabledSkillsFor("build", withImages),
    });
    expect(imageBuildText).toContain("tools/skills/concept-turnaround-sheet.md");

    const robloxText = robloxBrief({
      root,
      model: model(version(1)),
      version: version(1),
      skills: enabledSkillsFor("roblox", {}),
    });
    expect(robloxText).toContain("tools/skills/roblox-studio-import.md");

    const quietRoblox = robloxBrief({
      root,
      model: model(version(1)),
      version: version(1),
      skills: [],
    });
    expect(quietRoblox).not.toContain("Active built-in 3D skills");
  });

  it("bundles only audited local markdown without shell installers or network fetches", () => {
    const forbidden = /\b(curl|wget|powershell|invoke-webrequest|iex|npx)\b|https?:\/\//i;
    for (const skill of BUILTIN_SKILLS) {
      expect(skill.content.trim().length).toBeGreaterThan(100);
      expect(skill.content).not.toMatch(forbidden);
    }
  });

  it("supports custom user skills, kit prompt parsing, Roblox auto-fix, and recolor ancestry", () => {
    const custom = createCustomSkill({
      name: "My Game Palette",
      summary: "Warm pastel colors",
      target: "build",
      content: "# My Game Palette\nUse warm pastel colors and 2-stud props.",
    });
    const catalog = allSkills([custom]);
    expect(groupState({}, "custom", catalog).allOn).toBe(true);
    expect(enabledSkillsFor("build", {}, catalog).some((skill) => skill.id === custom.id)).toBe(
      true,
    );

    expect(parseKitPrompts("medieval tavern kit: barrel, stool, mug")).toEqual([
      "barrel — part of a matching medieval tavern kit set with cohesive style and palette",
      "stool — part of a matching medieval tavern kit set with cohesive style and palette",
      "mug — part of a matching medieval tavern kit set with cohesive style and palette",
    ]);
    expect(parseKitPrompts("single wooden chair")).toEqual(["single wooden chair"]);

    const fix = fixForRobloxPrompt([{ name: "hull_shell", triangles: 24_500 }]);
    expect(fix).toContain("hull_shell");
    expect(fix).toContain("24,500");

    const recolored = model(
      version(1, { kind: "new" }),
      version(2, { kind: "recolor", from: 1, prompt: "Recolored lid" }),
    );
    expect(scriptedVersion(recolored, 2)?.number).toBe(1);
    expect(parseModel(JSON.stringify(recolored))?.versions[1]?.kind).toBe("recolor");
  });

  it("defaults Roblox Studio MCP on, keeps other game-dev MCPs off, and omits Blender MCP", () => {
    expect(MCP_PRESETS.map((preset) => preset.id)).toEqual([
      "roblox-studio",
      "unreal-engine",
      "unity-engine",
      "godot-engine",
      "ai-mesh",
      "image-mcp",
      "asset-library",
      "gltf-web",
    ]);
    expect(enabledMcpPresetsFor("roblox", {}).map((preset) => preset.id)).toEqual([
      "roblox-studio",
    ]);
    expect(enabledMcpPresetsFor("build", {})).toEqual([]);

    const withMesh = toggleMcpPresetIn({}, "ai-mesh");
    const buildMcps = enabledMcpPresetsFor("build", withMesh);
    expect(buildMcps.map((preset) => preset.id)).toEqual(["ai-mesh"]);

    const meshPreset = MCP_PRESETS.find((preset) => preset.id === "ai-mesh")!;
    expect(matchServersForPreset(meshPreset, ["Roblox_Studio", "tripo3d", "meshy"])).toEqual([
      "tripo3d",
      "meshy",
    ]);
    const godotPreset = MCP_PRESETS.find((preset) => preset.id === "godot-engine")!;
    expect(matchServersForPreset(godotPreset, ["godot-mcp", "unreal-ue5"])).toEqual(["godot-mcp"]);

    const brief = newBrief({
      root,
      id: "lamp-a1b2c3",
      version: version(1),
      images: 0,
      mcps: buildMcps,
      mcpServers: ["tripo3d"],
    });
    expect(brief).toContain("Enabled 3D MCP tools:");
    expect(brief).toContain("tripo3d");

    expect(enabledMcpPresetsFor("build", setAllMcpPresetsIn(true)).length).toBe(7);
    expect(enabledMcpPresetsFor("roblox", setAllMcpPresetsIn(false))).toEqual([]);
  });

  it("auto-selects matching skills from the chosen style when enabled", () => {
    expect(styleSkillIds("voxel")).toEqual(["voxel-block-style"]);
    expect(styleSkillIds("cartoon")).toEqual(["chibi-toy-style"]);
    expect(styleSkillIds("anime")).toEqual(["anime-character-in-code"]);
    expect(styleSkillIds("low-poly")).toEqual(["psx-retro-lowpoly"]);
    expect(styleSkillIds(null)).toEqual([]);

    const withVoxel = enabledSkillsFor("build", {}, BUILTIN_SKILLS, styleSkillIds("voxel"));
    expect(withVoxel.some((skill) => skill.id === "voxel-block-style")).toBe(true);

    const withoutAuto = enabledSkillsFor("build", {}, BUILTIN_SKILLS, []);
    expect(withoutAuto.some((skill) => skill.id === "voxel-block-style")).toBe(false);
  });

  it("detects 3D prompts cleanly, keeps user priority, and strips hidden assist blocks from chat", () => {
    expect(looksLike3dModelPrompt("make a low-poly medieval sword 3d model for Roblox")).toBe(true);
    expect(looksLike3dModelPrompt("export a glb mesh in Blender")).toBe(true);
    expect(looksLike3dModelPrompt("fix the React button alignment in Sidebar.tsx")).toBe(false);
    expect(
      looksLike3dModelPrompt("Build a 3D model in Blender for the 3D Models panel:\n> cup"),
    ).toBe(false);

    expect(detectStyleFromPrompt("build a voxel castle prop")).toBe("voxel");
    expect(detectStyleFromPrompt("make a chibi cat 3d model")).toBe("cartoon");
    expect(detectStyleFromPrompt("build an anime pilot 3d character in code")).toBe("anime");
    expect(detectStyleFromPrompt("make a wooden chair")).toBeNull();

    const block = buildSystemWide3dAssistBlock({
      root,
      folderId: "medieval-sword-a1b2c3",
      threadId: "thread-1",
      settings: {
        systemWide3dSkills: true,
        systemWideBuildScript: true,
        autoSaveToLibrary: true,
      },
      skills: enabledSkillsFor("build", {}, BUILTIN_SKILLS),
    });
    expect(block).toContain("ALWAYS follow the user's original prompt");
    expect(block).toContain("tools/build.py");
    expect(block).toContain("tools/skills/blender-modeling.md");
    expect(block).toContain("models/medieval-sword-a1b2c3/v1/model.glb");
    expect(block).toContain("thread-1");
    expect(block).not.toContain("Enabled 3D MCP tools");
    expect(block).not.toContain("Roblox Studio MCP");

    const noSkillsBlock = buildSystemWide3dAssistBlock({
      root,
      folderId: "medieval-sword-a1b2c3",
      threadId: "thread-1",
      settings: {
        systemWide3dSkills: false,
        systemWideBuildScript: true,
        autoSaveToLibrary: true,
      },
      skills: enabledSkillsFor("build", {}, BUILTIN_SKILLS),
    });
    expect(noSkillsBlock).toContain("tools/build.py");
    expect(noSkillsBlock).not.toContain("tools/skills/");

    const noBuildScriptBlock = buildSystemWide3dAssistBlock({
      root,
      folderId: "medieval-sword-a1b2c3",
      threadId: "thread-1",
      settings: {
        systemWide3dSkills: true,
        systemWideBuildScript: false,
        autoSaveToLibrary: true,
      },
      skills: enabledSkillsFor("build", {}, BUILTIN_SKILLS),
    });
    expect(noBuildScriptBlock).not.toContain("tools/build.py");
    expect(noBuildScriptBlock).toContain("tools/skills/blender-modeling.md");

    expect(normalizePanelSettings({ systemWide3dAssist: false })).toMatchObject({
      systemWide3dSkills: false,
      systemWideBuildScript: false,
    });

    const combined = `make a low-poly sword\n\n${block}`;
    expect(strip3dStudioAssist(combined)).toEqual({
      text: "make a low-poly sword",
      assisted: true,
    });
    expect(strip3dStudioAssist("plain chat message")).toEqual({
      text: "plain chat message",
      assisted: false,
    });
  });

  it("strips filler verbs from slugs/names and reconciles stale external build titles and triangle counts", () => {
    expect(slugFrom("Make me a low poly red panda")).toBe("low-poly-red-panda");
    expect(slugFrom("Can you build me a 3D model of a medieval iron sword")).toBe(
      "medieval-iron-sword",
    );
    expect(nameFrom("Make me a low poly red panda")).toBe("Low poly red panda");

    const build2 = parseBuild('{"build": 2, "triangles": 2000}');
    expect(build2).toEqual({ number: 2, triangles: 2000 });
    const report = parseReport(
      '{"status":"done","title":"Low Poly Red Panda","threadId":"thread-abc"}',
    );
    expect(report).toEqual({
      status: "done",
      title: "Low Poly Red Panda",
      note: null,
      threadId: "thread-abc",
    });

    const staleV1 = version(1, {
      prompt: "Make me low poly",
      stats: {
        triangles: 2468,
        texture: 0,
        size: [0.45, 0.5, 0.44],
        parts: [{ name: "body", triangles: 2468 }],
      },
    });
    const staleModel: Model = {
      ...model(staleV1),
      id: "make-me-low-poly-a532e8",
      name: "Make me low poly",
    };

    expect(shouldAdoptExternalTitle(staleModel, "Low Poly Red Panda")).toBe(true);
    expect(isVersionAssetStale({ version: staleV1, build: build2, diskFileSize: 55_000 })).toBe(
      true,
    );

    const reconciledV1 = {
      ...staleV1,
      stats: { ...staleV1.stats!, triangles: 2000 },
      build: 2,
      fileSize: 55_000,
    };
    const reconciledModel: Model = {
      ...staleModel,
      name: "Low Poly Red Panda",
      versions: [reconciledV1],
    };
    expect(shouldAdoptExternalTitle(reconciledModel, "Low Poly Red Panda")).toBe(false);
    expect(
      shouldAdoptExternalTitle(
        { ...reconciledModel, name: "My Custom Panda" },
        "Low Poly Red Panda",
      ),
    ).toBe(false);
    expect(
      isVersionAssetStale({ version: reconciledV1, build: build2, diskFileSize: 55_000 }),
    ).toBe(false);
    expect(
      isVersionAssetStale({
        version: reconciledV1,
        build: { number: 3, triangles: 1800 },
        diskFileSize: 55_000,
      }),
    ).toBe(true);
    expect(
      isVersionAssetStale({ version: reconciledV1, build: build2, diskFileSize: 61_000 }),
    ).toBe(true);
  });

  it("switches build briefs and progress steps when 3D Studio interview mode is enabled", () => {
    const direct = newBrief({ root, id: "lamp-a1b2c3", version: version(1), images: 0 });
    expect(direct).toContain("decide for yourself instead of asking");
    expect(direct).not.toContain("Interview mode is ON");

    const interviewedVersion = version(1, { interview: true });
    const interviewed = newBrief({
      root,
      id: "lamp-a1b2c3",
      version: interviewedVersion,
      images: 0,
    });
    expect(interviewed).toContain("Interview mode is ON");
    expect(interviewed).toContain("interview the user with your question tool");
    expect(interviewed).not.toContain("decide for yourself instead of asking");

    const interviewedChange = changeBrief({
      root,
      model: model(version(1)),
      version: version(2, {
        kind: "change",
        from: 1,
        prompt: "Redesign the base",
        interview: true,
      }),
      images: 0,
    });
    expect(interviewedChange).toContain("Interview mode is ON");

    expect(stepsOf("new", { script: false, build: 0 }, true)).toEqual([
      { label: "Interviewing you", state: "active" },
      { label: "Writing the model", state: "waiting" },
      { label: "Building it in Blender", state: "waiting" },
      { label: "Checking the result", state: "waiting" },
    ]);
    expect(stepsOf("new", { script: false, build: 0, interviewDone: true }, true)).toEqual([
      { label: "Interviewing you", state: "done" },
      { label: "Writing the model", state: "active" },
      { label: "Building it in Blender", state: "waiting" },
      { label: "Checking the result", state: "waiting" },
    ]);
    expect(parseModel(JSON.stringify(model(interviewedVersion)))?.versions[0]?.interview).toBe(
      true,
    );
  });

  it("detects pure-code prompts across platforms and switches briefs/steps to build_code.mjs", () => {
    expect(detectCodeModeFromPrompt("make me a 3d model of a dragon in code")).toBe(true);
    expect(detectCodeModeFromPrompt("build a castle purely in code for Roblox")).toBe(true);
    expect(detectCodeModeFromPrompt("create a spaceship using pure code for Unity")).toBe(true);
    expect(detectCodeModeFromPrompt("make a low poly sword in three.js")).toBe(true);
    expect(detectCodeModeFromPrompt("make a 3d model of a lamp in blender")).toBe(false);
    expect(detectCodeModeFromPrompt("make a QR code sign 3d model")).toBe(false);

    const codeVersion = version(1, { engine: "code", prompt: "A medieval lantern" });
    const brief = newBrief({ root, id: "lantern-a1b2c3", version: codeVersion, images: 0 });
    expect(brief).toContain("Build a 3D model purely in code (Three.js)");
    expect(brief).toContain("tools/build_code.mjs");
    expect(brief).toContain("model.mjs");
    expect(brief).not.toContain("tools/build.py");

    const codeChange = changeBrief({
      root,
      model: model(codeVersion),
      version: version(2, { kind: "change", from: 1, engine: "code", prompt: "Add a handle" }),
      images: 0,
    });
    expect(codeChange).toContain("/v1/model.mjs` to `");
    expect(codeChange).toContain("tools/build_code.mjs");

    expect(stepsOf("new", { script: true, build: 0 }, false, "code")).toEqual([
      { label: "Writing the model", state: "done" },
      { label: "Building from code", state: "active" },
      { label: "Checking the result", state: "waiting" },
    ]);
    expect(parseBuild('{"build": 1, "triangles": 264, "engine": "code"}')).toEqual({
      number: 1,
      triangles: 264,
      engine: "code",
    });
    expect(parseModel(JSON.stringify(model(codeVersion)))?.versions[0]?.engine).toBe("code");

    const sysCodeBlock = buildSystemWide3dAssistBlock({
      root,
      folderId: "dragon-a1b2c3",
      threadId: "thread-9",
      settings: {
        systemWide3dSkills: false,
        systemWideBuildScript: true,
        autoSaveToLibrary: true,
      },
      skills: [],
      codeMode: true,
    });
    expect(sysCodeBlock).toContain("tools/build_code.mjs");
    expect(sysCodeBlock).toContain("model.mjs");
    expect(sysCodeBlock).not.toContain("tools/build.py");
  });
});
