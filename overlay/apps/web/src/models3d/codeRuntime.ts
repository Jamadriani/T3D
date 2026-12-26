// Writes the self-contained Three.js Node runtime and `tools/build_code.mjs` into `~/3d-models/tools/`.
import buildCodeTool from "./tools/build_code.mjs?raw";
import { fileSizes, writeText, type Workspace } from "./workspace";

const loadRuntime = () =>
  import("../../../../packages/client-runtime/src/models3d/threeRuntime.ts");

/** Ensures `tools/build_code.mjs` and its zero-dependency Three.js ESM files exist in the library. */
export async function syncCodeBuildTools(at: Workspace): Promise<void> {
  const existing = await fileSizes(at, "tools/three", [
    "three.core.min.js",
    "three.module.min.js",
    "GLTFExporter.js",
  ]).catch(() => new Map<string, number>());

  const writes: Array<Promise<void>> = [writeText(at, "tools/build_code.mjs", buildCodeTool)];

  if (
    !existing.has("three.core.min.js") ||
    !existing.has("three.module.min.js") ||
    !existing.has("GLTFExporter.js")
  ) {
    const { loadThreeNodeRuntime } = await loadRuntime();
    const files = await loadThreeNodeRuntime();
    writes.push(
      writeText(at, "tools/three/three.core.min.js", files.threeCore),
      writeText(at, "tools/three/three.module.min.js", files.threeModule),
      writeText(at, "tools/three/GLTFExporter.js", files.gltfExporter),
    );
  }

  await Promise.all(writes);
}
