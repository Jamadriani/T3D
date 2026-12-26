// Exposes the installed three.js modules as static URLs so 3D Studio's Node code-builder needs no npm install.
import threeCoreUrl from "../../node_modules/three/build/three.core.min.js?url";
import threeModuleUrl from "../../node_modules/three/build/three.module.min.js?url";
import gltfExporterUrl from "three/addons/exporters/GLTFExporter.js?url";

export interface ThreeNodeRuntimeFiles {
  readonly threeCore: string;
  readonly threeModule: string;
  readonly gltfExporter: string;
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load Three.js runtime asset (${response.status}).`);
  return response.text();
}

let cached: Promise<ThreeNodeRuntimeFiles> | null = null;

/** Loads the self-contained Three.js ESM files once per browser session for writing to `tools/three/`. */
export function loadThreeNodeRuntime(): Promise<ThreeNodeRuntimeFiles> {
  cached ??= Promise.all([
    fetchText(threeCoreUrl),
    fetchText(threeModuleUrl),
    fetchText(gltfExporterUrl),
  ])
    .then(([threeCore, threeModule, rawExporter]) => ({
      threeCore,
      threeModule,
      gltfExporter: rawExporter.replace(/from\s+['"]three['"]/g, 'from "./three.module.min.js"'),
    }))
    .catch((error: unknown) => {
      cached = null;
      throw error;
    });
  return cached;
}
