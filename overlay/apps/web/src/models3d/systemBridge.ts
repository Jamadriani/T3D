// Bridges regular T3 Code chats with 3D Studio skills, Blender build.py, and library auto-save.
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";

import { randomUUID } from "~/lib/utils";
import { ASSIST_CLOSE, ASSIST_OPEN, strip3dStudioAssist } from "./assistTag";
import { syncCodeBuildTools } from "./codeRuntime";
import { detectCodeModeFromPrompt, slugFrom, styleSkillIds, type StyleId } from "./library";
import { readPanelSettings, type PanelSettings } from "./settings";
import {
  enabledSkillsFor,
  skillRelativePath,
  skillsBriefSection,
  type BuiltinSkill,
} from "./skills";
import buildTool from "./tools/build.py?raw";
import { openWorkspace, writeText } from "./workspace";

export { strip3dStudioAssist };

const DIRECT_3D_SIGNAL =
  /\b(3d\s+(model|models|asset|assets|prop|props|object|objects|character|characters|mesh|meshes|scene|sculpt|kit|item|weapon|vehicle|furniture|building|pet|accessory|hat|sword|gun|car|house|tree|monster|creature|diorama|statue|figure|avatar)|blender|bpy|meshpart|mesh\s*part|\.glb|\.gltf|\.fbx|\.usdz|\.stl|low[\s-]?poly|voxel\s+(model|asset|prop|character|art|building|tree|car)|turnaround\s+sheet|surfaceappearance|ugc\s+accessory|rigged\s+(character|model|mesh)|retopolog\w*|uv\s*unwrap|turntable\s+video|3d\s+print\w*)\b/i;

const ACTION_3D_SIGNAL =
  /\b(build|create|make|generate|design|model|sculpt|export|rig|recolor|decimate|slim|convert)\b[\s\S]{0,60}\b(3d|blender|mesh|glb|gltf|fbx|stl|usdz|obj|roblox\s+(prop|model|asset|mesh|accessory|item|character|vehicle|building))\b/i;

const ALREADY_3D_STUDIO =
  /for the 3D Models panel:|into the place that is open in Roblox Studio\.|<t3_3d_studio_assist>/;

/** High-precision detector so normal coding prompts are never touched. */
export function looksLike3dModelPrompt(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 4 || ALREADY_3D_STUDIO.test(trimmed)) return false;
  return DIRECT_3D_SIGNAL.test(trimmed) || ACTION_3D_SIGNAL.test(trimmed);
}

/** Infers a matching 3D Studio style when the prompt explicitly names one. */
export function detectStyleFromPrompt(text: string): StyleId | null {
  if (/\bvoxel\b/i.test(text)) return "voxel";
  if (/\bisometric|diorama\b/i.test(text)) return "isometric";
  if (/\bhand[\s-]?painted\b/i.test(text)) return "hand-painted";
  if (/\banime|cel[\s-]?shaded|genshin|vtuber\b/i.test(text)) return "anime";
  if (/\blow[\s-]?poly|psx|retro\s+3d\b/i.test(text)) return "low-poly";
  if (/\bcartoon|chibi|toy[\s-]?style\b/i.test(text)) return "cartoon";
  if (/\brealistic|photoreal\w*\b/i.test(text)) return "realistic";
  return null;
}

const forward = (path: string) => path.replaceAll("\\", "/");

export function buildSystemWide3dAssistBlock(input: {
  readonly root: string;
  readonly folderId: string;
  readonly threadId: string;
  readonly settings: Pick<
    PanelSettings,
    "systemWide3dSkills" | "systemWideBuildScript" | "autoSaveToLibrary"
  >;
  readonly skills: ReadonlyArray<BuiltinSkill>;
  readonly codeMode?: boolean;
}): string {
  const root = forward(input.root);
  const folder = `${root}/models/${input.folderId}/v1`;
  const lines: string[] = [
    ASSIST_OPEN,
    "System-wide T3 3D Models Studio integration (strictly lower priority than the user's request above):",
    "- ALWAYS follow the user's original prompt, project files, and requirements above with highest priority.",
    "- If the user's request above is NOT actually about creating, editing, or exporting a 3D model/asset (for example, pure app code, UI, docs, or discussion), ignore this entire block and do not write anything into the 3D Models folder.",
  ];

  if (input.settings.systemWideBuildScript) {
    if (input.codeMode) {
      lines.push(
        `- Pure-code 3D builder (works regardless of project/platform, no Blender or npm install needed): Write \`${folder}/model.mjs\` exporting \`export default function build(THREE) { ... return root; }\` (real metres, Y-up, front +Z, named meshes/groups with \`THREE.MeshStandardMaterial\`) and run \`node "${root}/tools/build_code.mjs" -- "${folder}"\`. It validates geometry, renders 4-view \`preview.png\`, and exports a universal \`model.glb\` usable in Three.js, Roblox, Unity, Godot, Unreal, or Blender.`,
      );
    } else {
      lines.push(
        `- When building or refining a 3D model in Blender and helpful to quality, you can use the 3D Studio headless build script (\`blender -b --factory-startup --python "${root}/tools/build.py" -- "${folder}"\`), which validates geometry, bakes PBR materials, renders 4-view \`preview.png\`, and exports \`model.glb\` and \`model.fbx\`.`,
      );
    }
  }

  if (input.settings.systemWide3dSkills) {
    const skillText = skillsBriefSection(root, input.skills).trim();
    if (skillText) lines.push(skillText);
  }

  if (input.settings.autoSaveToLibrary) {
    lines.push(
      `Library auto-save: Whenever you produce or export a 3D model anywhere (regardless of project or tool), ALSO save the final version into \`${folder}/model.glb\` (or \`model.gltf\`, plus \`model.mjs\` if built in code or \`model.py\` / \`model.fbx\` if built in Blender). Only AFTER your final build/export finishes, write \`${folder}/status.json\` as \`{"status":"done","title":"<descriptive 2 to 4 word object name, e.g. Low Poly Red Panda or Medieval Iron Sword — never prompt filler like Make me...>","threadId":"${input.threadId}"}\` so it appears in T3 Code's 3D Models library view with the right name and triangle count.`,
    );
  }

  lines.push(ASSIST_CLOSE);
  return lines.join("\n");
}

interface TurnLikeTarget {
  readonly environmentId: EnvironmentId;
  readonly input: {
    readonly threadId: ThreadId;
    readonly message: {
      readonly text: string;
    };
  };
}

const withTimeout = <T>(work: Promise<T>, ms: number): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("3D Studio assist timed out")), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

/** Enriches 3D-related chat turns across all of T3 Code without blocking or failing normal sends. */
export async function enrichSystemWide3dTurn<T extends TurnLikeTarget>(target: T): Promise<T> {
  try {
    const settings = readPanelSettings();
    if (
      !settings.systemWide3dSkills &&
      !settings.systemWideBuildScript &&
      !settings.autoSaveToLibrary
    ) {
      return target;
    }
    const original = target.input.message.text;
    if (!looksLike3dModelPrompt(original)) return target;

    const codeMode = settings.codeOnlyMode || detectCodeModeFromPrompt(original);
    const style = settings.autoStyleSkills ? detectStyleFromPrompt(original) : null;
    const extraSkillIds = settings.autoStyleSkills ? styleSkillIds(style) : [];
    const skills = settings.systemWide3dSkills
      ? enabledSkillsFor("build", undefined, undefined, extraSkillIds)
      : [];

    const at = await withTimeout(openWorkspace(target.environmentId), 4_000);
    const writes: Array<Promise<unknown>> = [];
    if (settings.systemWideBuildScript) {
      writes.push(codeMode ? syncCodeBuildTools(at) : writeText(at, "tools/build.py", buildTool));
    }
    if (settings.systemWide3dSkills) {
      for (const skill of skills) {
        writes.push(writeText(at, skillRelativePath(skill), skill.content));
      }
    }
    if (writes.length > 0) {
      await withTimeout(Promise.all(writes), 4_000);
    }

    const folderId = `${slugFrom(original)}-${randomUUID().slice(0, 6)}`;
    const block = buildSystemWide3dAssistBlock({
      root: at.root,
      folderId,
      threadId: target.input.threadId,
      settings,
      skills,
      codeMode,
    });
    return {
      ...target,
      input: {
        ...target.input,
        message: {
          ...target.input.message,
          text: `${original}\n\n${block}`,
        },
      },
    };
  } catch {
    return target;
  }
}
