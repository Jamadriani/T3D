# Unity, Unreal & Godot Export Rules

Adapted from `arjun988/blender-skills` (`unity-export`, `unreal-export`, `godot-export`), MIT licensed.

## Engine Scale, Axis & Pivot Hygiene
- Author cleanly in real-world metres (`1 unit = 1 m`), facing `-Y` with `+Z` up in Blender so standard GLB (Godot, Web, Unity glTFast) and FBX (Unity, Unreal) exports orient predictably without flipped axes or 100× scale surprises.
- Place the model's resting base cleanly at `Z = 0` centered on `X = 0, Y = 0` with applied rotation and unit scale (`1, 1, 1`) on every object.

## Cross-Engine Material & Naming Portability
- Stick to standard Principled BSDF PBR inputs (`Base Color`, `Metallic`, `Roughness`, `Normal`, `Emission`, `Alpha`)—avoid Blender-only procedural tricks that cannot bake cleanly into standard textures.
- Keep object and material names clean ASCII lowercase with underscores (`body_panel`, `glass_windshield`) so Unity, Unreal, and Godot importers preserve readable asset and slot names without collisions.
- Ensure outward-facing normals, zero non-manifold holes on solid meshes, and clean single UV maps so lightmaps and normal maps behave consistently across engines.
