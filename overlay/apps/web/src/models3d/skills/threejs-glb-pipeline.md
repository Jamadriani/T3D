# Web & Three.js GLB Readiness

Adapted from `CloudAI-X/threejs-skills` (`threejs-asset-pipeline`) and `emiliodominguez/threejs-skills` (`threejs-model-optimize`), MIT licensed.

## glTF 2.0 / Three.js Material Compatibility
- Target standard glTF 2.0 metallic-roughness PBR via Principled BSDF (`Base Color`, `Metallic`, `Roughness`, `Normal`, `Emission`, `Alpha`).
- Avoid Cycles-only shader tricks (complex procedural mix chains that cannot bake cleanly, unbaked displacement-only silhouettes, or non-standard BSDF nodes) that render differently or fall back to flat gray in Three.js `GLTFLoader`.
- Use proper alpha handling: opaque by default, `CLIP` (cutout) for crisp foliage/grates/decals, and `BLEND` only for truly translucent glass or liquids so depth sorting stays clean.

## Hierarchy, Naming & Runtime Usability
- Preserve clean, stable, lowercase semantic object names (`body`, `lid`, `wheel_front_left`) so web apps using `getObjectByName`, configurators, or runtime animations can target parts reliably without brittle auto-numbered names.
- Place origins and resting bases cleanly (`min Z = 0` in Blender → rests on `Y = 0` in Three.js after glTF export) with clean unit scale in metres and zero negative-scale transforms.

## Lightweight Real-Time Footprint
- Keep triangle counts and material/texture counts lean so draw calls, download size, and GPU VRAM stay low on desktop and mobile browsers.
- Share materials across parts made of the same physical surface instead of creating duplicate identical materials per object.
- Prefer clean geometry and moderate texture resolutions (512–1024 px for props, up to 2048 px only for hero close-ups) over oversized textures that bloat WebGL memory.
