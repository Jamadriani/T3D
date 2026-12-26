# Roblox UGC Accessories & SurfaceAppearance

Adapted from `EL4CTEO/blender-skills` (`blender-export-pipelines/references/roblox.md`), MIT licensed.

## Accessory & Avatar Budgets
- **Rigid UGC accessories** (hats, swords, backpacks, glasses, shoulder pets): keep watertight, clean single UV map in `0..1`, and target **≤ 4,000 triangles** with clean attachment placement around the R15 head/torso/back (~5–5.5 studs tall character).
- **R15 segmented body parts:** keep total body budgets lean (~10,742 tris total; DynamicHead ≤ 4,000, Torso ≤ 1,750, each limb ≤ 1,248), watertight and capped at joints, facing `-Y` in Blender (`+Z` in Roblox).
- Never leave single-sided open holes, zero-thickness paper cards, or inverted backfaces on marketplace accessories.

## SurfaceAppearance PBR Discipline
- Roblox `SurfaceAppearance` expects standard OpenGL tangent-space normals (`+Y`), separate grayscale `MetalnessMap` and `RoughnessMap`, and clean `ColorMap` (no baked directional shadows).
- Match texture resolution to physical stud size: ~5×5 studs → `256–512 px`, ~10×10 studs → `512–1024 px`, hero assets → up to `1024–2048 px`.
- Use solid opaque surfaces by default; use transparency cutouts only where truly required (glasses, visors, decals).
