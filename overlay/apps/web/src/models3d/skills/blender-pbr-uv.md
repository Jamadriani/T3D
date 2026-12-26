# PBR Materials, UVs & Baking

Adapted from `EL4CTEO/blender-skills` (`blender-pbr-materials`, `blender-retopology-uv`), MIT licensed.

## Physically Plausible Principled BSDF
- Separate dielectrics from metals cleanly: painted surfaces, plastics, wood, fabric, and stone stay near `Metallic = 0.0`; bare metals use `Metallic = 1.0`. Use intermediate values only for weathered coatings or blended boundaries.
- Keep `Specular IOR Level` near its physical default (`0.5`) unless matching a specific material.
- Drive visual richness primarily through credible `Roughness` variation (wear, polish, subtle grain) rather than noisy high-contrast albedo.
- Use `Coat Weight` and `Coat Roughness` for clearcoat paint, lacquer, or enamel; use `Transmission Weight` and realistic `IOR` on closed shells for glass or liquid.
- Never bake harsh directional shadows into Base Color so the model lights naturally from every angle.

## Procedural Textures That Bake Cleanly
- Drive procedural patterns (`ShaderNodeTexNoise`, `ShaderNodeTexVoronoi`, `ShaderNodeTexWave`) from `Object` coordinates with consistent physical scale across adjacent parts so grain size matches across the whole asset.
- Size micro-detail to what actually reads at viewing distance; overly high-frequency bump turns into shimmer or disappears after baking.
- Keep shader graphs connected to standard Principled BSDF sockets (`Base Color`, `Metallic`, `Roughness`, `Normal`, `Emission Color`, `Alpha`) so `build.py` bakes and exports them cleanly to GLB and FBX.

## Clean UV Layout & Seams
- Place UV seams along natural part boundaries, sharp shading breaks, undersides, and occluded areas rather than across focal faces.
- Maintain uniform texel density and low directional stretch so wood grain, brushed metal, or markings do not elongate along long faces.
- Leave adequate UV island padding (`margin`) for mipmap filtering and texture bake dilation.
- Keep one clean UV map (`0..1`) per mesh for reliable baking and downstream engine import.
